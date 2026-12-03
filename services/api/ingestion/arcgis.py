"""Minimal ArcGIS REST query client (GeoJSON output, paginated)."""

from __future__ import annotations

from typing import Any

import httpx

from .sources import Layer

Bbox = tuple[float, float, float, float]

_PAGE = 1000


def query_geojson(
    layer: Layer,
    *,
    bbox: Bbox | None = None,
    where: str = "1=1",
    precision: int = 6,
    max_offset_deg: float | None = None,
    timeout: float = 30.0,
    client: httpx.Client | None = None,
    max_features: int = 60_000,
) -> dict[str, Any]:
    """Fetch every feature of ``layer`` matching ``bbox``/``where`` as WGS84 GeoJSON.

    Raises ``httpx.HTTPError`` on transport failure and ``RuntimeError`` when the
    server answers with an ArcGIS error payload, so callers never mistake a
    failed request for an empty area.
    """
    params: dict[str, Any] = {
        "where": where,
        "outFields": ",".join(layer.fields),
        "returnGeometry": "true",
        "outSR": 4326,
        "geometryPrecision": precision,
        "f": "geojson",
        "resultRecordCount": _PAGE,
    }
    if max_offset_deg is not None:
        params["maxAllowableOffset"] = max_offset_deg  # generalisation, in degrees
    if bbox is not None:
        params |= {
            "geometry": ",".join(str(v) for v in bbox),
            "geometryType": "esriGeometryEnvelope",
            "inSR": 4326,
            "spatialRel": "esriSpatialRelIntersects",
        }

    own = client is None
    client = client or httpx.Client(timeout=timeout)
    features: list[dict[str, Any]] = []
    try:
        offset = 0
        while True:
            resp = client.get(layer.query_url, params=params | {"resultOffset": offset})
            resp.raise_for_status()
            data = resp.json()
            if "error" in data:
                raise RuntimeError(f"ArcGIS error from {layer.path}: {data['error']}")
            page = data.get("features", [])
            features.extend(page)
            exceeded = data.get("exceededTransferLimit") or data.get("properties", {}).get(
                "exceededTransferLimit"
            )
            if not page or not (exceeded or len(page) == _PAGE):
                break
            offset += len(page)
            if len(features) >= max_features:
                raise RuntimeError(f"{layer.path}: more than {max_features} features in request")
    finally:
        if own:
            client.close()
    return {"type": "FeatureCollection", "features": features}
