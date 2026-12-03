"""Footprint shaping used by the concept generator: shrink a region to a target
area, and fit road-aligned rectangles inside an arbitrary region."""

from __future__ import annotations

import math

import numpy as np
import shapely
from shapely import affinity
from shapely.geometry import Polygon, box
from shapely.geometry.base import BaseGeometry

from core.geo_io import clean, polygons_of


def largest(geom: BaseGeometry) -> Polygon:
    parts = polygons_of(geom)
    return max(parts, key=lambda p: p.area) if parts else Polygon()


def inset_to_area(region: BaseGeometry, max_area: float, tol: float = 0.25) -> Polygon:
    """Largest uniform inset of ``region`` whose area does not exceed ``max_area``.
    Returns the biggest part when the inset splits the region."""
    base = largest(region)
    if base.is_empty or max_area <= 0:
        return Polygon()
    if base.area <= max_area:
        return base
    lo, hi = 0.0, math.sqrt(base.area)
    best = Polygon()
    for _ in range(40):
        mid = (lo + hi) / 2
        cand = largest(base.buffer(-mid, join_style="mitre", mitre_limit=3.0))
        if cand.is_empty or cand.area <= max_area:
            hi = mid
            if not cand.is_empty:
                best = cand
        else:
            lo = mid
        if hi - lo < 0.005:
            break
    if best.is_empty or best.area > max_area + tol:
        best = largest(base.buffer(-hi, join_style="mitre", mitre_limit=3.0))
    return best


def frontage_angle(line: BaseGeometry) -> float:
    """Direction (degrees, 0 = east) of the longest segment of ``line``."""
    best, ang = 0.0, 0.0
    geoms = getattr(line, "geoms", [line])
    for g in geoms:
        c = list(g.coords)
        for a, b in zip(c, c[1:], strict=False):
            d = math.dist(a, b)
            if d > best:
                best, ang = d, math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))
    return ang


def extent_along(geom: BaseGeometry, angle_deg: float) -> float:
    """Length of ``geom`` measured along a direction (degrees, 0 = east)."""
    if geom is None or geom.is_empty:
        return 0.0
    xy = shapely.get_coordinates(geom)
    proj = xy[:, 0] * math.cos(math.radians(angle_deg)) + xy[:, 1] * math.sin(
        math.radians(angle_deg))
    return float(proj.max() - proj.min())


def longest_edge_angle(poly: Polygon) -> float:
    return frontage_angle(poly.exterior)


def _largest_rect_in_mask(mask: np.ndarray, max_rows: int | None, max_cols: int | None
                          ) -> tuple[int, int, int, int]:
    """Largest all-True rectangle in a boolean grid, optionally limited in size.
    Returns (row0, col0, rows, cols); rows/cols = 0 when none exists."""
    rows, cols = mask.shape
    heights = np.zeros(cols, dtype=int)
    best = (0, 0, 0, 0)
    best_area = 0
    for r in range(rows):
        heights = np.where(mask[r], heights + 1, 0)
        h = np.minimum(heights, max_rows) if max_rows else heights
        stack: list[int] = []
        for c in range(cols + 1):
            cur = h[c] if c < cols else 0
            while stack and h[stack[-1]] >= cur:
                top = stack.pop()
                left = stack[-1] + 1 if stack else 0
                width = c - left
                if max_cols:
                    width = min(width, max_cols)
                area = int(h[top]) * width
                if area > best_area:
                    best_area = area
                    best = (r - int(h[top]) + 1, left, int(h[top]), width)
            stack.append(c)
    return best


def largest_rectangle(region: BaseGeometry, angle_deg: float, *, max_depth: float | None = None,
                      max_length: float | None = None, cell: float | None = None) -> Polygon:
    """Largest rectangle inside ``region`` with its long side at ``angle_deg``.

    ``max_depth`` limits the dimension across the angle (building depth) and
    ``max_length`` the dimension along it. Solved on a raster of the rotated
    region, then shrunk slightly so the result is strictly inside.
    """
    base = largest(region)
    if base.is_empty:
        return Polygon()
    origin = base.centroid
    rot = affinity.rotate(base, -angle_deg, origin=origin)
    minx, miny, maxx, maxy = rot.bounds
    w, h = maxx - minx, maxy - miny
    if cell is None:
        cell = min(1.0, max(0.25, max(w, h) / 220.0))
    nx, ny = max(1, int(math.ceil(w / cell))), max(1, int(math.ceil(h / cell)))
    xs = minx + np.arange(nx) * cell
    ys = miny + np.arange(ny) * cell
    # A cell is usable when all four of its corners are inside the region.
    gx, gy = np.meshgrid(np.append(xs, xs[-1] + cell), np.append(ys, ys[-1] + cell))
    inside = shapely.contains_xy(rot, gx, gy)
    mask = inside[:-1, :-1] & inside[1:, :-1] & inside[:-1, 1:] & inside[1:, 1:]
    r0, c0, nr, nc = _largest_rect_in_mask(
        mask,
        int(max_depth // cell) if max_depth else None,
        int(max_length // cell) if max_length else None,
    )
    if nr == 0 or nc == 0:
        return Polygon()
    rect = box(xs[c0], ys[r0], xs[c0] + nc * cell, ys[r0] + nr * cell)
    rect = clean(rect.intersection(rot))  # guard against concave corners between samples
    rect = largest(rect)
    if rect.is_empty:
        return Polygon()
    out = affinity.rotate(rect, angle_deg, origin=origin)
    return largest(out.intersection(base))


def scale_to_area(poly: Polygon, max_area: float) -> Polygon:
    """Scale a polygon about its centroid so its area does not exceed ``max_area``."""
    if poly.is_empty or poly.area <= max_area:
        return poly
    k = math.sqrt(max_area / poly.area) * 0.999
    return affinity.scale(poly, xfact=k, yfact=k, origin=poly.centroid)


def compact_rectangle(region: BaseGeometry, angle_deg: float, target_area: float,
                      aspect: float = 1.5) -> Polygon:
    """A rectangle of about ``target_area`` and the given aspect ratio, placed at
    the widest part of ``region`` and aligned to ``angle_deg``."""
    base = largest(region)
    if base.is_empty or target_area <= 0:
        return Polygon()
    depth = math.sqrt(target_area / aspect)
    rect = largest_rectangle(base, angle_deg, max_depth=depth, max_length=depth * aspect)
    if rect.is_empty or rect.area < 0.5 * min(target_area, base.area):
        alt = largest_rectangle(base, angle_deg + 90.0, max_depth=depth,
                                max_length=depth * aspect)
        if alt.area > rect.area:
            rect = alt
    return rect
