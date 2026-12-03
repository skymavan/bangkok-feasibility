"""Coordinate reference systems.

All metre-based geometry is computed in EPSG:32647 (WGS 84 / UTM zone 47N),
which is also the BMA server's native projection. At Bangkok's longitude the
UTM point scale factor is about 0.99997, so areas are off by under 0.01 %.

3D scenes use a *local frame*: UTM coordinates minus a scene origin, so that
x = metres east and y = metres north of the origin (grid north; about 0.4°
from true north at Bangkok). Everything sent to the 3D view uses one frame.
"""

from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache

import numpy as np
import shapely
from pyproj import Transformer
from shapely.geometry.base import BaseGeometry

METRIC_CRS = "EPSG:32647"
GEOGRAPHIC_CRS = "EPSG:4326"


@lru_cache(maxsize=1)
def _fwd() -> Transformer:
    return Transformer.from_crs(GEOGRAPHIC_CRS, METRIC_CRS, always_xy=True)


@lru_cache(maxsize=1)
def _inv() -> Transformer:
    return Transformer.from_crs(METRIC_CRS, GEOGRAPHIC_CRS, always_xy=True)


def _apply(tr: Transformer, geom: BaseGeometry) -> BaseGeometry:
    def fn(coords: np.ndarray) -> np.ndarray:
        x, y = tr.transform(coords[:, 0], coords[:, 1])
        return np.column_stack([x, y])

    return shapely.transform(geom, fn)


def to_metric(geom: BaseGeometry) -> BaseGeometry:
    """WGS84 lon/lat geometry -> UTM 47N metres."""
    return _apply(_fwd(), geom)


def to_geographic(geom: BaseGeometry) -> BaseGeometry:
    """UTM 47N metres -> WGS84 lon/lat."""
    return _apply(_inv(), geom)


def lonlat_to_metric(lon: float, lat: float) -> tuple[float, float]:
    x, y = _fwd().transform(lon, lat)
    return float(x), float(y)


def metric_to_lonlat(x: float, y: float) -> tuple[float, float]:
    lon, lat = _inv().transform(x, y)
    return float(lon), float(lat)


@dataclass(frozen=True)
class LocalFrame:
    """Scene frame: metric coordinates relative to an origin."""

    origin_lon: float
    origin_lat: float
    ox: float
    oy: float

    @classmethod
    def at(cls, lon: float, lat: float) -> LocalFrame:
        ox, oy = lonlat_to_metric(lon, lat)
        return cls(lon, lat, ox, oy)

    def xy(self, x: float, y: float) -> tuple[float, float]:
        return (round(x - self.ox, 3), round(y - self.oy, 3))
