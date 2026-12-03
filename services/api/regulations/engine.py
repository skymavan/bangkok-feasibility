"""Regulatory engine: turns a plot, its road(s) and a building type into the
applicable rules, the limits they produce, and the envelope for each height
class. Deterministic: same input, same output; no model or heuristic decides
compliance.
"""

from __future__ import annotations

import math
import time

from shapely.geometry import shape

from concepts.generate import generate_concepts
from core.crs import LocalFrame, metric_to_lonlat, to_metric
from core.geo_io import geojson_geo, line_local, multipolygon_local, polygon_local
from core.schemas import (
    AnalyzeRequest,
    AnalyzeResponse,
    Assumption,
    ConstraintLayers,
    EdgeInfo,
    Envelope,
    FrontageInfo,
    Limits,
    LonLat,
    Mesh,
    OverlayHit,
    RuleResult,
    SiteInfo,
    Slice,
    Source,
    StationInfo,
    StationTest,
    ZoneInfo,
)
from geometry.envelope import (
    Tier,
    build_envelope,
    envelope_mesh,
    footprint_region,
    height_plane_mesh,
    setback_zones,
)
from geometry.site import Site, SiteError, build_site, max_depth_from
from ingestion.store import DataStore

from . import building_control as bc
from .model import MIN_PLATE_M2, ClassSpec, Context, storey_tops
from .plan_2556 import (
    PERMEABLE_SHARE_OF_OPEN_SPACE,
    PLAN_NAME,
    PLAN_URL,
    PLAN_VERSION,
    STATION_RADIUS_M,
    VERIFIED_ZONES,
    ZONES,
    ZoneRules,
    road_tier,
)
from .roads import height_roads

MID_CAP_M = bc.HIGH_RISE_M - 0.01  # roof deck must stay under 23.00 m
HOUSE_CAP_M = bc.SMALL_BUILDING_M
HOUSE_CLEAR_SPACE_M = bc.CLEAR_SPACE_LOW_M  # BMA-O cl. 55 (applied conservatively to houses)


def plan_src(clause: str) -> Source:
    return Source(instrument=PLAN_NAME, clause=clause, url=PLAN_URL)


def _fmt(v: float, d: int = 0) -> str:
    return f"{v:,.{d}f}"


# ----------------------------------------------------------------------- zone


def _zone(req: AnalyzeRequest, site: Site, store: DataStore
          ) -> tuple[ZoneInfo | None, list[str]]:
    from api.context import zone_colour, zone_info

    warnings: list[str] = []
    if req.options.zone_override:
        code = req.options.zone_override.strip()
        rules = ZONES.get(code)
        if rules is None:
            return None, [f"Zone override {code!r} is not a zone the tool has rules for."]
        return (
            ZoneInfo(
                plan_version=PLAN_VERSION, plan_name=PLAN_NAME, code=code, subzone=None,
                name_en=rules.name_en, name_th=rules.name_th, colour=zone_colour(code),
                far=rules.far, osr_pct=rules.osr_pct, source="override",
                rule_set="verified" if code in VERIFIED_ZONES else "provisional",
            ),
            ["Zone set manually; it was not read from the zoning map."],
        )
    hits = store.zones_touching(site.plot)
    if not hits:
        return None, ["The plot is outside the Bangkok Comprehensive Plan zoning map."]
    main, main_area = hits[0]
    others = sorted({h.subzone or h.code for h, a in hits[1:] if a > 0.5})
    if others:
        share = main_area / site.area * 100
        warnings.append(
            f"The plot straddles zones: {share:.0f}% is in {main.subzone or main.code}, the rest "
            f"in {', '.join(others)}. The tool applies the zone covering most of the plot; the "
            "2556 plan has no explicit rule for split plots."
        )
    info = zone_info(main, others)
    rules = ZONES.get(main.code)
    if rules and (abs(rules.far - main.far) > 1e-6 or abs(rules.osr_pct - main.osr_pct) > 1e-6):
        warnings.append(
            f"Zoning map gives FAR {main.far:g} / OSR {main.osr_pct:g}% for {main.code} but the "
            f"regulation text gives FAR {rules.far:g} / OSR {rules.osr_pct:g}%. Map values used."
        )
    return info, warnings


# -------------------------------------------------------------------- station


def _station(req: AnalyzeRequest, site: Site, store: DataStore) -> StationTest:
    near = store.nearest_station(site.plot, include_planned=req.options.include_planned_stations)
    info = None
    dist = math.inf
    if near:
        st, dist = near
        info = StationInfo(name_th=st.name_th, line=st.line, operational=st.operational,
                           distance_m=round(dist, 1), geo=LonLat(lon=st.lon, lat=st.lat))
    if req.options.station_override is not None:
        return StationTest(
            nearest=info, within_500m=req.options.station_override,
            method="Set manually by the user.", verification="provisional",
        )
    return StationTest(
        nearest=info,
        within_500m=dist <= STATION_RADIUS_M,
        method=(
            "Shortest distance from the plot boundary to the station's map point. Clause 37 "
            "measures from the platform boundary, which the data does not hold; platforms extend "
            "roughly 75 m either side of the point, so results between 425 m and 575 m should be "
            "checked on a survey."
        ),
        verification="provisional",
    )


# ------------------------------------------------------------------- overlays

_ORDINANCE_KINDS = {
    "1": "historic conservation area",
    "2": "protected surroundings of a special place or the riverside",
    "3": "old municipal building ordinance",
    "4": "green-area ordinance",
    "5": "green-area or district ordinance",
    "6": "main-road strip (typically no large buildings within 15 m of the road)",
    "7": "retail/wholesale or signage ordinance",
    "8": "signage ordinance",
}
_NOT_RESIDENTIAL = {"7", "8"}  # retail/wholesale buildings and signs only


def _overlays(site: Site, store: DataStore) -> list[OverlayHit] | None:
    hits = store.ordinances_touching(site.plot)
    if hits is None:
        return None
    out: dict[tuple[str, str | None], OverlayHit] = {}
    for h in hits:
        affects = h.type not in _NOT_RESIDENTIAL
        kind = _ORDINANCE_KINDS.get(h.type, "area ordinance")
        out[(h.code, h.area_th)] = OverlayHit(
            name_th=h.name_th, code=h.code, area_th=h.area_th, gazette_th=h.gazette_th,
            url=h.url, affects_residential=affects,
            note=(f"A {kind}. Its restrictions are not evaluated by the tool: read the "
                  "ordinance before relying on the envelope." if affects else
                  f"A {kind}; it does not restrict a residential building."),
        )
    return sorted(out.values(), key=lambda o: (not o.affects_residential, o.code))


