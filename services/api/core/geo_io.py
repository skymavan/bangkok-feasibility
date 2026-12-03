"""Conversions between Shapely geometry (metric CRS) and API payloads."""

from __future__ import annotations

from typing import Any

import shapely
from shapely.geometry import LineString, MultiPolygon, Polygon, mapping
from shapely.geometry.base import BaseGeometry
from shapely.geometry.polygon import orient

from .crs import LocalFrame, to_geographic

MIN_PART_AREA_M2 = 0.05


def polygons_of(geom: BaseGeometry | None) -> list[Polygon]:
    """Flatten any geometry to its polygon parts, dropping slivers."""
    if geom is None or geom.is_empty:
        return []
    if isinstance(geom, Polygon):
        return [geom] if geom.area >= MIN_PART_AREA_M2 else []
    if hasattr(geom, "geoms"):
        return [p for g in geom.geoms for p in polygons_of(g)]
    return []


def as_multipolygon(geom: BaseGeometry | None) -> MultiPolygon:
    return MultiPolygon(polygons_of(geom))


def clean(geom: BaseGeometry) -> BaseGeometry:
    """Repair an invalid polygonal geometry and keep only polygon parts."""
    if not geom.is_valid:
        geom = shapely.make_valid(geom)
    parts = polygons_of(geom)
    if not parts:
        return Polygon()
    return parts[0] if len(parts) == 1 else MultiPolygon(parts)


def ring_local(coords: Any, frame: LocalFrame) -> list[list[float]]:
    pts = [list(frame.xy(x, y)) for x, y, *_ in coords]
    if len(pts) > 1 and pts[0] == pts[-1]:
        pts.pop()
    return pts


def polygon_local(poly: Polygon, frame: LocalFrame) -> list[list[list[float]]]:
    poly = orient(poly, sign=1.0)  # exterior CCW, holes CW
    return [ring_local(poly.exterior.coords, frame)] + [
        ring_local(r.coords, frame) for r in poly.interiors
    ]


def multipolygon_local(geom: BaseGeometry | None, frame: LocalFrame) -> list:
    return [polygon_local(p, frame) for p in polygons_of(geom)]


def line_local(line: LineString, frame: LocalFrame) -> list[list[float]]:
    return [list(frame.xy(x, y)) for x, y, *_ in line.coords]


def geojson_geo(geom: BaseGeometry | None, precision: int = 7) -> dict[str, Any] | None:
    """Metric geometry -> WGS84 GeoJSON geometry dict (None when empty)."""
    if geom is None or geom.is_empty:
        return None
    g = shapely.set_precision(to_geographic(geom), 10**-precision, mode="pointwise")
    return mapping(g)  # type: ignore[return-value]
