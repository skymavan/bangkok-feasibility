"""Concept generator: turns an envelope into buildable massing options.

Each concept is a stack of floor plates. A plate is cut from the envelope at
that storey's height, so it sits inside the setbacks and under the road height
limit; storeys are added until a floor-area limit, the class height cap or the
envelope stops them; then the footprint is shrunk until the open-space rule is
met. Every concept is finally re-measured by the independent validator.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

from shapely.geometry import Polygon

from core.crs import LocalFrame
from core.geo_io import geojson_geo, multipolygon_local
from core.schemas import Concept, Floor
from geometry.envelope import EnvelopeGeometry, footprint_region
from geometry.shapes import (
    compact_rectangle,
    frontage_angle,
    inset_to_area,
    largest,
    largest_rectangle,
    longest_edge_angle,
)
from regulations import building_control as bc
from regulations.model import MIN_PLATE_M2, ClassSpec, Context, storey_tops

from .validate import Plate, program_of, validate

BAR_DEPTH_M = 20.0  # double-loaded corridor slab
TOWER_PLATE_M2 = 750.0
MIN_PLATE_SHARE = 0.35  # stop stacking when a storey shrinks below this share of the first


@dataclass(frozen=True)
class Strategy:
    id: str
    class_id: str
    name: str
    strategy: str
    description: str
    shape: str  # contour | bar | tower | compact


def _stack(env: EnvelopeGeometry, spec: ClassSpec, shape: Polygon, f2f: float,
           total_limit: float) -> list[tuple[float, float, Polygon]]:
    """Stack storeys of ``shape`` inside the envelope up to ``total_limit`` m2."""
    out: list[tuple[float, float, Polygon]] = []
    total = 0.0
    prev: Polygon | None = None
    first_area = 0.0
    peak = env.peak_height()
    for z1 in storey_tops(spec, f2f, peak):
        plate = largest(env.plate(z1).intersection(shape))
        if prev is not None:
            plate = largest(plate.intersection(prev))  # no overhangs
        if plate.is_empty or plate.area < MIN_PLATE_M2:
            break
        if not out:
            first_area = plate.area
        elif plate.area < MIN_PLATE_SHARE * first_area:
            break
        if total + plate.area > total_limit + 1e-6:
            remaining = total_limit - total
            if remaining >= max(MIN_PLATE_M2, MIN_PLATE_SHARE * first_area):
                trimmed = inset_to_area(plate, remaining)
                if not trimmed.is_empty and trimmed.area >= MIN_PLATE_M2:
                    out.append((round(z1 - f2f, 3), round(z1, 3), trimmed))
            break
        out.append((round(z1 - f2f, 3), round(z1, 3), plate))
        total += plate.area
        prev = plate
    return out


def _assign_uses(ctx: Context, stack: list[tuple[float, float, Polygon]]) -> list[Plate]:
    """Mark the lowest storeys as parking until the requirement is met."""
    plates = [Plate(i + 1, z0, z1, "residential", g) for i, (z0, z1, g) in enumerate(stack)]
    if ctx.building_type != "condominium" or len(plates) < 2:
        return plates
    n_parking = 0
    while n_parking < len(plates) - 1:
        prog = program_of(ctx, plates)
        if prog.parking_provided >= prog.parking_required:
            break
        n_parking += 1
        plates = [
            Plate(p.level, p.z0, p.z1, "parking" if p.level <= n_parking else "residential",
                  p.geom)
            for p in plates
        ]
    return plates


def _shape_for(kind: str, env: EnvelopeGeometry, angle: float, max_footprint: float) -> Polygon:
    ground = largest(env.ground)
    if ground.is_empty:
        return Polygon()
    if kind == "contour":
        return inset_to_area(ground, max_footprint)
    if kind == "bar":
        rect = largest_rectangle(ground, angle, max_depth=BAR_DEPTH_M)
        alt = largest_rectangle(ground, angle + 90.0, max_depth=BAR_DEPTH_M)
        rect = alt if alt.area > rect.area * 1.15 else rect
        return inset_to_area(rect, max_footprint)
    if kind == "tower":
        target = min(TOWER_PLATE_M2, max_footprint, ground.area)
        return compact_rectangle(ground, angle, target, aspect=1.4)
    if kind == "compact":
        target = min(max_footprint, ground.area) * 0.6
        return compact_rectangle(ground, angle, target, aspect=1.3)
    raise ValueError(kind)


def _attempt(ctx: Context, spec: ClassSpec, env: EnvelopeGeometry, shape: Polygon
             ) -> list[Plate] | None:
    """Stack ``shape`` and shrink it until FAR and open space are both met."""
    site, o = ctx.site, ctx.options
    far_limit = ctx.far_gfa
    limit = min(spec.gfa_limit, spec.total_limit)
    plates: list[Plate] = []
    for _ in range(12):
        if shape.is_empty or shape.area < MIN_PLATE_M2:
            return None
        stack = _stack(env, spec, shape, o.floor_to_floor_m, limit)
        if not stack:
            return None
        plates = _assign_uses(ctx, stack)
        # Parking floors need 3 m of open space to neighbouring land (BMA-O
        # cl. 95-96). Where the class allows less, move the whole building in so
        # that no storey overhangs the parking floor.
        if not site.boundary_lines.is_empty and any(
            p.use == "parking"
            and p.geom.distance(site.boundary_lines) < bc.PARKING_FLOOR_BOUNDARY_M - 1e-6
            for p in plates
        ):
            shape = largest(shape.intersection(footprint_region(
                site, spec.tiers[0].road_setbacks, bc.PARKING_FLOOR_BOUNDARY_M)))
            continue
        prog = program_of(ctx, plates)
        # Parking floors excluded from FAR: allow more floor area, up to the cap on
        # total floor area, until the counted area reaches the FAR limit.
        if not o.count_parking_in_far and prog.counted_area < far_limit - MIN_PLATE_M2:
            raised = min(spec.total_limit, limit + (far_limit - prog.counted_area))
            if raised > limit + 1.0:
                limit = raised
                continue
        if prog.counted_area > far_limit + 0.5:
            limit -= prog.counted_area - far_limit
            continue
        allowed = site.area - ctx.open_space_required(prog.total_area)
        if plates[0].geom.area <= allowed + 0.25:
            break
        shape = inset_to_area(shape, allowed * 0.998)
    else:
        return None
    if spec.high_rise and plates[-1].z1 < bc.HIGH_RISE_M:
        return None
    return plates


def _build(ctx: Context, strat: Strategy) -> list[Plate] | None:
    spec = ctx.classes.get(strat.class_id)
    env = ctx.envelopes.get(strat.class_id)
    if spec is None or env is None or not spec.available or env.ground.is_empty:
        return None
    site = ctx.site
    gov = site.governing_frontage
    angle = frontage_angle(gov.line) if gov else longest_edge_angle(site.plot)
    max_fp = site.area - ctx.open_space_required(0.0)

    if strat.shape != "contour":
        return _attempt(ctx, spec, env, _shape_for(strat.shape, env, angle, max_fp))

    # Maximum yield: the best footprint is not always the largest one. With a
    # floor-area limit L, n full storeys of L/n use the limit exactly, where the
    # largest footprint may strand a part-storey. Try both and keep the best.
    ground = largest(env.ground)
    limit = min(spec.gfa_limit, spec.total_limit)
    biggest = min(max_fp, ground.area)
    if biggest < MIN_PLATE_M2:
        return None
    n0 = max(1, math.ceil(limit / biggest)) if math.isfinite(limit) else 1
    targets = [biggest] + ([limit / n for n in range(n0, n0 + 4)] if math.isfinite(limit) else [])
    best: list[Plate] | None = None
    best_score = -1.0
    for t in targets:
        if t > biggest + 1e-6 or t < MIN_PLATE_M2:
            continue
        plates = _attempt(ctx, spec, env, inset_to_area(ground, t))
        if not plates:
            continue
        score = program_of(ctx, plates).counted_area
        if score > best_score * 1.005 or (
            best is not None and score > best_score * 0.995 and len(plates) < len(best)
        ):
            best, best_score = plates, max(score, best_score)
    return best


def _condo_strategies() -> list[Strategy]:
    return [
        Strategy("max-yield", "mid", "Full-footprint mid-rise", "Fill the envelope",
                 "Follows the plot outline inside the setbacks and steps back under the road "
                 "height limit, staying under 23 m to avoid high-rise rules.", "contour"),
        Strategy("tower", "high", "Tower with open ground", "Go tall on a small plate",
                 "A compact tower set 6 m in from every boundary, trading footprint for height "
                 "and leaving most of the plot open.", "tower"),
        Strategy("garden-bar", "mid", "Slim bar with garden", "Single slab, daylight both sides",
                 "A 20 m-deep slab parallel to the road: every unit gets a façade, and the rest "
                 "of the plot stays open as garden and surface parking.", "bar"),
        Strategy("walk-up", "low", "Low-rise walk-up", "Up to 9 m, 2 m setbacks",
                 "Stays at or under 9 m so the smaller 2 m boundary setback applies; no lift "
                 "core needed.", "contour"),
        Strategy("compact-mid", "mid", "Compact block", "Smaller footprint, more open space",
                 "A compact mid-rise block on the widest part of the plot.", "compact"),
    ]


def _house_strategies() -> list[Strategy]:
    return [
        Strategy("house-max", "low", "Two-storey house, full footprint", "Largest house",
                 "Uses the whole buildable area on two storeys within the open-space rule.",
                 "contour"),
        Strategy("house-garden", "low", "Compact house with garden", "Smaller footprint",
                 "A compact two-storey house on the widest part of the plot, leaving a large "
                 "garden.", "compact"),
        Strategy("house-bar", "low", "Long house", "Slim plan parallel to the road",
                 "A slim two-storey plan along the road frontage.", "bar"),
    ]


def _similar(a: list[Plate], b: list[Plate]) -> bool:
    ga, gb = sum(p.geom.area for p in a), sum(p.geom.area for p in b)
    fa, fb = a[0].geom.area, b[0].geom.area
    return (len(a) == len(b) and math.isclose(ga, gb, rel_tol=0.04)
            and math.isclose(fa, fb, rel_tol=0.04))


def generate_concepts(ctx: Context, frame: LocalFrame, limit: int = 3) -> list[Concept]:
    strategies = (_condo_strategies() if ctx.building_type == "condominium"
                  else _house_strategies())
    built: list[tuple[Strategy, list[Plate]]] = []
    for s in strategies:
        plates = _build(ctx, s)
        if not plates:
            continue
        if any(_similar(plates, other) for _, other in built):
            continue
        built.append((s, plates))
        if len(built) >= limit:
            break

    concepts: list[Concept] = []
    for s, plates in built:
        metrics, checklist, passes = validate(ctx, plates)
        concepts.append(
            Concept(
                id=s.id,
                name=s.name,
                strategy=s.strategy,
                description=s.description,
                envelope_id=s.class_id,  # type: ignore[arg-type]
                floors=[
                    Floor(level=p.level, z0=p.z0, z1=p.z1, use=p.use,  # type: ignore[arg-type]
                          polygons_local=multipolygon_local(p.geom, frame),
                          area_m2=round(p.geom.area, 2))
                    for p in plates
                ],
                footprint_geo=geojson_geo(plates[0].geom),
                metrics=metrics,
                checklist=checklist,
                passes=passes,
            )
        )
    return concepts