# --------------------------------------------------------------------- limits


def _road_test(site: Site, min_road: float) -> tuple[bool, str]:
    """Plan clause 36: is the plot 'on a public road of right-of-way >= min_road'?"""
    tier = road_tier(min_road)
    notes = []
    for f in site.frontages:
        if not f.is_public:
            notes.append(f"road {f.index + 1} is not a public road")
            continue
        if f.width + 1e-9 < min_road:
            notes.append(f"road {f.index + 1} is {f.width:g} m, under {min_road:g} m")
            continue
        if f.longest_run + 1e-6 < tier.min_frontage_m:
            notes.append(
                f"frontage on road {f.index + 1} is {f.longest_run:.1f} m, under the "
                f"{tier.min_frontage_m:g} m required"
            )
            continue
        depth = max_depth_from(site, f)
        extra = ""
        if depth > tier.max_depth_m:
            extra = (f"; note the plot reaches {depth:.0f} m from the road and the clause "
                     f"covers land within {tier.max_depth_m:g} m")
        return True, (
            f"road {f.index + 1} is {f.width:g} m wide (≥ {min_road:g} m) with "
            f"{f.longest_run:.1f} m of frontage (≥ {tier.min_frontage_m:g} m){extra}"
        )
    if not site.frontages:
        notes.append("no side of the plot is marked as facing a public road")
    return False, "; ".join(notes)


def _limits_condo(ctx: Context, rules: ZoneRules, station: StationTest) -> None:
    a = ctx.site.area
    ctx.far_gfa = ctx.far * a
    best_cap = 0.0
    reasons: list[str] = []
    for t in rules.condo_tiers:
        cap = math.inf if t.max_gfa_m2 is None else t.max_gfa_m2
        label = "any size" if t.max_gfa_m2 is None else f"up to {_fmt(cap)} m²"
        if t.min_road_m == 0:
            ok, why = True, "no condition"
        else:
            ok, why = _road_test(ctx.site, t.min_road_m)
            if not ok and t.station_alternative and station.within_500m:
                ok, why = True, "within 500 m of a mass-transit station"
            elif not ok and t.station_alternative:
                why += "; not within 500 m of a station"
        reasons.append(f"{label}: {'met' if ok else 'not met'} ({why})")
        if ok:
            best_cap = max(best_cap, cap)
    if not rules.condo_tiers:
        ctx.use_permitted = False
        ctx.use_reason = (f"Multi-unit residential buildings are prohibited in {rules.code} "
                          f"(clause {rules.condo_clause}).")
    elif best_cap == 0:
        ctx.use_permitted = False
        ctx.use_reason = ("No size of multi-unit residential building is permitted here: "
                          + "; ".join(reasons))
    else:
        ctx.use_permitted = True
        ctx.use_reason = (
            f"Multi-unit residential is permitted in {rules.code} "
            + ("at any size." if math.isinf(best_cap) else f"up to {_fmt(best_cap)} m².")
        )
    ctx.use_cap = best_cap
    ctx.use_cap_reason = " · ".join(reasons)
    ctx.max_gfa = min(ctx.far_gfa, best_cap)
    if best_cap < ctx.far_gfa:
        ctx.binding = (f"Use cap for multi-unit residential in {rules.code} "
                       f"({_fmt(best_cap)} m²)")
    else:
        ctx.binding = f"FAR {ctx.far:g} × plot area"

    ok = False
    why = "no side of the plot is marked as facing a public road"
    for f in ctx.site.frontages:
        if f.is_public and f.width >= bc.HIGH_RISE_ROAD_M and (
            f.longest_run + 1e-6 >= bc.HIGH_RISE_FRONTAGE_M
        ):
            ok = True
            why = (f"{f.longest_run:.1f} m of frontage (≥ 12 m) on a {f.width:g} m public road "
                   "(≥ 10 m)")
            break
        why = (f"road {f.index + 1}: {f.width:g} m wide with {f.longest_run:.1f} m of frontage; "
               "a high-rise needs 12 m of frontage on a public road at least 10 m wide")
    ctx.high_rise_allowed = ok
    ctx.high_rise_reason = why


def _limits_house(ctx: Context) -> None:
    ctx.far_gfa = ctx.far * ctx.site.area
    ctx.use_permitted = True
    ctx.use_reason = ("A detached house is not among the uses the plan prohibits in this zone "
                      "(not individually verified against the use table).")
    ctx.use_cap = math.inf
    ctx.use_cap_reason = "No floor-area cap for a detached house in the plan."
    ctx.max_gfa = ctx.far_gfa
    ctx.binding = f"FAR {ctx.far:g} × plot area"
    ctx.high_rise_allowed = False
    ctx.high_rise_reason = "Not applicable to a detached house."


# -------------------------------------------------------------------- classes


