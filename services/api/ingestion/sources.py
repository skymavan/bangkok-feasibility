"""BMA ArcGIS service catalogue.

Every external URL the project depends on lives here, so a renamed or secured
service is a one-line fix. Endpoints and field names were verified against the
live server on 2026-12-02 (see docs/research/03-data-sources.md).
"""

from __future__ import annotations

from dataclasses import dataclass

BMA_BASE = "https://cpudgiapp.bangkok.go.th/arcgis/rest/services"


@dataclass(frozen=True)
class Layer:
    key: str
    path: str
    fields: tuple[str, ...]
    description: str

    @property
    def query_url(self) -> str:
        return f"{BMA_BASE}/{self.path}/query"


ZONING_2556 = Layer(
    key="zoning_2556",
    path="GI_Platform/BMAGI_Planing/MapServer/1",
    fields=("LUP_ZONE", "LUP_SUBZON", "LUP_FAR", "LUP_OSR", "LUP_COLOUR", "LUP_DEST"),
    description="Bangkok Comprehensive Plan B.E. 2556 (2013) land-use zones, in force",
)

BUILDINGS = Layer(
    key="buildings",
    path="EXTERNAL/BKK_Building/MapServer/0",
    fields=("BL_HEIGHT", "BL_NAME_T", "BL_NAME_E", "UPDATE_DATA"),
    description="BMA building footprints with surveyed height (2021 vintage)",
)

ROADS = tuple(
    Layer(
        key=f"roads_{i}",
        path=f"ROAD/ROAD_BMA/MapServer/{i}",
        fields=("ROAD_NAME", "ROAD_WIDTH", "SURFACE_WIDTH", "ROAD_LANE", "DISTRICT_NAME"),
        description=desc,
    )
    for i, desc in enumerate(
        (
            "Public Works Department roads",
            "District-office roads and sois",
            "Roads of other agencies",
        )
    )
)

STATIONS = Layer(
    key="stations",
    path="EXTERNAL/Basemap_2564_Public/MapServer/1",
    fields=("NAME", "COLOR_E", "ROUTE", "STATUS"),
    description="Mass-transit station points (one point per station, no platform outline)",
)

ORDINANCES = Layer(
    key="ordinances",
    path="GI_Platform/BMAGI_Planing/MapServer/2",
    fields=("BD_SHORTNAME", "BD_TYPE", "BD_CODE", "BD_SITE", "BD_DETAIL", "BD_URL1"),
    description="BMA area ordinances restricting construction or use of certain buildings",
)

# Demonstration area cached in the repo: zone blocks ย.4-21 and ย.4-28/29 with
# MRT Yellow Line stations Chok Chai 4 and Lat Phrao 71, Lat Phrao district.
DEMO_BBOX = (100.584, 13.782, 100.616, 13.812)  # lon_min, lat_min, lon_max, lat_max
