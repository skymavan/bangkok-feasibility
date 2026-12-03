"""HTTP API. Thin: validation and transport only; logic lives in the engines."""

from __future__ import annotations

import logging
import os
from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware

from core.schemas import (
    AnalyzeRequest,
    AnalyzeResponse,
    ContextResponse,
    LonLat,
    MetaResponse,
    RoadSuggestRequest,
    RoadSuggestResponse,
    ZoneLookupResponse,
)
from ingestion.sources import DEMO_BBOX
from ingestion.store import get_store
from regulations.engine import analyze
from regulations.plan_2556 import PLAN_VERSION, VERIFIED_ZONES, ZONES

from .context import build_context, lookup_zone, suggest_roads

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(_: FastAPI):
    get_store()  # load and index datasets before serving
    yield


app = FastAPI(
    title="Bangkok Feasibility API",
    version="0.1.0",
    description="Deterministic geometry and regulatory engine for Bangkok plots.",
    lifespan=lifespan,
)
app.add_middleware(GZipMiddleware, minimum_size=1024)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in os.getenv("ALLOWED_ORIGINS", "*").split(",")],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/meta", response_model=MetaResponse)
def meta() -> MetaResponse:
    store = get_store()
    return MetaResponse(
        name="Bangkok Feasibility API",
        version=app.version,
        plan_version=PLAN_VERSION,
        demo_bbox=list(DEMO_BBOX),
        demo_center=LonLat(lon=100.6062, lat=13.7890),
        supported_zones=list(ZONES),
        verified_zones=list(VERIFIED_ZONES),
        building_types=["condominium", "detached_house"],
        datasets=store.datasets,
    )


@app.get("/api/context", response_model=ContextResponse)
def context(
    lon: Annotated[float, Query(ge=100.2, le=101.0)],
    lat: Annotated[float, Query(ge=13.4, le=14.1)],
    radius: Annotated[float, Query(ge=80, le=600)] = 350,
    origin_lon: float | None = None,
    origin_lat: float | None = None,
) -> ContextResponse:
    origin = (
        LonLat(lon=origin_lon, lat=origin_lat)
        if origin_lon is not None and origin_lat is not None
        else None
    )
    return build_context(get_store(), LonLat(lon=lon, lat=lat), radius, origin)


@app.get("/api/zone", response_model=ZoneLookupResponse)
def zone(
    lon: Annotated[float, Query(ge=100.2, le=101.0)],
    lat: Annotated[float, Query(ge=13.4, le=14.1)],
) -> ZoneLookupResponse:
    return lookup_zone(get_store(), lon, lat)


@app.post("/api/roads/suggest", response_model=RoadSuggestResponse)
def roads_suggest(req: RoadSuggestRequest) -> RoadSuggestResponse:
    return suggest_roads(get_store(), req.plot.model_dump())


@app.post("/api/analyze", response_model=AnalyzeResponse)
def analyze_plot(req: AnalyzeRequest) -> AnalyzeResponse:
    return analyze(req, get_store())