def _classes(ctx: Context, rules: ZoneRules | None) -> None:
    site, opts = ctx.site, ctx.options
    plan_cap = rules.plan_height_cap_m if rules else None
    f2f = opts.floor_to_floor_m

    def setbacks(*, tall: bool, high: bool) -> tuple[bc.RoadSetback, ...]:
        return tuple(bc.road_setback(f.width, tall=tall, high_rise=high) for f in site.frontages)

    def metres(rs: tuple[bc.RoadSetback, ...], floor: float = 0.0) -> tuple[float, ...]:
        return tuple(max(r.metres, floor) for r in rs)

    if ctx.building_type == "detached_house":
        rs = setbacks(tall=False, high=False)
        cap = min(HOUSE_CAP_M, plan_cap or HOUSE_CAP_M)
        ctx.classes["low"] = ClassSpec(
            id="low", label="House, up to 2 storeys",
            height_class="Up to 2 storeys and 8 m",
            min_height=0.0, height_cap=cap, max_storeys=2,
            tiers=(Tier(0.0, metres(rs, HOUSE_CLEAR_SPACE_M), 2.0),),
            road_setbacks=rs, boundary_setback=2.0, gfa_limit=ctx.max_gfa,
            total_limit=math.inf, available=True,
        )
        for cid, label in (("mid", "Mid-rise"), ("high", "High-rise")):
            ctx.classes[cid] = ClassSpec(
                id=cid, label=label, height_class="—", min_height=0, height_cap=0.0,
                max_storeys=0, tiers=(Tier(0.0, metres(rs), 0.0),), road_setbacks=rs,
                boundary_setback=0.0, gfa_limit=0.0, total_limit=0.0, available=False,
                reason="Not applicable to a detached house.",
            )
        return

    not_xl = bc.EXTRA_LARGE_M2 - 1.0  # stay clearly under 10,000 m2 (extra-large)
    rs_tall = setbacks(tall=True, high=False)
    low_cap = min(bc.LOW_OPENING_BAND_M, plan_cap or bc.LOW_OPENING_BAND_M)
    ctx.classes["low"] = ClassSpec(
        id="low", label="Low-rise, up to 9 m",
        height_class="Up to 9 m (about 3 storeys)",
        min_height=0.0, height_cap=low_cap, max_storeys=None,
        tiers=(Tier(0.0, metres(rs_tall, bc.CLEAR_SPACE_LOW_M), 2.0),),
        road_setbacks=rs_tall, boundary_setback=2.0,
        gfa_limit=min(ctx.max_gfa, not_xl), total_limit=min(ctx.use_cap, not_xl),
        available=ctx.use_permitted,
        reason=None if ctx.use_permitted else ctx.use_reason,
    )

    mid_cap = min(MID_CAP_M, plan_cap or MID_CAP_M)
    if opts.conflict_policy == "bma_ordinance":
        # BMA-O cl. 54 goes by storey: openings on storeys 1-2 (up to 9 m) need
        # 2 m, higher storeys 3 m. The envelope steps in above 9 m.
        mid_tiers = (Tier(0.0, metres(rs_tall, bc.CLEAR_SPACE_TALL_M), 2.0),
                     Tier(9.0, metres(rs_tall, bc.CLEAR_SPACE_TALL_M), 3.0))
    else:
        mid_tiers = (Tier(0.0, metres(rs_tall, bc.CLEAR_SPACE_TALL_M), 3.0),)
    mid_ok = ctx.use_permitted and mid_cap > bc.LOW_OPENING_BAND_M
    ctx.classes["mid"] = ClassSpec(
        id="mid", label="Mid-rise, under 23 m",
        height_class="Over 9 m and under 23 m (not a high-rise)",
        min_height=bc.LOW_OPENING_BAND_M, height_cap=mid_cap, max_storeys=None,
        tiers=mid_tiers, road_setbacks=rs_tall, boundary_setback=3.0,
        gfa_limit=min(ctx.max_gfa, not_xl), total_limit=min(ctx.use_cap, not_xl),
        available=mid_ok,
        reason=None if mid_ok else (
            ctx.use_reason if not ctx.use_permitted
            else f"The plan caps building height at {plan_cap:g} m in this zone."
        ),
    )

    rs_high = setbacks(tall=True, high=True)
    reason = None
    ok = ctx.use_permitted and ctx.high_rise_allowed and plan_cap is None
    total_high = min(ctx.use_cap, bc.HIGH_RISE_MAX_FAR * site.area)
    widest = max((f.width for f in site.frontages if f.is_public), default=0.0)
    if widest < bc.HIGH_RISE_ROAD_BIG_M:
        total_high = min(total_high, bc.HIGH_RISE_BIG_M2)
    gfa_high = min(ctx.far_gfa, total_high)
    if not ctx.use_permitted:
        reason = ctx.use_reason
    elif plan_cap is not None:
        reason = f"The plan caps building height at {plan_cap:g} m in this zone."
    elif not ctx.high_rise_allowed:
        reason = f"High-rise access test not met: {ctx.high_rise_reason}."
    elif gfa_high < bc.HIGH_RISE_M / f2f * MIN_PLATE_M2:
        ok, reason = False, "The floor-area limit is too small for a building of 23 m or more."
    ctx.classes["high"] = ClassSpec(
        id="high", label="High-rise, 23 m or taller",
        height_class="23 m or taller (high-rise)",
        min_height=bc.HIGH_RISE_M, height_cap=None, max_storeys=None,
        tiers=(Tier(0.0, metres(rs_high), bc.HIGH_RISE_SETBACK_M),),
        road_setbacks=rs_high, boundary_setback=bc.HIGH_RISE_SETBACK_M,
        gfa_limit=gfa_high, total_limit=total_high, available=ok, reason=reason, high_rise=True,
    )


# ------------------------------------------------------------------- response


def _site_info(site: Site, frame: LocalFrame, governing: frozenset[int] | None = None
               ) -> SiteInfo:
    """``governing``: indices of the roads whose height limit applies."""
    if governing is None:
        gov = site.governing_frontage
        governing = frozenset({gov.index}) if gov else frozenset()
    return SiteInfo(
        origin=LonLat(lon=frame.origin_lon, lat=frame.origin_lat),
        metric_crs="EPSG:32647",
        area_m2=round(site.area, 2),
        area_rai=round(site.area / 1600.0, 4),
        perimeter_m=round(site.perimeter, 2),
        plot_local=polygon_local(site.plot, frame),
        edges=[
            EdgeInfo(index=e.index, length_m=round(e.length, 2),
                     kind="road" if e.is_road else "boundary", frontage_index=e.frontage_index,
                     a_local=list(frame.xy(*e.a)), b_local=list(frame.xy(*e.b)))
            for e in site.edges
        ],
        frontages=[
            FrontageInfo(
                index=f.index, road_name=f.name, road_width_m=f.width,
                width_source=f.width_source, length_m=round(f.length, 2),
                is_governing=f.index in governing,
                line_local=[p for g in getattr(f.line, "geoms", [f.line])
                            for p in line_local(g, frame)],
                far_side_local=[p for g in getattr(f.far_line, "geoms", [f.far_line])
                                for p in line_local(g, frame)],
                centreline_local=[p for g in getattr(f.centre_line, "geoms", [f.centre_line])
                                  for p in line_local(g, frame)],
            )
            for f in site.frontages
        ],
    )


