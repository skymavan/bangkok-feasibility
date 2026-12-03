"""Site model: the plot, which of its edges face a public road, and the road
lines derived from them. All coordinates are metric (EPSG:32647).

Road model. The tool does not trust digitised road centrelines for legal
distances. Instead the user marks the plot edges that face the road and gives
the road's right-of-way width W. The marked edges are taken as the road's near
boundary; the centreline and the far-side boundary are those edges offset
outwards by W/2 and W. This is the geometry the regulations are written in
(distance to the centreline, to the road boundary, to the opposite side).
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field

import shapely
from shapely.geometry import LineString, MultiLineString, Polygon
from shapely.geometry.base import BaseGeometry
from shapely.geometry.polygon import orient
from shapely.ops import linemerge, unary_union

MIN_PLOT_AREA_M2 = 16.0
MAX_PLOT_AREA_M2 = 400_000.0
MIN_EDGE_M = 0.05
ROAD_EXTENSION_M = 400.0  # how far the road is assumed to run on past the frontage


class SiteError(ValueError):
    """The input cannot be analysed; the message is shown to the user."""


@dataclass(frozen=True)
class Edge:
    index: int
    a: tuple[float, float]
    b: tuple[float, float]
    length: float
    frontage_index: int | None

    @property
    def is_road(self) -> bool:
        return self.frontage_index is not None

    @property
    def line(self) -> LineString:
        return LineString([self.a, self.b])


@dataclass(frozen=True)
class RoadFrontage:
    index: int
    edge_indices: tuple[int, ...]
    width: float
    name: str | None
    width_source: str
    is_public: bool
    line: BaseGeometry  # plot edges on this road (near road boundary)
    length: float  # total frontage length
    longest_run: float  # longest continuous run of frontage
    centre_line: BaseGeometry  # near boundary offset W/2, extended
    far_line: BaseGeometry  # opposite road boundary, extended
    road_surface: BaseGeometry  # strip between near and far boundary in front of the plot


@dataclass(frozen=True)
class Site:
    plot: Polygon
    ring: tuple[tuple[float, float], ...]  # vertices in the client's order, unclosed
    edges: tuple[Edge, ...]
    frontages: tuple[RoadFrontage, ...]
    boundary_lines: BaseGeometry  # all non-road edges
    area: float
    perimeter: float
    warnings: tuple[str, ...] = field(default=())

    @property
    def governing_frontage(self) -> RoadFrontage | None:
        """The road that sets the height limit: the widest public road the plot
        faces (MR 55 cl. 45-46: with two roads the wider one governs)."""
        public = self.public_frontages
        if not public:
            return None
        return max(public, key=lambda f: (f.width, f.length))

    @property
    def public_frontages(self) -> tuple[RoadFrontage, ...]:
        return tuple(f for f in self.frontages if f.is_public)

    def two_road_relation(self) -> str | None:
        """'corner' when the two public roads' edges meet at a plot corner,
        'through' when they do not (the roads flank the plot)."""
        public = self.public_frontages
        if len(public) < 2:
            return None
        n = len(self.edges)
        a, b = set(public[0].edge_indices), set(public[1].edge_indices)
        touching = any((i + 1) % n in b or (i - 1) % n in b for i in a)
        return "corner" if touching else "through"

    def road_separation_m(self) -> float:
        """Largest distance from one public road's frontage to the other road's
        boundary; the cautious figure for 'distance between the two roads'."""
        public = self.public_frontages
        if len(public) < 2:
            return 0.0

        def reach(x: RoadFrontage, y: RoadFrontage) -> float:
            pts = shapely.points(shapely.get_coordinates(shapely.segmentize(x.line, 1.0)))
            # y's boundary is its (extended) centreline moved half a width towards the plot
            return float(shapely.distance(pts, y.centre_line).max()) - y.width / 2

        return max(reach(public[0], public[1]), reach(public[1], public[0]))


def _signed_area(ring: list[tuple[float, float]]) -> float:
    s = 0.0
    for i, (x0, y0) in enumerate(ring):
        x1, y1 = ring[(i + 1) % len(ring)]
        s += x0 * y1 - x1 * y0
    return s / 2.0


def _chains(indices: list[int], n: int) -> list[list[int]]:
    """Group edge indices into runs of consecutive edges (cyclic)."""
    s = sorted(set(indices))
    if not s:
        return []
    runs: list[list[int]] = [[s[0]]]
    for i in s[1:]:
        if i == runs[-1][-1] + 1:
            runs[-1].append(i)
        else:
            runs.append([i])
    if len(runs) > 1 and runs[0][0] == 0 and runs[-1][-1] == n - 1:
        runs[0] = runs.pop() + runs[0]
    return runs


def _extend(line: LineString, dist: float) -> LineString:
    """Lengthen a polyline at both ends along its end directions."""
    c = list(line.coords)
    if len(c) < 2:
        return line

    def step(p, q):
        dx, dy = q[0] - p[0], q[1] - p[1]
        n = math.hypot(dx, dy) or 1.0
        return (q[0] + dx / n * dist, q[1] + dy / n * dist)

    return LineString([step(c[1], c[0]), *c, step(c[-2], c[-1])])


def _offset_chain(pts: list[tuple[float, float]], dist: float, ccw: bool) -> LineString:
    """Offset a run of plot edges ``dist`` metres to the outside of the plot."""
    line = LineString(pts)
    # offset_curve: positive = left of the direction of travel. With a
    # counter-clockwise ring the plot interior is on the left, so outside is right.
    off = line.offset_curve(-dist if ccw else dist, quad_segs=8, join_style="mitre",
                            mitre_limit=4.0)
    if off.is_empty:
        return line
    if isinstance(off, MultiLineString):
        merged = linemerge(off)
        off = merged if isinstance(merged, LineString) else max(off.geoms, key=lambda g: g.length)
    # offset_curve may reverse direction for negative distances in some GEOS builds.
    c = list(off.coords)
    if math.dist(c[0], pts[0]) > math.dist(c[-1], pts[0]):
        off = LineString(c[::-1])
    return off


def build_site(
    ring: list[tuple[float, float]],
    frontages: list[dict],
) -> Site:
    """Validate the plot and derive road geometry.

    ``ring`` is the exterior ring in metric coordinates, in the client's vertex
    order (closing vertex optional). ``frontages`` items: edge_indices,
    road_width_m, road_name, width_source, is_public.
    """
    pts = [(float(x), float(y)) for x, y in ring]
    if len(pts) >= 2 and math.dist(pts[0], pts[-1]) < 1e-6:
        pts.pop()
    if len(pts) < 3:
        raise SiteError("The plot needs at least three corners.")
    if any(not (math.isfinite(x) and math.isfinite(y)) for x, y in pts):
        raise SiteError("The plot has invalid coordinates.")
    n = len(pts)
    if n > 400:
        raise SiteError("The plot has too many vertices (limit 400). Simplify the outline.")

    poly = Polygon(pts)
    if not poly.is_valid:
        raise SiteError(
            "The plot outline crosses itself. Move the corners so the edges do not intersect."
        )
    area = poly.area
    if area < MIN_PLOT_AREA_M2:
        raise SiteError(f"The plot is too small to analyse ({area:.1f} m²).")
    if area > MAX_PLOT_AREA_M2:
        raise SiteError(
            f"The plot is {area / 1600:.0f} rai; the tool handles plots up to "
            f"{MAX_PLOT_AREA_M2 / 1600:.0f} rai."
        )
    ccw = _signed_area(pts) > 0
    warnings: list[str] = []

    owner: dict[int, int] = {}
    for fi, f in enumerate(frontages):
        for ei in f["edge_indices"]:
            if not 0 <= ei < n:
                raise SiteError(
                    f"Road {fi + 1} refers to plot edge {ei}, but the plot has edges 0–{n - 1}."
                )
            if ei in owner and owner[ei] != fi:
                raise SiteError(f"Plot edge {ei} is assigned to two different roads.")
            owner[ei] = fi

    edges = tuple(
        Edge(
            index=i,
            a=pts[i],
            b=pts[(i + 1) % n],
            length=math.dist(pts[i], pts[(i + 1) % n]),
            frontage_index=owner.get(i),
        )
        for i in range(n)
    )

    fr: list[RoadFrontage] = []
    for fi, f in enumerate(frontages):
        w = float(f["road_width_m"])
        idx = sorted({ei for ei in f["edge_indices"] if edges[ei].length >= MIN_EDGE_M})
        if not idx:
            raise SiteError(f"Road {fi + 1} has no usable plot edge.")
        runs = _chains(idx, n)
        near, centre, far, strips = [], [], [], []
        longest = 0.0
        for run in runs:
            chain = [edges[run[0]].a] + [edges[i].b for i in run]
            run_line = LineString(chain)
            longest = max(longest, run_line.length)
            near.append(run_line)
            far_run = _offset_chain(chain, w, ccw)
            centre.append(_extend(_offset_chain(chain, w / 2, ccw), ROAD_EXTENSION_M))
            far.append(_extend(far_run, ROAD_EXTENSION_M))
            strip = Polygon(chain + list(far_run.coords)[::-1])
            strips.append(strip if strip.is_valid else strip.buffer(0))
        fr.append(
            RoadFrontage(
                index=fi,
                edge_indices=tuple(idx),
                width=w,
                name=f.get("road_name"),
                width_source=f.get("width_source", "user"),
                is_public=bool(f.get("is_public", True)),
                line=unary_union(near),
                length=sum(edges[i].length for i in idx),
                longest_run=longest,
                centre_line=unary_union(centre),
                far_line=unary_union(far),
                road_surface=unary_union(strips),
            )
        )
        if len(runs) > 1:
            warnings.append(
                f"Road {fi + 1} touches the plot along {len(runs)} separate stretches; "
                "each is treated as frontage on the same road."
            )

    boundary = [e.line for e in edges if not e.is_road and e.length >= MIN_EDGE_M]
    boundary_lines: BaseGeometry = unary_union(boundary) if boundary else MultiLineString()

    return Site(
        plot=orient(poly, sign=1.0),
        ring=tuple(pts),
        edges=edges,
        frontages=tuple(fr),
        boundary_lines=boundary_lines,
        area=area,
        perimeter=poly.length,
        warnings=tuple(warnings),
    )


def max_depth_from(site: Site, frontage: RoadFrontage) -> float:
    """Greatest distance from the frontage to any point of the plot."""
    return float(shapely.hausdorff_distance(site.plot, frontage.line))
