"""Compliance validation.

Independent of the generator: it receives finished floor plates and measures
them against the rules again (distances, areas, heights), deriving each
requirement from what the concept actually is (its height, floor area and
storeys), not from the class the generator aimed for.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

from shapely.geometry import Polygon
from shapely.ops import unary_union

from core.schemas import CheckItem, ConceptMetrics, Source
from geometry.envelope import HEIGHT_RATIO
from regulations import building_control as bc
from regulations.model import Context
from regulations.plan_2556 import PERMEABLE_SHARE_OF_OPEN_SPACE, PLAN_NAME, PLAN_URL
from regulations.roads import height_roads

DIST_TOL = 0.02  # metres
AREA_TOL = 0.5  # square metres


@dataclass(frozen=True)
class Plate:
    level: int
    z0: float
    z1: float
    use: str  # residential | parking | lobby
    geom: Polygon


@dataclass(frozen=True)
class Program:
    total_area: float
    residential_area: float
    parking_area: float
    counted_area: float  # floor area counted toward FAR
    height: float
    storeys: int
    units: int
    parking_required: int
    parking_calc: str
    parking_structured: int
    parking_at_grade: int

    @property
    def parking_provided(self) -> int:
        return self.parking_structured + self.parking_at_grade


def program_of(ctx: Context, plates: list[Plate]) -> Program:
    total = sum(p.geom.area for p in plates)
    parking = sum(p.geom.area for p in plates if p.use == "parking")
    residential = total - parking
    height = plates[-1].z1 if plates else 0.0
    o = ctx.options
    if ctx.building_type == "detached_house":
        units, n, calc = 1, 0, "Not evaluated for a detached house."
    else:
        units = int(residential * bc.RESIDENTIAL_EFFICIENCY // o.avg_unit_area_m2)
        n, calc = bc.parking_required(total, height, units, o.avg_unit_area_m2)
    # Surface parking: open-air parking counts as open space (MR 55 cl. 1), so
    # part of the open ground not needed for planting can hold cars.
    footprint = max((p.geom.area for p in plates), default=0.0)
    open_space = max(ctx.site.area - footprint, 0.0)
    planted = PERMEABLE_SHARE_OF_OPEN_SPACE * ctx.open_space_required(total)
    at_grade = 0
    if ctx.building_type == "condominium" and n > 0:
        at_grade = int(max(open_space - planted, 0.0) * bc.SURFACE_PARKING_SHARE
                       // bc.SURFACE_PARKING_M2_PER_SPACE)
        at_grade = min(at_grade, n)
    return Program(
        total_area=total,
        residential_area=residential,
        parking_area=parking,
        counted_area=total if o.count_parking_in_far else residential,
        height=height,
        storeys=len(plates),
        units=units,
        parking_required=n,
        parking_calc=calc,
        parking_structured=int(parking // bc.PARKING_GROSS_M2_PER_SPACE),
        parking_at_grade=at_grade,
    )


def _plan(clause: str) -> Source:
    return Source(instrument=PLAN_NAME, clause=clause, url=PLAN_URL)


def validate(ctx: Context, plates: list[Plate]) -> tuple[ConceptMetrics, list[CheckItem], bool]:
    site, o = ctx.site, ctx.options
    a = site.area
    prog = program_of(ctx, plates)
    footprint = unary_union([p.geom for p in plates]) if plates else Polygon()
    fp_area = footprint.area
    open_space = a - fp_area
    open_req = ctx.open_space_required(prog.total_area)
    condo = ctx.building_type == "condominium"
    rules = ctx.zone_rules
    zv = "verified" if rules and rules.code == "ย.4" else "provisional"
    checks: list[CheckItem] = []

    def add(rule_id, label, status, actual, limit, source, verification="verified", note=None):
        checks.append(CheckItem(rule_id=rule_id, label=label, status=status, actual=actual,
                                limit=limit, source=source, verification=verification,
                                note=note))

    high_rise = prog.height >= bc.HIGH_RISE_M
    extra_large = prog.total_area >= bc.EXTRA_LARGE_M2
    mr33 = high_rise or extra_large
    tall = prog.storeys > bc.SMALL_BUILDING_STOREYS or prog.height > bc.SMALL_BUILDING_M

    # 1. access
    public = [f for f in site.frontages if f.is_public]
    sides = sum(len(f.edge_indices) for f in public)
    add("access.public_road", "Plot faces a public road",
        "pass" if public else "fail",
        f"{sides} public road side{'' if sides == 1 else 's'} marked" if public
        else "no side marked",
        "at least one", bc.mr55("41, 44"), "provisional",
        None if public else "Without a public road frontage the road rules cannot be applied.")

    # 2. use
    if condo and rules:
        cap = ctx.use_cap
        ok = ctx.use_permitted and prog.total_area <= cap + AREA_TOL
        add("use.multi_unit_residential", f"Use permitted at this size in {rules.code}",
            "pass" if ok else "fail", f"{prog.total_area:,.0f} m²",
            "no cap" if math.isinf(cap) else f"≤ {cap:,.0f} m²", _plan(rules.condo_clause), zv,
            ctx.use_cap_reason)
    else:
        add("use.detached_house", "Detached house permitted in this zone", "pass",
            "detached house", "not a prohibited use", _plan(str(rules.clause) if rules else "—"),
            "provisional")

    # 3. FAR
    far_used = prog.counted_area / a
    add("density.far", "Floor area ratio",
        "pass" if prog.counted_area <= ctx.far * a + AREA_TOL else "fail",
        f"{far_used:.2f} ({prog.counted_area:,.0f} m²)", f"≤ {ctx.far:g} ({ctx.far * a:,.0f} m²)",
        _plan(f"{rules.clause} para. 3 (1)" if rules else "—"), zv,
        None if o.count_parking_in_far else "Parking floors excluded from FAR by setting.")

    # 4. open space
    add("open_space.required", "Open space",
        "pass" if open_space + AREA_TOL >= open_req else "fail",
        f"{open_space:,.0f} m² ({open_space / a:.0%} of plot)",
        f"≥ {open_req:,.0f} m² = max(30% of plot, {ctx.osr_pct:g}% of floor area)",
        bc.bmao("52 (1)"), "verified",
        "Footprint is the union of all storeys; open space is the rest of the plot.")
    add("open_space.permeable", "Permeable planted area", "info",
        f"{open_space:,.0f} m² of open space available",
        f"≥ {open_req * PERMEABLE_SHARE_OF_OPEN_SPACE:,.0f} m² permeable and planted",
        _plan(f"{rules.clause} para. 3 (2)" if rules else "—"), zv,
        "A landscape requirement to meet in design; the massing leaves room for it.")

    # 5. road setbacks
    for f in site.frontages:
        req = bc.road_setback(f.width, tall=tall, high_rise=mr33)
        clear = bc.clear_space(prog.height)
        need = max(req.metres, clear)
        note = req.calculation
        if clear > req.metres + 1e-9:
            note += (f". Clear space around a building "
                     f"{'over' if prog.height > bc.CLEAR_SPACE_HEIGHT_M else 'up to'} 15 m is "
                     f"{clear:g} m (BMA Ordinance cl. 55), which governs")
        actual = footprint.distance(f.line) if plates else 0.0
        add(f"setback.road.{f.index}",
            f"Setback from road {f.index + 1}" + (f" ({f.name})" if f.name else ""),
            "pass" if actual + DIST_TOL >= need else "fail",
            f"{actual:.2f} m", f"≥ {need:.2f} m", req.source, "verified", note)

    # 6. boundary setbacks
    if not site.boundary_lines.is_empty and plates:
        by_storey = False
        if mr33:
            need = bc.HIGH_RISE_SETBACK_M
            src, lim = bc.mr33("4"), "≥ 6.00 m (high-rise or extra-large)"
        elif prog.height <= bc.LOW_OPENING_BAND_M:
            need = 2.0
            src, lim = bc.mr55("50 (1)"), "≥ 2.00 m (building up to 9 m)"
        elif o.conflict_policy == "stricter":
            need = 3.0
            src, lim = bc.mr55("50 (2)"), "≥ 3.00 m (building over 9 m)"
        else:
            need, by_storey = 3.0, True
            src, lim = bc.bmao("54"), "≥ 2.00 m up to 9 m, ≥ 3.00 m above"
        worst = math.inf
        actual_min = math.inf
        for p in plates:
            d = p.geom.distance(site.boundary_lines)
            actual_min = min(actual_min, d)
            req = 2.0 if by_storey and p.z1 <= bc.LOW_OPENING_BAND_M + 1e-9 else need
            worst = min(worst, d - req)
        add("setback.boundary", "Setback from side and rear boundaries",
            "pass" if worst + DIST_TOL >= 0 else "fail", f"{actual_min:.2f} m", lim, src,
            "verified" if (mr33 or prog.height <= bc.LOW_OPENING_BAND_M) else "provisional",
            "Assumes openings on every façade.")

    # 7. road height limit
    # Which road(s) apply is decided from the building itself (cl. 45-46 are
    # conditions on the building's size), not taken from the envelope.
    hr = height_roads(site, footprint)
    gov = site.governing_frontage
    if gov and plates and hr.far_line is not None:
        worst_margin, worst_level = math.inf, 0
        for p in plates:
            limit = HEIGHT_RATIO * p.geom.distance(hr.far_line)
            if limit - p.z1 < worst_margin:
                worst_margin, worst_level = limit - p.z1, p.level
        wp = plates[worst_level - 1]
        add("height.road_plane", "Height limit from the road (2 : 1)",
            "pass" if worst_margin + DIST_TOL >= 0 else "fail",
            f"storey {worst_level} tops out at {wp.z1:.2f} m",
            f"≤ {wp.z1 + worst_margin:.2f} m at its nearest point to the road",
            bc.mr55("44"), "verified",
            f"Tightest storey has {worst_margin:.2f} m to spare. Measured to the far side of "
            f"{hr.describe()}. Height is taken to the top slab: parapets and rooftop rooms, "
            "which the rule counts, are not modelled.")
    else:
        add("height.road_plane", "Height limit from the road (2 : 1)", "not_checked",
            "—", "needs a road frontage", bc.mr55("44"), "missing")

    # 8. building class
    if condo:
        if mr33:
            f_ok = [f for f in public if f.longest_run + 1e-6 >= bc.HIGH_RISE_FRONTAGE_M]
            need_w = (bc.HIGH_RISE_ROAD_BIG_M if prog.total_area > bc.HIGH_RISE_BIG_M2
                      else bc.HIGH_RISE_ROAD_M)
            ok = any(f.width >= need_w for f in f_ok)
            best = max(public, key=lambda f: (f.width, f.longest_run), default=None)
            add("building_class.high_rise_access", "High-rise access",
                "pass" if ok else "fail",
                f"{best.longest_run:.1f} m frontage on a {best.width:g} m road" if best
                else "no public road",
                f"≥ 12 m frontage on a public road ≥ {need_w:g} m", bc.mr33("2"), "verified",
                "The road must keep that width to a connecting road of the same width.")
            add("building_class.high_rise_far", "High-rise floor area ratio",
                "pass" if prog.total_area <= bc.HIGH_RISE_MAX_FAR * a + AREA_TOL else "fail",
                f"{prog.total_area / a:.2f}", "≤ 10", bc.mr33("5"))
            d_all = min(
                [footprint.distance(f.line) for f in site.frontages]
                + ([footprint.distance(site.boundary_lines)]
                   if not site.boundary_lines.is_empty else [])
            )
            add("building_class.fire_road", "6 m fire road around the building",
                "pass" if d_all + DIST_TOL >= 6.0 else "fail", f"{d_all:.2f} m clear all round",
                "≥ 6.00 m", bc.mr33("3"), "provisional",
                "Laid out within the 6 m setback, as is usual practice.")
        else:
            add("building_class.not_high_rise", "Stays below high-rise thresholds",
                "pass", f"{prog.height:.2f} m, {prog.total_area:,.0f} m²",
                "< 23.00 m and < 10,000 m²", bc.mr33("1"), "verified",
                "Height is to the roof-deck floor; parapets and rooftop plant are excluded.")

    # 9. plan height cap
    if rules and rules.plan_height_cap_m:
        add("height.plan_cap", "Height cap in the plan",
            "pass" if prog.height <= rules.plan_height_cap_m + DIST_TOL else "fail",
            f"{prog.height:.2f} m", f"≤ {rules.plan_height_cap_m:g} m", _plan(str(rules.clause)),
            "provisional")

    # 10. two roads
    if gov and len(public) > 1 and plates:
        add("height.two_roads", "Two roads: which sets the height limit",
            "info" if hr.both else "pass",
            "both roads apply" if hr.both else "the wider road alone",
            f"wider road alone only within {bc.CORNER_MAX_LENGTH_M:g} m (cl. 45–46)",
            bc.mr55("45–46"), "provisional",
            f"Measured on this building: {hr.reason}. The 2 : 1 check above uses "
            f"{hr.describe()}.")

    # 11. parking, EIA
    if condo:
        parking_plates = [p for p in plates if p.use == "parking"]
        if parking_plates and not site.boundary_lines.is_empty:
            d = min(p.geom.distance(site.boundary_lines) for p in parking_plates)
            add("setback.parking_floor", "Parking floors: open space to neighbouring land",
                "pass" if d + DIST_TOL >= bc.PARKING_FLOOR_BOUNDARY_M else "fail",
                f"{d:.2f} m", f"≥ {bc.PARKING_FLOOR_BOUNDARY_M:.2f} m", bc.bmao("95 (1), 96"),
                "provisional",
                "For a parking floor ventilated through openings. A blank fire wall closer "
                "to the boundary is the alternative and is not modelled.")
        spaces = max(prog.parking_required, prog.parking_provided)
        widest = max((f.width for f in public), default=0.0)
        needs_road = spaces >= bc.PARKING_ACCESS_SPACES
        add("access.parking_road", "Access road for the car park",
            "pass" if not needs_road or widest + 1e-9 >= bc.PARKING_ACCESS_ROAD_M else "fail",
            f"{spaces} spaces on a {widest:g} m road" if needs_road
            else f"{spaces} spaces (rule starts at {bc.PARKING_ACCESS_SPACES})",
            f"road ≥ {bc.PARKING_ACCESS_ROAD_M:g} m for {bc.PARKING_ACCESS_SPACES} or more "
            "spaces", bc.bmao("90"), "provisional",
            "The road must also continue to a wider one, which is assumed.")
        short = prog.parking_required - prog.parking_provided
        add("parking.requirement", "Car parking",
            "pass" if short <= 0 else "warning",
            f"{prog.parking_provided} spaces ({prog.parking_structured} on "
            f"{prog.parking_area:,.0f} m² of parking floors, {prog.parking_at_grade} at grade)",
            f"≥ {prog.parking_required} spaces", bc.bmao("83–85"), "provisional",
            prog.parking_calc + f". Parking floors sized at {bc.PARKING_GROSS_M2_PER_SPACE:g} m² "
            "gross per space; surface parking on up to half of the open ground not needed "
            f"for planting, at {bc.SURFACE_PARKING_M2_PER_SPACE:g} m² per space."
            + (f" {short} more to place in a basement or an added parking floor."
               if short > 0 else ""))
        eia = prog.units >= bc.EIA_UNITS or prog.total_area >= bc.EIA_USABLE_M2
        add("environment.eia", "Environmental impact assessment",
            "warning" if eia else "pass",
            f"about {prog.units} units, {prog.total_area:,.0f} m²",
            f"report needed at ≥ {bc.EIA_UNITS} units or ≥ {bc.EIA_USABLE_M2:,.0f} m²",
            Source(instrument="MNRE notification on EIA projects B.E. 2566",
                   clause="Annex 4 item 31", url=bc.EIA_URL), "provisional",
            "An EIA report is required before the building permit." if eia else None)

    add("general.storey_height", "Storey height",
        "pass" if o.floor_to_floor_m >= bc.MIN_FLOOR_TO_FLOOR_M else "fail",
        f"{o.floor_to_floor_m:g} m floor to floor", f"≥ {bc.MIN_FLOOR_TO_FLOOR_M:g} m",
        bc.mr55("22"))
    ord_src = Source(instrument="BMA area ordinances (GIS layer)", clause=None,
                     url="https://asa.or.th/bb-zonings/")
    if ctx.overlays is None:
        add("overlay.ordinances", "Area ordinances", "not_checked", "map not available",
            "plot outside every ordinance area", ord_src, "missing")
    else:
        hit = [x for x in ctx.overlays if x.affects_residential]
        add("overlay.ordinances", "Area ordinances",
            "warning" if hit else "pass",
            "; ".join(x.name_th for x in hit) if hit else "none affecting housing",
            "plot outside every ordinance area that affects housing", ord_src, "provisional",
            "Inside an ordinance area whose restrictions the tool does not evaluate." if hit
            else "Checked against the 147 mapped ordinance areas (2021 map).")
    add("overlay.other", "Airport surfaces, waterways, road-widening lines", "not_checked",
        "not evaluated", "check separately",
        Source(instrument="Air Navigation Act; plan open-space and transport plans",
               clause=None, url=None), "missing")

    metrics = ConceptMetrics(
        gfa_m2=round(prog.total_area, 1),
        far=round(far_used, 3),
        footprint_m2=round(fp_area, 1),
        coverage_pct=round(fp_area / a * 100, 1),
        open_space_m2=round(open_space, 1),
        open_space_required_m2=round(open_req, 1),
        permeable_required_m2=round(open_req * PERMEABLE_SHARE_OF_OPEN_SPACE, 1),
        height_m=round(prog.height, 2),
        storeys=prog.storeys,
        residential_gfa_m2=round(prog.residential_area, 1),
        parking_gfa_m2=round(prog.parking_area, 1),
        est_units=prog.units,
        parking_required=prog.parking_required,
        efficiency_vs_max_gfa_pct=round(prog.counted_area / ctx.max_gfa * 100, 1)
        if ctx.max_gfa > 0 else 0.0,
    )
    passes = bool(plates) and all(c.status != "fail" for c in checks)
    return metrics, checks, passes
