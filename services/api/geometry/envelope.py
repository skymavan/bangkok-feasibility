"""Buildable-envelope geometry.

An envelope is defined by
- a *footprint region*: the plot minus the road setback strip(s) and the
  boundary setback strip, optionally stepping in above a given height; and
- a *height surface*: h(p) = min(height cap, 2 x distance from p to the far
  side of the governing road).

Everything is computed with GEOS buffers and differences in metres. Distances
are true Euclidean distances to the boundary lines, so the result follows the
plot's real outline whatever its shape.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import shapely
from shapely.geometry import MultiPolygon, Polygon
from shapely.geometry.base import BaseGeometry

from core.geo_io import clean, polygons_of

from .site import Site

QUAD_SEGS = 64  # arc chords stay within 0.5 mm of a 6 m setback radius
HEIGHT_RATIO = 2.0  # MR 55 cl. 44: height <= 2 x distance to the far side of the road
DISPLAY_HEIGHT_CAP_M = 300.0


@dataclass(frozen=True)
class Tier:
    """Footprint rules that hold from height ``z_from`` upwards."""

    z_from: float
    road_setbacks: tuple[float, ...]  # per frontage, metres from the road boundary
    boundary_setback: float


def footprint_region(site: Site, road_setbacks: tuple[float, ...], boundary_setback: float
                     ) -> BaseGeometry:
    """Plot minus setback strips. May be empty or multi-part."""
    region: BaseGeometry = site.plot
    for f, s in zip(site.frontages, road_setbacks, strict=True):
        if s > 0:
            region = region.difference(f.line.buffer(s, quad_segs=QUAD_SEGS))
    if boundary_setback > 0 and not site.boundary_lines.is_empty:
        region = region.difference(
            site.boundary_lines.buffer(boundary_setback, quad_segs=QUAD_SEGS)
        )
    return clean(region)


def setback_zones(site: Site, road_setbacks: tuple[float, ...], boundary_setback: float
                  ) -> tuple[BaseGeometry, BaseGeometry]:
    """(road setback strip, boundary setback strip) inside the plot, for display."""
    road: BaseGeometry = Polygon()
    for f, s in zip(site.frontages, road_setbacks, strict=True):
        if s > 0:
            road = road.union(f.line.buffer(s, quad_segs=QUAD_SEGS).intersection(site.plot))
    bnd: BaseGeometry = Polygon()
    if boundary_setback > 0 and not site.boundary_lines.is_empty:
        bnd = site.boundary_lines.buffer(boundary_setback, quad_segs=QUAD_SEGS).intersection(
            site.plot
        ).difference(road)
    return clean(road), clean(bnd)


class HeightField:
    """h(p) = 2 x distance to the far side of the road that limits the height
    (uncapped). ``far_line`` may hold the far sides of two roads, in which case
    the nearer one limits each point."""

    def __init__(self, far_line: BaseGeometry | None) -> None:
        self.far_line = far_line if far_line is not None and not far_line.is_empty else None

    @property
    def defined(self) -> bool:
        return self.far_line is not None

    def allowed_at(self, region: BaseGeometry, z: float) -> BaseGeometry:
        """Part of ``region`` where a building may reach height ``z``."""
        if self.far_line is None or z <= 0:
            return region
        cut = self.far_line.buffer(z / HEIGHT_RATIO, quad_segs=QUAD_SEGS, cap_style="flat")
        return clean(region.difference(cut))

    def limit_at(self, xy: np.ndarray) -> np.ndarray:
        """Height limit at each (x, y) row; +inf when no road is defined."""
        if self.far_line is None:
            return np.full(len(xy), np.inf)
        pts = shapely.points(xy)
        return HEIGHT_RATIO * shapely.distance(pts, self.far_line)

    def max_over(self, region: BaseGeometry) -> float:
        """Highest limit anywhere in ``region`` (attained on its boundary)."""
        if region.is_empty:
            return 0.0
        if self.far_line is None:
            return float("inf")
        # Directed maximum: the farthest point of the region from the road's far
        # side lies on the region's boundary; sample it densely.
        best = 0.0
        for poly in polygons_of(region):
            c = np.asarray(shapely.segmentize(poly.exterior, 1.0).coords)[:, :2]
            best = max(best, float(self.limit_at(c).max()))
        return best

    def min_over(self, region: BaseGeometry) -> float:
        if region.is_empty:
            return 0.0
        if self.far_line is None:
            return float("inf")
        return HEIGHT_RATIO * float(region.distance(self.far_line))


@dataclass(frozen=True)
class EnvelopeGeometry:
    tiers: tuple[Tier, ...]
    regions: tuple[BaseGeometry, ...]  # footprint region per tier
    field: HeightField
    height_cap: float | None  # None = limited by the road rule only

    @property
    def ground(self) -> BaseGeometry:
        return self.regions[0]

    def region_for(self, z_top: float) -> BaseGeometry:
        """Footprint region that applies to a storey whose top is at ``z_top``."""
        region = self.regions[0]
        for tier, reg in zip(self.tiers, self.regions, strict=True):
            if z_top > tier.z_from + 1e-9:
                region = reg
        return region

    def plate(self, z_top: float) -> BaseGeometry:
        """Largest floor plate whose top is at ``z_top``: inside the setbacks that
        apply at that height and under the road height limit at its top edge."""
        if self.height_cap is not None and z_top > self.height_cap + 1e-9:
            return Polygon()
        return self.field.allowed_at(self.region_for(z_top), z_top)

    def peak_height(self) -> float:
        peak = 0.0
        for i, (tier, reg) in enumerate(zip(self.tiers, self.regions, strict=True)):
            if reg.is_empty:
                continue
            top = self.field.max_over(reg)
            if self.height_cap is not None:
                top = min(top, self.height_cap)
            nxt = self.tiers[i + 1].z_from if i + 1 < len(self.tiers) else None
            if nxt is not None:
                top = min(top, nxt)
            if top > tier.z_from:
                peak = max(peak, top)
        return min(peak, DISPLAY_HEIGHT_CAP_M) if peak != float("inf") else (
            self.height_cap if self.height_cap is not None else DISPLAY_HEIGHT_CAP_M
        )

    def volume(self, dz: float = 0.5) -> float:
        peak = self.peak_height()
        vol, z = 0.0, 0.0
        while z < peak - 1e-9:
            step = min(dz, peak - z)
            vol += self.plate(z + step / 2).area * step
            z += step
        return vol


def build_envelope(site: Site, tiers: tuple[Tier, ...], height_cap: float | None,
                   height_lines: BaseGeometry | None = None) -> EnvelopeGeometry:
    """``height_lines``: far-side boundaries of the road(s) that limit the height
    (see regulations/roads.py). Left out, the widest public road is used."""
    if height_lines is None:
        gov = site.governing_frontage
        height_lines = gov.far_line if gov else None
    regions = tuple(footprint_region(site, t.road_setbacks, t.boundary_setback) for t in tiers)
    return EnvelopeGeometry(
        tiers=tiers,
        regions=regions,
        field=HeightField(height_lines),
        height_cap=height_cap,
    )


# ------------------------------------------------------------------------ mesh


class MeshBuilder:
    def __init__(self) -> None:
        self.pos: list[float] = []
        self.idx: list[int] = []

    def _v(self, x: float, y: float, z: float) -> int:
        self.pos += (x, y, z)
        return len(self.pos) // 3 - 1

    def tri(self, a, b, c) -> None:
        self.idx += (self._v(*a), self._v(*b), self._v(*c))

    def quad(self, a, b, c, d) -> None:
        ia, ib, ic, id_ = self._v(*a), self._v(*b), self._v(*c), self._v(*d)
        self.idx += (ia, ib, ic, ia, ic, id_)


def _triangles(poly: Polygon) -> list[np.ndarray]:
    """Constrained Delaunay triangulation of a polygon -> list of 3x2 arrays."""
    tris = shapely.constrained_delaunay_triangles(poly)
    out = []
    for t in getattr(tris, "geoms", []):
        c = np.asarray(t.exterior.coords)[:3, :2]
        out.append(c)
    return out


def envelope_mesh(env: EnvelopeGeometry, ox: float, oy: float, band: float = 3.0
                  ) -> tuple[list[float], list[int]]:
    """Triangle mesh of the envelope volume (top surface and side walls) in the
    local frame. The sloped part is split into bands along height contours so
    that, for a straight road, every triangle lies exactly on the limit plane.
    """
    mb = MeshBuilder()
    peak = env.peak_height()
    if peak <= 0:
        return [], []
    band = max(band, peak / 40.0)

    def h_at(xy: np.ndarray, cap: float) -> np.ndarray:
        return np.minimum(env.field.limit_at(xy), cap)

    for i, (tier, region) in enumerate(zip(env.tiers, env.regions, strict=True)):
        z_base = tier.z_from
        z_cap = peak
        if i + 1 < len(env.tiers):
            z_cap = min(z_cap, env.tiers[i + 1].z_from)
        if z_cap <= z_base or region.is_empty:
            continue
        solid = env.field.allowed_at(region, z_base) if z_base > 0 else region
        if solid.is_empty:
            continue

        # Top surface: contour bands between z_base and z_cap, then the flat cap.
        levels = list(np.arange(z_base, z_cap, band)) + [z_cap]
        prev = solid
        for k in range(len(levels) - 1):
            upper = env.field.allowed_at(region, float(levels[k + 1]))
            strip = clean(prev.difference(upper)) if not upper.is_empty else prev
            for poly in polygons_of(strip):
                for t in _triangles(poly):
                    z = h_at(t, z_cap)
                    mb.tri(*[(t[j, 0] - ox, t[j, 1] - oy, float(z[j])) for j in range(3)])
            prev = upper
            if prev.is_empty:
                break
        for poly in polygons_of(prev):  # where the limit is at or above the cap
            for t in _triangles(poly):
                mb.tri(*[(t[j, 0] - ox, t[j, 1] - oy, float(z_cap)) for j in range(3)])

        # Side walls from z_base up to the surface.
        for poly in polygons_of(solid):
            for ring in (poly.exterior, *poly.interiors):
                dense = shapely.segmentize(ring, 1.5)
                c = np.asarray(dense.coords)[:, :2]
                z = h_at(c, z_cap)
                for j in range(len(c) - 1):
                    if z[j] <= z_base + 1e-6 and z[j + 1] <= z_base + 1e-6:
                        continue
                    a = (c[j, 0] - ox, c[j, 1] - oy)
                    b = (c[j + 1, 0] - ox, c[j + 1, 1] - oy)
                    mb.quad((*a, z_base), (*b, z_base), (*b, float(z[j + 1])), (*a, float(z[j])))
        if z_base > 0:  # underside of a stepped tier is hidden by the tier below
            continue
    return [round(v, 3) for v in mb.pos], mb.idx


def height_plane_mesh(site: Site, field: HeightField, ox: float, oy: float, cap: float,
                      road_surfaces: BaseGeometry | None = None
                      ) -> tuple[list[float], list[int]] | None:
    """The road height-limit surface over the plot and the road(s) that set it."""
    if not field.defined:
        return None
    if road_surfaces is None:
        gov = site.governing_frontage
        if gov is None:
            return None
        road_surfaces = gov.road_surface
    area = clean(site.plot.union(road_surfaces))
    mb = MeshBuilder()
    levels = list(np.arange(0.0, cap, max(3.0, cap / 30.0))) + [cap]
    prev = area
    for k in range(len(levels) - 1):
        upper = field.allowed_at(area, float(levels[k + 1]))
        strip = clean(prev.difference(upper)) if not upper.is_empty else prev
        for poly in polygons_of(strip):
            for t in _triangles(poly):
                z = np.minimum(field.limit_at(t), cap)
                mb.tri(*[(t[j, 0] - ox, t[j, 1] - oy, float(z[j])) for j in range(3)])
        prev = upper
        if prev.is_empty:
            break
    for poly in polygons_of(prev):
        for t in _triangles(poly):
            mb.tri(*[(t[j, 0] - ox, t[j, 1] - oy, float(cap)) for j in range(3)])
    return [round(v, 3) for v in mb.pos], mb.idx


def largest_part(geom: BaseGeometry) -> Polygon:
    parts = polygons_of(geom)
    return max(parts, key=lambda p: p.area) if parts else Polygon()


def as_multi(geom: BaseGeometry) -> MultiPolygon:
    return MultiPolygon(polygons_of(geom))
