"""In-memory geographic data store.

Loads the cached GeoJSON once, projects it to the metric CRS, and answers
spatial questions. Inside the demonstration area buildings and roads come from
the cache; elsewhere they are fetched live from the BMA server and memoised.
Nothing here invents data: a failed live request yields an empty layer plus a
note, never a placeholder.
"""

from __future__ import annotations

import gzip
import json
import logging
import math
import threading
from collections import OrderedDict
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import numpy as np
import shapely
from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.geometry.base import BaseGeometry

from core.crs import _fwd, lonlat_to_metric

from .arcgis import query_geojson
from .normalize import normalize_zone_code
from .sources import BUILDINGS, DEMO_BBOX, ROADS

log = logging.getLogger(__name__)

DEFAULT_DATA_DIR = Path(__file__).resolve().parents[3] / "data"
DEFAULT_BUILDING_HEIGHT_M = 6.0


def _project(geoms: list[BaseGeometry]) -> list[BaseGeometry]:
    """Vectorised WGS84 -> metric projection."""
    if not geoms:
        return []

    def fn(coords: np.ndarray) -> np.ndarray:
        x, y = _fwd().transform(coords[:, 0], coords[:, 1])
        return np.column_stack([x, y])

    return list(shapely.transform(np.array(geoms, dtype=object), fn))


def _load(path: Path) -> dict[str, Any]:
    if path.suffix == ".gz":
        with gzip.open(path, "rt", encoding="utf-8") as fh:
            return json.load(fh)
    return json.loads(path.read_text(encoding="utf-8"))


def _polygons(geom: BaseGeometry) -> list[Polygon]:
    if geom.is_empty:
        return []
    if geom.geom_type == "Polygon":
        return [geom]  # type: ignore[list-item]
    if geom.geom_type in ("MultiPolygon", "GeometryCollection"):
        return [g for part in geom.geoms for g in _polygons(part)]
    return []


def _lines(geom: BaseGeometry) -> list[LineString]:
    if geom.is_empty:
        return []
    if geom.geom_type == "LineString":
        return [geom]  # type: ignore[list-item]
    if geom.geom_type in ("MultiLineString", "GeometryCollection"):
        return [g for part in geom.geoms for g in _lines(part)]
    return []


@dataclass(frozen=True)
class ZoneRecord:
    code: str
    subzone: str | None
    far: float
    osr_pct: float
    colour_th: str
    category_th: str
    geom: Polygon  # metric
    geom_geo: BaseGeometry  # WGS84


@dataclass(frozen=True)
class StationRecord:
    name_th: str
    line: str
    operational: bool
    lon: float
    lat: float
    point: Point  # metric


@dataclass(frozen=True)
class RoadRecord:
    id: int
    name_th: str | None
    row_width_m: float | None
    surface_width_m: float | None
    register: str | None
    line: LineString  # metric
    line_geo: LineString


@dataclass(frozen=True)
class BuildingRecord:
    id: int
    height_m: float
    height_source: str
    name: str | None
    geom: Polygon  # metric


@dataclass(frozen=True)
class OrdinanceRecord:
    name_th: str
    type: str
    code: str
    area_th: str | None
    gazette_th: str | None
    url: str | None
    geom: BaseGeometry  # metric


@dataclass
class _Layer:
    records: list[Any] = field(default_factory=list)
    tree: STRtree | None = None

    def build(self, geoms: list[BaseGeometry]) -> None:
        self.tree = STRtree(geoms) if geoms else None

    def query(self, geom: BaseGeometry) -> list[Any]:
        if self.tree is None:
            return []
        return [self.records[i] for i in self.tree.query(geom)]


def _num(v: Any) -> float | None:
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    return f if math.isfinite(f) and f > 0 else None


def _building_records(fc: dict[str, Any], start_id: int = 0) -> list[BuildingRecord]:
    feats = [f for f in fc.get("features", []) if f.get("geometry")]
    geoms = _project([shape(f["geometry"]) for f in feats])
    out: list[BuildingRecord] = []
    i = start_id
    for f, g in zip(feats, geoms, strict=True):
        p = f["properties"]
        h = _num(p.get("height_m", p.get("BL_HEIGHT")))
        name = p.get("name_en") or p.get("BL_NAME_E") or p.get("name_th") or p.get("BL_NAME_T")
        for poly in _polygons(g):
            if poly.area < 4.0:
                continue
            if not poly.is_valid:
                poly = shapely.make_valid(poly)
                polys = _polygons(poly)
                if not polys:
                    continue
                poly = max(polys, key=lambda q: q.area)
            out.append(
                BuildingRecord(
                    id=i,
                    height_m=h if h is not None else DEFAULT_BUILDING_HEIGHT_M,
                    height_source="bma_survey" if h is not None else "default",
                    name=(name or None),
                    geom=poly,
                )
            )
            i += 1
    return out


