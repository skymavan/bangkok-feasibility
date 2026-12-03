"""Site context: the real surroundings of a location, for the map and 3D view."""

from __future__ import annotations

import math

from shapely.geometry import LineString, Point, Polygon

from core.crs import LocalFrame, lonlat_to_metric, to_metric
from core.geo_io import geojson_geo, line_local, polygon_local
from core.schemas import (
    ContextBuilding,
    ContextResponse,
    ContextRoad,
    ContextStation,
    ContextZone,
    LonLat,
    RoadCandidate,
    RoadSuggestResponse,
    ZoneInfo,
    ZoneLookupResponse,
)
from ingestion.store import DataStore, RoadRecord, ZoneRecord
from regulations.plan_2556 import PLAN_NAME, PLAN_VERSION, VERIFIED_ZONES, ZONES

_CATEGORY_COLOURS = {"อ": "#b07cc6", "ก": "#8fc98a", "ศ": "#d9b38c", "ส": "#6aa0d8"}


def zone_colour(code: str) -> str:
    if code in ZONES:
        return ZONES[code].colour
    return _CATEGORY_COLOURS.get(code[:1], "#cccccc")


def zone_info(rec: ZoneRecord, others: list[str] | None = None) -> ZoneInfo:
    rules = ZONES.get(rec.code)
    if rules is None:
        rule_set = "missing"
    elif rec.code in VERIFIED_ZONES:
        rule_set = "verified"
    else:
        rule_set = "provisional"
    return ZoneInfo(
        plan_version=PLAN_VERSION,
        plan_name=PLAN_NAME,
        code=rec.code,
        subzone=rec.subzone,
        name_en=rules.name_en if rules else rec.category_th,
        name_th=rec.category_th or (rules.name_th if rules else ""),
        colour=zone_colour(rec.code),
        far=rec.far,
        osr_pct=rec.osr_pct,
        source="bma_gis",
        rule_set=rule_set,
        other_zones_touched=others or [],
    )


def lookup_zone(store: DataStore, lon: float, lat: float) -> ZoneLookupResponse:
    pt = Point(lonlat_to_metric(lon, lat))
    hits = store.zones_touching(pt.buffer(0.5))
    if not hits:
        return ZoneLookupResponse(
            found=False, note="No zone polygon of the 2556 plan at this location."
        )
    return ZoneLookupResponse(found=True, zone=zone_info(hits[0][0]))


def build_context(
    store: DataStore, center: LonLat, radius_m: float, origin: LonLat | None
) -> ContextResponse:
    frame = LocalFrame.at(*(origin.lon, origin.lat) if origin else (center.lon, center.lat))
    cx, cy = lonlat_to_metric(center.lon, center.lat)
    area: Polygon = Point(cx, cy).buffer(radius_m, quad_segs=8)
    notes: list[str] = []

    b_recs, b_src = store.buildings_in(area)
    r_recs, r_src = store.roads_in(area.buffer(60))
    if b_src == "unavailable":
        notes.append("Building footprints could not be loaded for this location "
                     "(outside the cached area and the BMA server did not answer).")
    if r_src == "unavailable":
        notes.append("Road register could not be loaded for this location.")

    buildings = []
    for b in b_recs:
        g = b.geom.simplify(0.15, preserve_topology=True)
        if g.is_empty or g.geom_type != "Polygon":
            g = b.geom
        buildings.append(
            ContextBuilding(
                id=b.id,
                height_m=b.height_m,
                height_source=b.height_source,  # type: ignore[arg-type]
                name=b.name,
                polygon_local=polygon_local(g, frame),
            )
        )
    if any(b.height_source == "default" for b in b_recs):
        notes.append("Some footprints have no surveyed height (built after 2021); "
                     "they are drawn at a default 6 m.")

    roads = []
    clip = area.buffer(60)
    for r in r_recs:
        seg = r.line.intersection(clip)
        parts = [seg] if isinstance(seg, LineString) else list(getattr(seg, "geoms", []))
        for part in parts:
            if not isinstance(part, LineString) or part.length < 1:
                continue
            geo = geojson_geo(part)
            roads.append(
                ContextRoad(
                    id=r.id,
                    name_th=r.name_th,
                    row_width_m=r.row_width_m,
                    surface_width_m=r.surface_width_m,
                    register_name=r.register,
                    line_local=line_local(part, frame),
                    line_geo=geo["coordinates"] if geo else [],
                )
            )

    stations = [
        ContextStation(
            name_th=s.name_th,
            line=s.line,
            operational=s.operational,
            local=list(frame.xy(s.point.x, s.point.y)),
            geo=LonLat(lon=s.lon, lat=s.lat),
        )
        for s in store.stations_within(Point(cx, cy).buffer(max(radius_m, 1200.0)))
    ]

    zones = []
    zclip = area.buffer(radius_m)  # generous, so zone edges are visible on the map
    for z in store.zones_near(zclip):
        part = z.geom.intersection(zclip)
        geo = geojson_geo(part.simplify(1.0), precision=6)
        if geo is None or geo["type"] not in ("Polygon", "MultiPolygon"):
            continue
        zones.append(
            ContextZone(
                code=z.code, subzone=z.subzone, far=z.far, osr_pct=z.osr_pct,
                colour=zone_colour(z.code), geo=geo,
            )
        )

    srcs = {b_src, r_src} - {"unavailable"}
    source = "unavailable" if not srcs else (srcs.pop() if len(srcs) == 1 else "mixed")
    return ContextResponse(
        origin=LonLat(lon=frame.origin_lon, lat=frame.origin_lat),
        radius_m=radius_m,
        source=source,  # type: ignore[arg-type]
        notes=notes,
        buildings=buildings,
        roads=roads,
        stations=stations,
        zones=zones,
    )


