from __future__ import annotations

import math

import pytest

from core.crs import lonlat_to_metric, metric_to_lonlat
from core.schemas import AnalysisOptions, AnalyzeRequest, Frontage, PolygonGeometry
from ingestion.store import DataStore, get_store

# A point inside zone block ย.4-28, ~290 m from MRT Yellow Line "Lat Phrao 71".
DEMO_LON, DEMO_LAT = 100.6062, 13.7890


@pytest.fixture(scope="session")
def store() -> DataStore:
    s = get_store()
    s.allow_live = False  # tests never touch the network
    return s


def metric_ring_to_geo(ring: list[tuple[float, float]]) -> list[list[float]]:
    return [list(metric_to_lonlat(x, y)) for x, y in ring]


def rect_ring(width: float, depth: float, *, lon: float = DEMO_LON, lat: float = DEMO_LAT,
              rotate_deg: float = 0.0) -> list[tuple[float, float]]:
    """Counter-clockwise rectangle in metric coordinates. Edge 0 is the 'front'
    (south) edge of length ``width``; the plot extends ``depth`` behind it."""
    cx, cy = lonlat_to_metric(lon, lat)
    pts = [(-width / 2, 0.0), (width / 2, 0.0), (width / 2, depth), (-width / 2, depth)]
    c, s = math.cos(math.radians(rotate_deg)), math.sin(math.radians(rotate_deg))
    return [(cx + x * c - y * s, cy + x * s + y * c) for x, y in pts]


def make_request(ring: list[tuple[float, float]], *, road_width: float | None = 6.0,
                 edges: tuple[int, ...] = (0,), building_type: str = "condominium",
                 second: tuple[tuple[int, ...], float] | None = None,
                 **options) -> AnalyzeRequest:
    frontages = []
    if road_width is not None:
        frontages.append(Frontage(edge_indices=list(edges), road_width_m=road_width))
    if second is not None:
        frontages.append(Frontage(edge_indices=list(second[0]), road_width_m=second[1]))
    opts = {"station_override": False, **options}
    return AnalyzeRequest(
        plot=PolygonGeometry(type="Polygon", coordinates=[metric_ring_to_geo(ring)]),
        frontages=frontages,
        building_type=building_type,  # type: ignore[arg-type]
        options=AnalysisOptions(**opts),
    )