def _envelope(ctx: Context, spec: ClassSpec, frame: LocalFrame) -> Envelope:
    site = ctx.site
    env = build_envelope(site, spec.tiers, spec.height_cap,
                         ctx.height_roads.far_line if ctx.height_roads else None)
    ctx.envelopes[spec.id] = env
    from shapely.geometry import Polygon as _Polygon

    ground = env.ground if spec.height_cap != 0.0 else _Polygon()
    available = spec.available
    reason = spec.reason
    peak = env.peak_height() if not ground.is_empty else 0.0
    if available and ground.is_empty:
        available, reason = False, "The setbacks leave no buildable area on this plot."
    if available and spec.high_rise and peak < bc.HIGH_RISE_M:
        available = False
        reason = (f"The road height limit allows only {peak:.1f} m here, below the 23 m that "
                  "defines a high-rise.")
    if available and spec.min_height > 0 and peak <= spec.min_height and not spec.high_rise:
        available = False
        reason = (f"The road height limit allows only {peak:.1f} m here, so this class adds "
                  "nothing over the low-rise class.")
    slices: list[Slice] = []
    capacity = 0.0
    f2f = ctx.options.floor_to_floor_m
    if not ground.is_empty and spec.height_cap != 0.0:
        for level, z1 in enumerate(storey_tops(spec, f2f, peak), start=1):
            plate = env.plate(z1)
            if plate.is_empty or plate.area < MIN_PLATE_M2:
                break
            capacity += plate.area
            slices.append(Slice(level=level, z0=round(z1 - f2f, 3), z1=round(z1, 3),
                                polygons_local=multipolygon_local(plate, frame),
                                area_m2=round(plate.area, 2)))
    if spec.height_cap == 0.0:
        positions, indices, volume, peak = [], [], 0.0, 0.0
    else:
        positions, indices = envelope_mesh(env, frame.ox, frame.oy)
        volume = env.volume() if not ground.is_empty else 0.0
    road_zone, bnd_zone = setback_zones(site, spec.tiers[-1].road_setbacks,
                                        spec.tiers[-1].boundary_setback)
    return Envelope(
        id=spec.id,  # type: ignore[arg-type]
        label=spec.label,
        available=available,
        unavailable_reason=reason,
        height_class=spec.height_class,
        min_height_m=spec.min_height,
        max_height_m=spec.height_cap,
        road_setback_m=[round(s, 3) for s in spec.tiers[0].road_setbacks],
        boundary_setback_m=spec.boundary_setback,
        footprint_local=multipolygon_local(ground, frame),
        footprint_geo=geojson_geo(ground),
        footprint_area_m2=round(ground.area, 2),
        peak_height_m=round(peak, 2),
        volume_m3=round(volume, 1),
        slices=slices,
        gfa_capacity_m2=round(capacity, 2),
        mesh=Mesh(positions=positions, indices=indices),
        road_setback_zones_local=multipolygon_local(road_zone, frame),
        boundary_setback_zones_local=multipolygon_local(bnd_zone, frame),
    )