def _direction(line: LineString, at: Point) -> tuple[float, float]:
    d = line.project(at)
    a = line.interpolate(max(d - 2.0, 0.0))
    b = line.interpolate(min(d + 2.0, line.length))
    dx, dy = b.x - a.x, b.y - a.y
    n = math.hypot(dx, dy) or 1.0
    return dx / n, dy / n


def suggest_roads(store: DataStore, plot_geo: dict) -> RoadSuggestResponse:
    """Registered public roads near the plot, with the plot edges that face each.

    An edge is suggested as frontage when its midpoint lies within half the
    road's width plus a drawing tolerance of the road line and it runs roughly
    parallel to it. This is a convenience default: the user confirms both the
    edges and the width.
    """
    from shapely.geometry import shape

    plot = to_metric(shape(plot_geo))
    if plot.is_empty or plot.geom_type != "Polygon":
        return RoadSuggestResponse(candidates=[], note="Plot is not a simple polygon.")
    ring = list(plot.exterior.coords)[:-1]
    roads, src = store.roads_in(plot.buffer(60))
    best: dict[tuple[str | None, float | None], tuple[RoadRecord, float, list[int]]] = {}
    for r in roads:
        if not r.name_th and r.row_width_m is None:
            continue  # unnamed register lines with no width tell the user nothing
        dist = plot.distance(r.line)
        half = (r.row_width_m or r.surface_width_m or 8.0) / 2
        edges: list[int] = []
        for i, a in enumerate(ring):
            b = ring[(i + 1) % len(ring)]
            mid = Point((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
            if mid.distance(r.line) > half + 7.0:
                continue
            ex, ey = b[0] - a[0], b[1] - a[1]
            n = math.hypot(ex, ey) or 1.0
            rx, ry = _direction(r.line, mid)
            if abs(ex / n * rx + ey / n * ry) >= 0.75:  # within ~41 degrees
                edges.append(i)
        key = (r.name_th, r.row_width_m)
        if key not in best or dist < best[key][1] or len(edges) > len(best[key][2]):
            best[key] = (r, dist, edges)
    cands = [
        RoadCandidate(
            road_id=r.id, name_th=r.name_th, row_width_m=r.row_width_m,
            surface_width_m=r.surface_width_m, distance_m=round(d, 1),
            suggested_edge_indices=edges,
        )
        for r, d, edges in best.values()
    ]
    cands.sort(key=lambda c: (not c.suggested_edge_indices, c.distance_m))
    note = (
        "Widths are from the BMA public road register (right-of-way). Private sois and "
        "some district sois are not in the register: confirm or type the width."
    )
    if src == "unavailable":
        note = "Road register unavailable here: select the road edge and type its width."
    return RoadSuggestResponse(candidates=cands[:6], note=note)
