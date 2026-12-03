"""Ingestion CLI: download BMA datasets and write the repo's cached GeoJSON.

    uv run --group data python -m ingestion.fetch            # everything
    uv run --group data python -m ingestion.fetch zoning     # one dataset

Whole-city layers that are small (zoning, stations) are cached in full.
Buildings and roads are cached for the demonstration area only; outside it the
API queries the BMA server live.
"""

from __future__ import annotations

import gzip
import json
import sys
from datetime import UTC, datetime
from pathlib import Path

import geopandas as gpd

from .arcgis import query_geojson
from .normalize import normalize_zone_code
from .sources import BUILDINGS, DEMO_BBOX, ORDINANCES, ROADS, STATIONS, ZONING_2556

DATA_DIR = Path(__file__).resolve().parents[3] / "data"


def _write(gdf: gpd.GeoDataFrame, path: Path, meta: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    payload = json.loads(gdf.to_json(drop_id=True))
    payload["metadata"] = meta | {
        "fetched_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "feature_count": len(gdf),
        "crs": "EPSG:4326",
    }
    text = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    if path.suffix == ".gz":
        with gzip.open(path, "wt", encoding="utf-8") as fh:
            fh.write(text)
    else:
        path.write_text(text, encoding="utf-8")
    print(f"  wrote {path.relative_to(DATA_DIR.parent)}: {len(gdf)} features, "
          f"{path.stat().st_size / 1024:.0f} KB")


def _frame(layer, **kw) -> gpd.GeoDataFrame:
    fc = query_geojson(layer, **kw)
    if not fc["features"]:
        raise RuntimeError(f"{layer.path}: no features returned")
    return gpd.GeoDataFrame.from_features(fc["features"], crs="EPSG:4326")


def fetch_zoning() -> None:
    gdf = _frame(ZONING_2556, precision=5)
    gdf = gdf[gdf.geometry.notna() & ~gdf.geometry.is_empty].copy()
    gdf["zone"] = gdf["LUP_ZONE"].map(normalize_zone_code)
    gdf["subzone"] = gdf["LUP_SUBZON"].map(normalize_zone_code)
    gdf = gdf.rename(
        columns={"LUP_FAR": "far", "LUP_OSR": "osr_pct", "LUP_COLOUR": "colour_th",
                 "LUP_DEST": "category_th"}
    )[["zone", "subzone", "far", "osr_pct", "colour_th", "category_th", "geometry"]]
    _write(gdf, DATA_DIR / "zoning" / "bkk_plan_2556.geojson",
           {"source": ZONING_2556.query_url, "description": ZONING_2556.description,
            "plan_version": "2556"})


def fetch_stations() -> None:
    gdf = _frame(STATIONS)
    gdf = gdf.rename(columns={"NAME": "name_th", "COLOR_E": "line", "ROUTE": "route_th",
                              "STATUS": "status_th"})
    gdf["operational"] = gdf["status_th"].fillna("").str.contains("เปิดให้บริการแล้ว")
    gdf = gdf[["name_th", "line", "route_th", "status_th", "operational", "geometry"]]
    _write(gdf, DATA_DIR / "stations" / "bkk_stations.geojson",
           {"source": STATIONS.query_url, "description": STATIONS.description})


def fetch_roads() -> None:
    frames = []
    for layer in ROADS:
        try:
            f = _frame(layer, bbox=DEMO_BBOX)
        except RuntimeError as exc:  # a layer may legitimately be empty in the box
            print(f"  {layer.key}: {exc}")
            continue
        f["register"] = layer.description
        frames.append(f)
    gdf = gpd.GeoDataFrame(gpd.pd.concat(frames, ignore_index=True), crs="EPSG:4326")
    gdf = gdf.rename(columns={"ROAD_NAME": "name_th", "ROAD_WIDTH": "row_width_m",
                              "SURFACE_WIDTH": "surface_width_m", "ROAD_LANE": "lanes",
                              "DISTRICT_NAME": "district_th"})
    for col in ("row_width_m", "surface_width_m"):
        gdf[col] = gpd.pd.to_numeric(gdf[col], errors="coerce")
    gdf = gdf[["name_th", "row_width_m", "surface_width_m", "lanes", "district_th",
               "register", "geometry"]]
    _write(gdf, DATA_DIR / "roads" / "demo_roads.geojson",
           {"source": [layer.query_url for layer in ROADS], "bbox": DEMO_BBOX,
            "description": "BMA public road register, demonstration area only"})


def fetch_buildings() -> None:
    gdf = _frame(BUILDINGS, bbox=DEMO_BBOX)
    gdf = gdf.rename(columns={"BL_HEIGHT": "height_m", "BL_NAME_T": "name_th",
                              "BL_NAME_E": "name_en", "UPDATE_DATA": "survey_year_be"})
    gdf["height_m"] = gpd.pd.to_numeric(gdf["height_m"], errors="coerce").round(1)
    gdf = gdf[gdf.geometry.notna() & ~gdf.geometry.is_empty]
    gdf = gdf[["height_m", "name_th", "name_en", "survey_year_be", "geometry"]]
    _write(gdf, DATA_DIR / "buildings" / "demo_buildings.geojson.gz",
           {"source": BUILDINGS.query_url, "bbox": DEMO_BBOX,
            "description": "BMA building footprints with height, demonstration area only"})


def fetch_ordinances() -> None:
    # Whole city, generalised to about 2 m: these polygons are large and only
    # used to tell whether a plot lies inside an ordinance area.
    gdf = _frame(ORDINANCES, precision=5, max_offset_deg=0.00002)
    gdf = gdf[gdf.geometry.notna() & ~gdf.geometry.is_empty].copy()
    gdf = gdf.rename(columns={"BD_SHORTNAME": "name_th", "BD_TYPE": "type", "BD_CODE": "code",
                              "BD_SITE": "area_th", "BD_DETAIL": "gazette_th", "BD_URL1": "url"})
    for col in ("name_th", "type", "code", "area_th", "gazette_th", "url"):
        gdf[col] = gdf[col].astype("string").str.strip()
    gdf = gdf[["name_th", "type", "code", "area_th", "gazette_th", "url", "geometry"]]
    _write(gdf, DATA_DIR / "ordinances" / "bkk_ordinances.geojson.gz",
           {"source": ORDINANCES.query_url, "description": ORDINANCES.description})


TASKS = {
    "zoning": fetch_zoning,
    "ordinances": fetch_ordinances,
    "stations": fetch_stations,
    "roads": fetch_roads,
    "buildings": fetch_buildings,
}


def main(argv: list[str]) -> int:
    names = argv or list(TASKS)
    for name in names:
        if name not in TASKS:
            print(f"unknown dataset {name!r}; choose from {', '.join(TASKS)}")
            return 2
        print(f"{name}:")
        TASKS[name]()
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