def _rules(ctx: Context, zone: ZoneInfo, rules: ZoneRules | None, station: StationTest
           ) -> list[RuleResult]:
    site, a = ctx.site, ctx.site.area
    condo = ctx.building_type == "condominium"
    out: list[RuleResult] = []
    zv = zone.rule_set

    def add(**kw) -> None:
        out.append(RuleResult(**kw))

    add(id="zone.identify", category="zoning", title="Land-use zone",
        source=plan_src(str(rules.clause) if rules else "7"), verification="verified"
        if zone.source == "bma_gis" else "provisional", applies=True,
        conditions="Plot location on the plan's land-use map (BMA City Planning GIS layer).",
        calculation="Point-in-polygon of the plot against the 607 zone polygons; the zone "
                    "covering the largest share of the plot applies.",
        result=f"{zone.subzone or zone.code}: {zone.name_en}")
    add(id="density.far", category="density", title="Floor area ratio (FAR)",
        source=plan_src(f"{rules.clause} para. 3 (1)" if rules else "—"), verification=zv,
        applies=True,
        conditions="Total floor area of all storeys of all buildings ÷ plot area.",
        calculation=f"FAR {ctx.far:g} × {_fmt(a, 1)} m² = {_fmt(ctx.far_gfa)} m²",
        value=round(ctx.far_gfa, 1), unit="m²",
        result=f"At most {_fmt(ctx.far_gfa)} m² of floor area")
    osr_at_max = ctx.osr_pct / 100 * ctx.max_gfa
    add(id="open_space.osr", category="open_space", title="Open space ratio (OSR)",
        source=plan_src(f"{rules.clause} para. 3 (2)" if rules else "—"), verification=zv,
        applies=True,
        conditions="Open space as a share of the floor area actually built (not of the plot); "
                   "never less than the building-control minimum.",
        calculation=f"{ctx.osr_pct:g}% × floor area; at the maximum floor area "
                    f"{_fmt(ctx.max_gfa)} m² → {_fmt(osr_at_max)} m²",
        value=round(osr_at_max, 1), unit="m²",
        result=f"{ctx.osr_pct:g}% of floor area as open space")
    min_os = bc.RESIDENTIAL_OPEN_SPACE_SHARE * a
    add(id="open_space.minimum", category="open_space",
        title="Minimum open space for a residential building",
        source=bc.bmao("52 (1)"), verification="verified", applies=True,
        conditions="Residential building; applies with MR 33 cl. 6 (1) for high-rise and "
                   "extra-large buildings. Ground with nothing above it counts, including "
                   "structures no higher than 1.20 m.",
        calculation=f"30% × {_fmt(a, 1)} m² = {_fmt(min_os, 1)} m² → building footprint at most "
                    f"{_fmt(a - min_os, 1)} m² (70%)",
        value=round(min_os, 1), unit="m²",
        result=f"At least {_fmt(min_os)} m² open; required = max(30% of plot, OSR × floor area)")
    req_os = ctx.open_space_required(ctx.max_gfa)
    add(id="open_space.permeable", category="open_space", title="Permeable planted area",
        source=plan_src(f"{rules.clause} para. 3 (2)" if rules else "—"), verification=zv,
        applies=True,
        conditions="At least half of the open space must be water-permeable ground planted "
                   "with trees.",
        calculation=f"50% × {_fmt(req_os)} m² (open space at maximum floor area) = "
                    f"{_fmt(req_os * PERMEABLE_SHARE_OF_OPEN_SPACE)} m²",
        value=round(req_os * PERMEABLE_SHARE_OF_OPEN_SPACE, 1), unit="m²",
        result=f"At least {_fmt(req_os * PERMEABLE_SHARE_OF_OPEN_SPACE)} m² permeable and planted")

    if condo and rules:
        add(id="use.multi_unit_residential", category="use",
            title="Multi-unit residential: permitted size",
            source=plan_src(rules.condo_clause), verification=zv, applies=True,
            conditions="Size bands for multi-unit residential buildings in this zone, each with "
                       "its road or station condition.",
            calculation=ctx.use_cap_reason or "Prohibited in this zone.",
            value=None if math.isinf(ctx.use_cap) else round(ctx.use_cap, 1),
            unit=None if math.isinf(ctx.use_cap) else "m²",
            result=ctx.use_reason)
        needs_road = [t for t in rules.condo_tiers if t.min_road_m > 0]
        if needs_road:
            t = needs_road[0]
            rt = road_tier(t.min_road_m)
            ok, why = _road_test(site, t.min_road_m)
            add(id="use.road_condition", category="access",
                title=f"\"On a public road of at least {t.min_road_m:g} m\"",
                source=plan_src(rt.item), verification="provisional", applies=True,
                conditions=f"Plot side of at least {rt.min_frontage_m:g} m on a public road with "
                           f"right-of-way ≥ {rt.min_road_m:g} m, kept continuously to a "
                           f"connecting public road (≥ {rt.connects_to_m[0]:g} m one end, "
                           f"≥ {rt.connects_to_m[1]:g} m the other); land within "
                           f"{rt.max_depth_m:g} m of the road.",
                calculation=why + (
                    ". Continuity to a connecting road is "
                    + ("confirmed by the user." if ctx.options.road_continuity_confirmed
                       else "assumed, not measured: confirm on site.")
                ),
                result="Met" if ok else "Not met")
            near = station.nearest
            add(id="use.station_condition", category="access",
                title="Within 500 m of a mass-transit station",
                source=plan_src("37"), verification=station.verification, applies=True,
                conditions="Alternative to the road condition. Measured from the station "
                           "platform boundary.",
                calculation=(f"Nearest station {near.name_th} ({near.line}): "
                             f"{near.distance_m:,.0f} m from the plot. " if near else
                             "No station found. ") + station.method,
                value=near.distance_m if near else None, unit="m" if near else None,
                result="Within 500 m" if station.within_500m else "Not within 500 m")
    elif not condo:
        add(id="use.detached_house", category="use", title="Detached house",
            source=plan_src(str(rules.clause) if rules else "—"), verification="provisional",
            applies=True, conditions="Single-family dwelling.",
            calculation="Not listed among the prohibited uses of this zone.",
            result=ctx.use_reason)

    add(id="density.far_bonus", category="density", title="FAR bonus",
        source=plan_src("50–57"), verification=zv, applies=False,
        conditions="Up to +20% floor area for affordable housing, rainwater retention, a "
                   "certified green building and similar measures.",
        calculation=f"Not applied. With the full bonus the limit would be FAR "
                    f"{ctx.far * 1.2:g} = {_fmt(ctx.far_gfa * 1.2)} m².",
        result="Not included in the figures")
    add(id="density.max_floor_area", category="density", title="Maximum floor area on this plot",
        source=plan_src(str(rules.clause) if rules else "—"), verification=zv, applies=True,
        conditions="The lower of the FAR limit and the use cap.",
        calculation=f"min(FAR {_fmt(ctx.far_gfa)} m², use cap "
                    f"{'none' if math.isinf(ctx.use_cap) else _fmt(ctx.use_cap) + ' m²'}) = "
                    f"{_fmt(ctx.max_gfa)} m²",
        value=round(ctx.max_gfa, 1), unit="m²",
        result=f"{_fmt(ctx.max_gfa)} m², set by: {ctx.binding}")

    tall_class = ctx.classes.get("mid") if condo else ctx.classes.get("low")
    for f in site.frontages:
        cls = tall_class or ctx.classes["low"]
        rs = cls.road_setbacks[f.index]
        eff = cls.tiers[0].road_setbacks[f.index]
        calc = rs.calculation
        if eff > rs.metres + 1e-9:
            calc += (f". The BMA Ordinance cl. 55 clear space around the building is larger "
                     f"({eff:g} m), so {eff:.2f} m applies")
        add(id=f"setback.road.{f.index}", category="setback",
            title=f"Setback from road {f.index + 1}" + (f" ({f.name})" if f.name else ""),
            source=rs.source, verification="verified", applies=True,
            conditions=rs.conditions, calculation=calc,
            value=round(eff, 3), unit="m",
            result=f"Building line at least {eff:.2f} m inside the road boundary")
    if not site.frontages:
        add(id="setback.road", category="setback", title="Setback from the public road",
            source=bc.mr55("41"), verification="missing", applies=False,
            conditions="Needs the plot edge that faces the road and the road's width.",
            calculation="Not evaluated: no road frontage marked.",
            result="Mark the side facing the road to apply this rule")

    gov = site.governing_frontage
    if gov:
        s0 = (tall_class or ctx.classes["low"]).tiers[0].road_setbacks[gov.index]
        add(id="height.road_plane", category="height", title="Height limit from the road",
            source=bc.mr55("44"), verification="verified", applies=True,
            conditions="At every point, building height ≤ 2 × horizontal distance to the far "
                       "side of the nearest public road. Also BMA Ordinance cl. 49.",
            calculation=f"Road {gov.index + 1} is {gov.width:g} m wide. At the building line "
                        f"({s0:.2f} m in): 2 × ({gov.width:g} + {s0:.2f}) = "
                        f"{2 * (gov.width + s0):.1f} m, rising 2 m for every metre further back.",
            value=round(2 * (gov.width + s0), 2), unit="m",
            result=f"{2 * (gov.width + s0):.1f} m at the building line, +2 m per metre of depth")
        hr = ctx.height_roads
        if hr and len(site.public_frontages) > 1:
            if hr.both:
                outcome = "Both roads limit the height: " + hr.describe()
                extra = (" A building kept within 60 m could be measured from the wider road "
                         "alone; the tool does not model that and applies both limits, which "
                         "is never looser than clause 44.")
            else:
                outcome = f"The wider road alone sets the height limit: {hr.describe()}"
                extra = ""
            add(id="height.two_roads", category="height", title="Plot on two roads",
                source=bc.mr55("45–46"), verification="provisional", applies=True,
                conditions="The wider of two unequal roads may set the height limit for the "
                           "whole building if, on a corner plot, the building is no longer "
                           "than 60 m along the narrower road (cl. 46), or, on a through plot, "
                           "the roads are no more than 60 m apart and the building is no wider "
                           "than 60 m along the wider road (cl. 45). Otherwise clause 44 "
                           "applies: each point is limited by its nearest public road.",
                calculation=f"Measured on the buildable area: {hr.reason}." + extra
                            + " The BMA Ordinance has no such clause; that MR 55 applies in "
                              "Bangkok is the tool's reading.",
                result=outcome)
    else:
        add(id="height.road_plane", category="height", title="Height limit from the road",
            source=bc.mr55("44"), verification="missing", applies=False,
            conditions="Needs the plot edge that faces the road and the road's width.",
            calculation="Not evaluated: no road frontage marked.",
            result="Mark the side facing the road to apply this rule")

    if condo:
        policy = ctx.options.conflict_policy
        add(id="setback.boundary.low", category="setback",
            title="Side and rear setback, building up to 9 m",
            source=bc.mr55("50 (1)"), verification="verified", applies=True,
            conditions="Wall with windows, doors, vents or a balcony. (A blank wall may come to "
                       "0.5 m; the tool assumes openings on every side.)",
            calculation="2 m from the plot boundary", value=2.0, unit="m",
            result="2 m from side and rear boundaries")
        add(id="setback.boundary.mid", category="setback",
            title="Side and rear setback, building over 9 m and under 23 m",
            source=bc.mr55("50 (2)") if policy == "stricter" else bc.bmao("54"),
            verification="provisional", applies=True,
            conditions="MR 55 sets 3 m for the whole building once it is over 9 m; BMA "
                       "Ordinance cl. 54 sets 2 m for storeys up to 9 m and 3 m above. Sources "
                       "disagree on which governs in Bangkok.",
            calculation=("Stricter of the two: 3 m at every storey" if policy == "stricter" else
                         "Bangkok ordinance alone: 2 m up to 9 m, 3 m above"),
            value=3.0, unit="m",
            result="3 m from side and rear boundaries" if policy == "stricter"
            else "2 m up to 9 m, then 3 m")
        add(id="setback.clear_space", category="setback",
            title="Clear space around the building",
            source=bc.bmao("55"), verification="verified", applies=True,
            conditions="Open space all round the building on its own plot: 1 m for a building "
                       "up to 15 m, 2 m above 15 m. It also binds on the road side.",
            calculation="Low-rise class: at least 1 m on every side. Mid-rise class (9–23 m): "
                        "2 m applied to the whole class, so a design may pass 15 m freely.",
            value=2.0, unit="m", result="At least 1 m (up to 15 m) or 2 m (over 15 m) all round")
        add(id="building_class.high_rise", category="building_class",
            title="High-rise or extra-large building",
            source=bc.mr33("1, 2, 3, 4, 5, 6"), verification="verified",
            applies=ctx.high_rise_allowed,
            conditions="Building of 23.00 m or more (to the roof-deck floor), or 10,000 m² or "
                       "more. Needs 12 m of frontage on a public road ≥ 10 m wide (≥ 18 m if "
                       "over 30,000 m²).",
            calculation=f"Access test: {ctx.high_rise_reason}. If built: 6 m from every boundary "
                        "and the road (above and below ground), 6 m fire road all round, FAR "
                        "≤ 10, open space ≥ 30% of the plot.",
            value=6.0, unit="m",
            result="High-rise possible, with 6 m setbacks all round" if ctx.high_rise_allowed
            else "High-rise not possible on this plot")
        add(id="parking.requirement", category="parking", title="Car parking",
            source=bc.bmao("83–85"), verification="verified", applies=True,
            conditions="Condominium: the greater of one space per unit of 60 m² or more, and "
                       "one per 120 m² of floor area if a large building (over 2,000 m², or "
                       "15 m and over 1,000 m²).",
            calculation="Counted per concept. Parking floors are "
                        + ("counted" if ctx.options.count_parking_in_far else "not counted")
                        + " toward FAR (the texts count them; some practice deducts them).",
            result="See each concept")
        add(id="environment.eia", category="environment",
            title="Environmental impact assessment",
            source=Source(instrument="MNRE notification on EIA projects B.E. 2566",
                          clause="Annex 4 item 31", url=bc.EIA_URL),
            verification="provisional", applies=True,
            conditions="Multi-unit residential building with 80 or more units, or 4,000 m² or "
                       "more of usable area.",
            calculation="Checked per concept against estimated units and floor area. How "
                        "'usable area' is counted is not confirmed; total floor area is used.",
            result="Flagged per concept (a report requirement, not a prohibition)")
    else:
        add(id="setback.boundary.low", category="setback", title="Side and rear setback",
            source=bc.mr55("50 (1)"), verification="verified", applies=True,
            conditions="Wall with windows, doors, vents or a balcony; building up to 9 m.",
            calculation="2 m from the plot boundary", value=2.0, unit="m",
            result="2 m from side and rear boundaries")
        add(id="setback.house_clear_space", category="setback",
            title="Clear space around the building",
            source=bc.bmao("55–56"), verification="provisional", applies=True,
            conditions="1 m of open space all round a building up to 15 m. Houses up to 300 m² "
                       "are exempt; the tool applies it to every house to stay on the safe side.",
            calculation="Road-side building line at least 1 m inside the road boundary",
            value=1.0, unit="m", result="At least 1 m on the road side")

    if rules and rules.plan_height_cap_m:
        add(id="height.plan_cap", category="height", title="Height cap in the plan",
            source=plan_src(str(rules.clause)), verification=zv, applies=True,
            conditions="Zone-wide cap, road level to the top of the wall of the highest storey.",
            calculation=f"{rules.plan_height_cap_m:g} m", value=rules.plan_height_cap_m,
            unit="m", result=f"No building over {rules.plan_height_cap_m:g} m")

    if condo:
        add(id="setback.parking_floor", category="setback",
            title="Parking floors: open space to neighbouring land",
            source=bc.bmao("95 (1), 96"), verification="provisional", applies=True,
            conditions="An above-ground parking floor ventilated through openings needs "
                       f"{bc.PARKING_FLOOR_BOUNDARY_M:g} m of open space to adjacent land; a "
                       "wall closer than that must be a fire wall with no openings. The road "
                       "setback counts as that space on the road side (cl. 97).",
            calculation="The tool assumes openings on every façade, so a concept with parking "
                        f"floors keeps {bc.PARKING_FLOOR_BOUNDARY_M:g} m from side and rear "
                        "boundaries. A blank fire wall nearer the boundary is not modelled.",
            value=bc.PARKING_FLOOR_BOUNDARY_M, unit="m",
            result=f"Parking floors at least {bc.PARKING_FLOOR_BOUNDARY_M:g} m from "
                   "neighbouring land")
        widest = max((f.width for f in site.public_frontages), default=None)
        add(id="access.parking_road", category="access",
            title=f"Access road for {bc.PARKING_ACCESS_SPACES} or more parking spaces",
            source=bc.bmao("90"), verification="provisional", applies=True,
            conditions=f"With {bc.PARKING_ACCESS_SPACES} or more parking spaces, the entrance "
                       f"must join a public way at least {bc.PARKING_ACCESS_ROAD_M:g} m wide "
                       "that continues to a wider one.",
            calculation=("No public road is marked." if widest is None else
                         f"The widest public road marked is {widest:g} m. That it continues "
                         "to a wider road is assumed, like the road's width."),
            result="Checked per concept against its number of parking spaces")
        add(id="access.clear_strip", category="access",
            title="Clear 12 m strip from the road to a high-rise",
            source=bc.mr33("2"), verification="missing", applies=False,
            conditions="A high-rise or extra-large building needs the plot to stay at least "
                       "12 m wide, and clear, from its road frontage to the building.",
            calculation="Not evaluated: the tool checks the 12 m frontage but not the width "
                        "of the plot between the road and the building.",
            result="Check on the site layout")
        add(id="environment.eia_riverside", category="environment",
            title="Environmental impact assessment beside a river",
            source=Source(instrument="MNRE notification on EIA projects B.E. 2566",
                          clause="Annex 4 item 27", url=bc.EIA_URL),
            verification="missing", applies=False,
            conditions="A high-rise or extra-large building next to a listed river needs an "
                       "EIA whatever its number of units.",
            calculation="Not evaluated: the tool does not hold the list of rivers.",
            result="Check separately for a riverside plot")
    add(id="access.on_public_way", category="access",
        title="Building counted as on a public way",
        source=bc.bmao("52 (6), 53"), verification="missing", applies=False,
        conditions="A building is 'on a public way' only if the façade facing it is longer "
                   "than 1/8 of the building's perimeter and within 20 m of it. Otherwise it "
                   "needs front open space (6 m up to 3 storeys, 12 m above) along 1/6 of its "
                   "perimeter, joined to the road by a 6 m internal road.",
        calculation="Not evaluated: it depends on the building's façades, which a massing "
                    "concept does not fix.",
        result="Check in design")
    add(id="setback.corner_chamfer", category="setback",
        title="Chamfer at a corner of two public roads",
        source=bc.mr55("5"), verification="missing", applies=False,
        conditions="At a corner of two public roads meeting at less than 135°, nothing may "
                   "be built inside a 4 m chamfer (BMA Ordinance cl. 51: roads 3–8 m wide).",
        calculation="Not evaluated. On a corner plot the road setbacks usually keep the "
                    "building clear of the chamfer, but the tool does not test it.",
        result="Check on a corner plot")
    add(id="height.wide_road_nearby", category="height",
        title="Height measured from a road of 80 m or more nearby",
        source=bc.bmao("49 para. 2"), verification="missing", applies=False,
        conditions="A building on, or within 100 m of, a public road at least 80 m wide, "
                   "with access at least 12 m wide to it, may measure its height limit from "
                   "that road.",
        calculation="Not evaluated. This is a relaxation, so leaving it out keeps the "
                    "envelope on the cautious side.",
        result="Not used; the marked road sets the limit")

    ov = ctx.overlays
    ord_src = Source(instrument="BMA area ordinances (GIS layer, 147 mapped areas)", clause=None,
                     url="https://asa.or.th/bb-zonings/")
    if ov is None:
        add(id="overlay.ordinances", category="overlay", title="Area ordinances",
            source=ord_src, verification="missing", applies=False,
            conditions="Riverside, conservation, palace surroundings and main-road strips.",
            calculation="Ordinance map not available.", result="Not checked")
    else:
        hit = [o for o in ov if o.affects_residential]
        other = [o for o in ov if not o.affects_residential]
        add(id="overlay.ordinances", category="overlay", title="Area ordinances",
            source=ord_src, verification="provisional", applies=bool(hit),
            conditions="Does the plot lie inside a mapped ordinance area (riverside 45 m strip, "
                       "Rattanakosin and palace surroundings, 15 m strips along listed main "
                       "roads, and others)? Map vintage 2021; a few listed ordinances were "
                       "repealed in 2023.",
            calculation=(
                "Plot intersects: " + "; ".join(f"{o.name_th} [{o.code}]" for o in hit)
                if hit else "No mapped ordinance area that affects housing intersects the plot"
            ) + (f". Also inside {len(other)} retail/signage ordinance area(s), which do not "
                 "restrict a residential building." if other else "."),
            result=("Inside an ordinance area: its restrictions are NOT evaluated" if hit
                    else "No area ordinance affecting housing on this plot"))
    add(id="overlay.other", category="overlay", title="Other overlays",
        source=Source(instrument="Air Navigation Act; plan open-space and transport plans",
                      clause=None, url=None),
        verification="missing", applies=False,
        conditions="Airport height surfaces, waterway setbacks (3–6 m from a khlong), planned "
                   "road-widening lines, registered monuments.",
        calculation="Not evaluated by the tool.",
        result="Check separately")
    return out