def _road_records(fc: dict[str, Any], start_id: int = 0) -> list[RoadRecord]:
    feats = [f for f in fc.get("features", []) if f.get("geometry")]
    geo = [shape(f["geometry"]) for f in feats]
    metric = _project(geo)
    out: list[RoadRecord] = []
    i = start_id
    for f, g, gg in zip(feats, metric, geo, strict=True):
        p = f["properties"]
        for line, line_geo in zip(_lines(g), _lines(gg), strict=False):
            out.append(
                RoadRecord(
                    id=i,
                    name_th=p.get("name_th") or p.get("ROAD_NAME"),
                    row_width_m=_num(p.get("row_width_m", p.get("ROAD_WIDTH"))),
                    surface_width_m=_num(p.get("surface_width_m", p.get("SURFACE_WIDTH"))),
                    register=p.get("register"),
                    line=line,
                    line_geo=line_geo,
                )
            )
            i += 1
    return out


class DataStore:
    def __init__(self, data_dir: Path = DEFAULT_DATA_DIR, *, allow_live: bool = True) -> None:
        self.data_dir = data_dir
        self.allow_live = allow_live
        self.datasets: dict[str, dict[str, Any]] = {}
        self.zones = _Layer()
        self.ordinances = _Layer()
        self.buildings = _Layer()
        self.roads = _Layer()
        self.stations: list[StationRecord] = []
        self._live: OrderedDict[tuple[str, int, int], list[Any]] = OrderedDict()
        self._lock = threading.Lock()
        x0, y0 = lonlat_to_metric(DEMO_BBOX[0], DEMO_BBOX[1])
        x1, y1 = lonlat_to_metric(DEMO_BBOX[2], DEMO_BBOX[3])
        # Shrink slightly: the projected lon/lat box is not exactly axis-aligned.
        self.demo_area: Polygon = box(x0 + 15, y0 + 15, x1 - 15, y1 - 15)
        self._load_all()

    # ----------------------------------------------------------------- loading

    def _load_all(self) -> None:
        z = _load(self.data_dir / "zoning" / "bkk_plan_2556.geojson")
        self.datasets["zoning"] = z.get("metadata", {})
        feats = [f for f in z["features"] if f.get("geometry")]
        geo = [shape(f["geometry"]) for f in feats]
        metric = _project(geo)
        recs: list[ZoneRecord] = []
        for f, g, gg in zip(feats, metric, geo, strict=True):
            p = f["properties"]
            code = normalize_zone_code(p.get("zone"))
            if not code:
                continue
            if not g.is_valid:
                g = shapely.make_valid(g)
            for poly in _polygons(g):
                recs.append(
                    ZoneRecord(
                        code=code,
                        subzone=normalize_zone_code(p.get("subzone")),
                        far=float(p.get("far") or 0.0),
                        osr_pct=float(p.get("osr_pct") or 0.0),
                        colour_th=p.get("colour_th") or "",
                        category_th=p.get("category_th") or "",
                        geom=poly,
                        geom_geo=gg,
                    )
                )
        self.zones.records = recs
        self.zones.build([r.geom for r in recs])

        o_path = self.data_dir / "ordinances" / "bkk_ordinances.geojson.gz"
        if o_path.exists():
            o = _load(o_path)
            self.datasets["ordinances"] = o.get("metadata", {})
            feats = [f for f in o["features"] if f.get("geometry")]
            metric = _project([shape(f["geometry"]) for f in feats])
            orecs: list[OrdinanceRecord] = []
            for f, g in zip(feats, metric, strict=True):
                p = f["properties"]
                if not g.is_valid:
                    g = shapely.make_valid(g)
                orecs.append(
                    OrdinanceRecord(
                        name_th=(p.get("name_th") or "").strip(),
                        type=str(p.get("type") or "").strip(),
                        code=str(p.get("code") or "").strip(),
                        area_th=p.get("area_th") or None,
                        gazette_th=p.get("gazette_th") or None,
                        url=(p.get("url") or "").strip() or None,
                        geom=g,
                    )
                )
            self.ordinances.records = orecs
            self.ordinances.build([r.geom for r in orecs])

        s = _load(self.data_dir / "stations" / "bkk_stations.geojson")
        self.datasets["stations"] = s.get("metadata", {})
        for f in s["features"]:
            lon, lat = f["geometry"]["coordinates"][:2]
            p = f["properties"]
            self.stations.append(
                StationRecord(
                    name_th=p.get("name_th") or "",
                    line=p.get("line") or "",
                    operational=bool(p.get("operational")),
                    lon=lon,
                    lat=lat,
                    point=Point(lonlat_to_metric(lon, lat)),
                )
            )

        r = _load(self.data_dir / "roads" / "demo_roads.geojson")
        self.datasets["roads"] = r.get("metadata", {})
        self.roads.records = _road_records(r)
        self.roads.build([x.line for x in self.roads.records])

        b = _load(self.data_dir / "buildings" / "demo_buildings.geojson.gz")
        self.datasets["buildings"] = b.get("metadata", {})
        self.buildings.records = _building_records(b)
        self.buildings.build([x.geom for x in self.buildings.records])
        log.info(
            "data store: %d zones, %d stations, %d roads, %d buildings",
            len(self.zones.records), len(self.stations), len(self.roads.records),
            len(self.buildings.records),
        )

    # ------------------------------------------------------------------ zoning

    def zones_touching(self, geom: BaseGeometry) -> list[tuple[ZoneRecord, float]]:
        """Zones intersecting ``geom`` with overlap area, largest first.

        Point-in-polygon is done locally on the cached layer: the BMA server's
        own exact-point query returned no feature for valid locations.
        """
        hits: list[tuple[ZoneRecord, float]] = []
        for rec in self.zones.query(geom):
            if not rec.geom.intersects(geom):
                continue
            a = rec.geom.intersection(geom).area if geom.area > 0 else 1.0
            if a > 0:
                hits.append((rec, a))
        hits.sort(key=lambda t: -t[1])
        return hits

    def zones_near(self, geom: BaseGeometry) -> list[ZoneRecord]:
        return [r for r in self.zones.query(geom) if r.geom.intersects(geom)]

    def ordinances_touching(self, geom: BaseGeometry) -> list[OrdinanceRecord] | None:
        """Area ordinances whose mapped area intersects ``geom``; None when the
        ordinance layer is not available."""
        if self.ordinances.tree is None:
            return None
        return [r for r in self.ordinances.query(geom) if r.geom.intersects(geom)]

    # ---------------------------------------------------------------- stations

    def nearest_station(
        self, geom: BaseGeometry, *, include_planned: bool = False
    ) -> tuple[StationRecord, float] | None:
        best: tuple[StationRecord, float] | None = None
        for st in self.stations:
            if not (st.operational or include_planned):
                continue
            d = geom.distance(st.point)
            if best is None or d < best[1]:
                best = (st, d)
        return best

    def stations_within(self, geom: BaseGeometry) -> list[StationRecord]:
        return [s for s in self.stations if geom.intersects(s.point)]

    # ------------------------------------------------------- buildings / roads

    def _covered(self, area: BaseGeometry) -> bool:
        return self.demo_area.contains(area)

    def _live_fetch(self, kind: str, area: Polygon) -> list[Any] | None:
        """Live BMA query for ``area`` (metric), memoised on a 250 m grid."""
        if not self.allow_live:
            return None
        cx, cy = area.centroid.x, area.centroid.y
        key = (kind, round(cx / 250), round(cy / 250))
        with self._lock:
            if key in self._live:
                self._live.move_to_end(key)
                return self._live[key]
        from core.crs import metric_to_lonlat

        minx, miny, maxx, maxy = area.buffer(150).bounds
        lon0, lat0 = metric_to_lonlat(minx, miny)
        lon1, lat1 = metric_to_lonlat(maxx, maxy)
        bbox = (lon0, lat0, lon1, lat1)
        try:
            if kind == "buildings":
                recs: list[Any] = _building_records(
                    query_geojson(BUILDINGS, bbox=bbox, timeout=12.0), start_id=1_000_000
                )
            else:
                recs = []
                for layer in ROADS:
                    recs += _road_records(
                        query_geojson(layer, bbox=bbox, timeout=8.0),
                        start_id=1_000_000 + len(recs),
                    )
        except Exception as exc:  # network, HTTP or ArcGIS error
            log.warning("live %s fetch failed: %s", kind, exc)
            return None
        with self._lock:
            self._live[key] = recs
            while len(self._live) > 24:
                self._live.popitem(last=False)
        return recs

    def buildings_in(self, area: Polygon) -> tuple[list[BuildingRecord], str]:
        if self._covered(area):
            return [b for b in self.buildings.query(area) if b.geom.intersects(area)], "cache"
        live = self._live_fetch("buildings", area)
        if live is None:
            cached = [b for b in self.buildings.query(area) if b.geom.intersects(area)]
            return cached, ("cache" if cached else "unavailable")
        return [b for b in live if b.geom.intersects(area)], "live"

    def roads_in(self, area: Polygon) -> tuple[list[RoadRecord], str]:
        if self._covered(area):
            return [r for r in self.roads.query(area) if r.line.intersects(area)], "cache"
        live = self._live_fetch("roads", area)
        if live is None:
            cached = [r for r in self.roads.query(area) if r.line.intersects(area)]
            return cached, ("cache" if cached else "unavailable")
        return [r for r in live if r.line.intersects(area)], "live"


_store: DataStore | None = None
_store_lock = threading.Lock()


def get_store() -> DataStore:
    global _store
    with _store_lock:
        if _store is None:
            _store = DataStore()
        return _store