def _assumptions(ctx: Context, station: StationTest) -> list[Assumption]:
    o = ctx.options
    items = [
        ("plan_in_force", "The 2013 Comprehensive Plan (B.E. 2556) is applied. Its 4th revision "
         "is expected in late 2027 and renumbers the zones.", "verified"),
        ("road_model", "The marked plot edges are taken as the road boundary, and the road as a "
         "strip of the stated right-of-way width symmetric about its centreline.", "provisional"),
        ("road_width", "Road width is the figure shown in the inputs. The BMA register gives a "
         "right-of-way width for registered public roads only; have it certified by the "
         "district office.", "provisional"),
        ("openings", "Every façade is assumed to have windows or balconies, so the larger "
         "boundary setbacks apply on all sides.", "provisional"),
        ("conflict", "Where MR 55 and the BMA Ordinance differ, "
         + ("the stricter is applied." if o.conflict_policy == "stricter"
            else "the BMA Ordinance figure is applied (practitioner reading)."), "provisional"),
        ("floor_area", "All storeys count toward floor area, including parking floors"
         + ("." if o.count_parking_in_far else " — except that parking floors are excluded "
            "from FAR by the current setting."), "provisional"),
        ("planning_ratios", f"Concept figures use {o.floor_to_floor_m:g} m floor-to-floor, "
         f"{bc.PARKING_GROSS_M2_PER_SPACE:g} m² gross per space on parking floors, surface "
         f"parking at {bc.SURFACE_PARKING_M2_PER_SPACE:g} m² per space on up to half of the "
         f"open ground not needed for planting, {o.avg_unit_area_m2:g} m² average unit and "
         f"{bc.RESIDENTIAL_EFFICIENCY:.0%} sellable efficiency. These are planning assumptions, "
         "not rules.", "provisional"),
        ("station", station.method, station.verification),
        ("overlays", "The plot is checked against the mapped area ordinances, but an "
         "ordinance's restrictions are not evaluated. Airport height surfaces, waterway "
         "setbacks and planned road-widening lines are not checked at all.", "missing"),
        ("road_continuity", "The access road is "
         + ("confirmed by the user" if o.road_continuity_confirmed else "assumed")
         + " to keep its width until it meets another public road.",
         "verified" if o.road_continuity_confirmed else "provisional"),
        ("context_data", "Surrounding building heights are the BMA survey of 2021; newer "
         "buildings may be missing or shown at a default height.", "verified"),
    ]
    return [Assumption(id=i, text=t, status=s) for i, t, s in items]  # type: ignore[arg-type]


def analyze(req: AnalyzeRequest, store: DataStore) -> AnalyzeResponse:
    t0 = time.perf_counter()
    warnings: list[str] = []

    def done(resp: AnalyzeResponse) -> AnalyzeResponse:
        resp.computed_in_ms = round((time.perf_counter() - t0) * 1000, 1)
        return resp

    coords = req.plot.coordinates
    if not coords or len(coords[0]) < 3:
        return done(AnalyzeResponse(ok=False, errors=["The plot needs at least three corners."]))
    if len(coords) > 1:
        warnings.append("Holes in the plot outline are ignored.")
    try:
        ring_geo = [(float(p[0]), float(p[1])) for p in coords[0]]
    except (TypeError, ValueError, IndexError):
        return done(AnalyzeResponse(ok=False, errors=["The plot has invalid coordinates."]))
    if any(not (100.2 <= x <= 101.0 and 13.4 <= y <= 14.1) for x, y in ring_geo):
        return done(AnalyzeResponse(
            ok=False, errors=["The plot is outside Bangkok. Draw it inside the city."]))
    ring = list(to_metric(shape({"type": "LineString", "coordinates": ring_geo})).coords)
    try:
        site = build_site(ring, [f.model_dump() for f in req.frontages])
    except SiteError as exc:
        return done(AnalyzeResponse(ok=False, errors=[str(exc)]))
    warnings += site.warnings

    if req.origin:
        frame = LocalFrame.at(req.origin.lon, req.origin.lat)
    else:
        c = site.plot.centroid
        frame = LocalFrame.at(*metric_to_lonlat(c.x, c.y))
    site_info = _site_info(site, frame)

    zone, zw = _zone(req, site, store)
    if zone is None:
        return done(AnalyzeResponse(ok=False, errors=zw, warnings=warnings, site=site_info))
    warnings += zw
    rules = ZONES.get(zone.code)
    station = _station(req, site, store)
    if rules is None:
        return done(AnalyzeResponse(
            ok=False, site=site_info, zone=zone, station=station, warnings=warnings,
            errors=[f"Zone {zone.code} ({zone.name_th}) is outside the tool's rule set, which "
                    "covers residential (ย.) and commercial (พ.) zones."]))

    ctx = Context(site=site, building_type=req.building_type, options=req.options,
                  zone_code=zone.code, zone_rules=rules, far=zone.far, osr_pct=zone.osr_pct,
                  station_within=station.within_500m)
    ctx.overlays = _overlays(site, store)
    for o in ctx.overlays or []:
        if o.affects_residential:
            warnings.append(f"The plot lies inside an ordinance area: {o.name_th}"
                            + (f" ({o.area_th})" if o.area_th else "")
                            + ". Its restrictions are not evaluated.")
    if req.building_type == "condominium":
        _limits_condo(ctx, rules, station)
    else:
        _limits_house(ctx)
    _classes(ctx, rules)

    # Which road(s) limit the height: decided once, on the largest buildable
    # region (the low-rise one), so it is the cautious choice for every class.
    low = ctx.classes["low"].tiers[0]
    ctx.height_roads = height_roads(
        site, footprint_region(site, low.road_setbacks, low.boundary_setback))
    site_info = _site_info(site, frame, ctx.height_roads.indices)

    for f in site.frontages:
        if not f.is_public:
            warnings.append(f"Road {f.index + 1} is marked as not public; it cannot support the "
                            "road-width conditions.")
    if zone.rule_set != "verified":
        warnings.append(f"Rules for zone {zone.code} come from the same regulation text but "
                        "were not reviewed in detail; the tool's verified scope is ย.4.")

    envelopes = [_envelope(ctx, ctx.classes[cid], frame) for cid in ("low", "mid", "high")]
    for env in envelopes:
        spec = ctx.classes[env.id]
        if spec.available != env.available:
            ctx.classes[env.id] = ClassSpec(**{**spec.__dict__, "available": env.available,
                                              "reason": env.unavailable_reason})

    show = next((e for e in envelopes if e.available and e.id == "mid"), None) or next(
        (e for e in envelopes if e.available), envelopes[0])
    gov = site.governing_frontage
    plane = None
    if gov is not None:
        cap = max(12.0, min(max(e.peak_height_m for e in envelopes) + 6.0, 120.0))
        from shapely.ops import unary_union as _union

        hp = height_plane_mesh(
            site, ctx.envelopes["low"].field, frame.ox, frame.oy, cap,
            _union([f.road_surface for f in ctx.height_roads.frontages]))
        if hp:
            plane = Mesh(positions=hp[0], indices=hp[1])
    from shapely.ops import unary_union
    surface = unary_union([f.road_surface for f in site.frontages]) if site.frontages else None
    constraints = ConstraintLayers(
        road_setback_zones_local=show.road_setback_zones_local,
        boundary_setback_zones_local=show.boundary_setback_zones_local,
        road_surface_local=multipolygon_local(surface, frame),
        height_plane=plane,
    )

    min_os = ctx.open_space_required(ctx.max_gfa)
    limits = Limits(
        far=ctx.far,
        far_gfa_m2=round(ctx.far_gfa, 1),
        use_cap_gfa_m2=None if math.isinf(ctx.use_cap) else round(ctx.use_cap, 1),
        use_cap_reason=ctx.use_cap_reason,
        max_gfa_m2=round(ctx.max_gfa, 1),
        binding_constraint=ctx.binding,
        min_open_space_m2_at_max_gfa=round(min_os, 1),
        max_coverage_m2=round(max(site.area - min_os, 0.0), 1),
        max_coverage_pct=round(max(site.area - min_os, 0.0) / site.area * 100, 1),
        high_rise_allowed=ctx.high_rise_allowed,
        high_rise_reason=ctx.high_rise_reason,
        use_permitted=ctx.use_permitted,
        use_reason=ctx.use_reason,
    )
    if not ctx.use_permitted:
        warnings.append(ctx.use_reason)

    concepts = generate_concepts(ctx, frame) if ctx.use_permitted else []
    if ctx.use_permitted and len(concepts) < 2:
        warnings.append("Fewer than two concept designs fit this plot under the rules; see the "
                        "envelope notes for what limits it.")

    return done(AnalyzeResponse(
        ok=True, warnings=warnings, site=site_info, zone=zone, station=station, limits=limits,
        rules=_rules(ctx, zone, rules, station), envelopes=envelopes, constraints=constraints,
        concepts=concepts, overlays=ctx.overlays, assumptions=_assumptions(ctx, station),
    ))
