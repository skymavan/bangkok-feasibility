"""API contract. These models are the single source of truth; the web app's
TypeScript types are generated from the OpenAPI document they produce.

Geometry conventions
- "geo" fields are GeoJSON in WGS84 (lon, lat), for the 2D map.
- "local" fields are in the scene frame: metres east (x) and north (y) of
  ``origin``, z up. A LocalPolygon is a list of rings (first exterior,
  counter-clockwise; the rest holes); a ring is a list of [x, y] and is NOT
  closed (no repeated last vertex).
"""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

LocalRing = list[list[float]]
LocalPolygon = list[LocalRing]
LocalMultiPolygon = list[LocalPolygon]
GeoJSONGeometry = dict[str, Any]

BuildingType = Literal["condominium", "detached_house"]
Verification = Literal["verified", "provisional", "missing"]
"""verified: read in the legal text or measured from official data.
provisional: an assumption or an interpretation that needs confirmation.
missing: information the tool does not have; the check is not performed."""

CheckStatus = Literal["pass", "fail", "warning", "info", "not_checked"]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class LonLat(Strict):
    lon: float = Field(ge=-180, le=180)
    lat: float = Field(ge=-90, le=90)


class PolygonGeometry(Strict):
    type: Literal["Polygon"]
    coordinates: list[list[list[float]]]


# --------------------------------------------------------------------- request


class Frontage(Strict):
    """A public road the plot faces.

    ``edge_indices`` are indices into the plot's exterior ring as sent by the
    client: edge i runs from vertex i to vertex i+1 (the closing vertex, if
    present, is ignored).
    """

    edge_indices: list[int] = Field(min_length=1)
    road_width_m: float = Field(gt=0, le=120, description="Right-of-way width (เขตทาง), metres")
    road_name: str | None = None
    width_source: Literal["bma_register", "user"] = "user"
    is_public: bool = True


class AnalysisOptions(Strict):
    floor_to_floor_m: float = Field(default=3.2, ge=2.6, le=6.0)
    avg_unit_area_m2: float = Field(default=35.0, ge=20.0, le=400.0)
    count_parking_in_far: bool = True
    conflict_policy: Literal["stricter", "bma_ordinance"] = "stricter"
    road_continuity_confirmed: bool = Field(
        default=False,
        description="User attests the access road keeps its width to a connecting public road",
    )
    include_planned_stations: bool = False
    station_override: bool | None = Field(
        default=None, description="Force the 500 m station test on/off instead of measuring"
    )
    zone_override: str | None = Field(
        default=None, description="Zone code such as 'ย.4' when the plot is outside the data"
    )


class AnalyzeRequest(Strict):
    plot: PolygonGeometry
    frontages: list[Frontage] = Field(default_factory=list, max_length=2)
    building_type: BuildingType = "condominium"
    origin: LonLat | None = Field(
        default=None, description="Scene origin for local coordinates; defaults to plot centroid"
    )
    options: AnalysisOptions = Field(default_factory=AnalysisOptions)


# -------------------------------------------------------------------- response


class Source(Strict):
    instrument: str
    clause: str | None = None
    url: str | None = None


class RuleResult(Strict):
    """One evaluated regulation: where it comes from, when it applies, the
    arithmetic, and the outcome."""

    id: str
    category: Literal["zoning", "use", "density", "open_space", "setback", "height",
                      "building_class", "access", "parking", "environment", "overlay"]
    title: str
    source: Source
    verification: Verification
    applies: bool
    conditions: str
    calculation: str
    value: float | None = None
    unit: str | None = None
    result: str


class Assumption(Strict):
    id: str
    text: str
    status: Verification


class FrontageInfo(Strict):
    index: int
    road_name: str | None
    road_width_m: float
    width_source: str
    length_m: float
    is_governing: bool
    line_local: list[list[float]]
    far_side_local: list[list[float]]
    centreline_local: list[list[float]]


class EdgeInfo(Strict):
    index: int
    length_m: float
    kind: Literal["road", "boundary"]
    frontage_index: int | None = None
    a_local: list[float]
    b_local: list[float]


class SiteInfo(Strict):
    origin: LonLat
    metric_crs: str
    area_m2: float
    area_rai: float
    perimeter_m: float
    plot_local: LocalPolygon
    edges: list[EdgeInfo]
    frontages: list[FrontageInfo]


class ZoneInfo(Strict):
    plan_version: str
    plan_name: str
    code: str
    subzone: str | None
    name_en: str
    name_th: str
    colour: str
    far: float
    osr_pct: float
    source: Literal["bma_gis", "override"]
    rule_set: Verification
    other_zones_touched: list[str] = Field(default_factory=list)


class StationInfo(Strict):
    name_th: str
    line: str
    operational: bool
    distance_m: float
    geo: LonLat


class StationTest(Strict):
    nearest: StationInfo | None
    within_500m: bool
    method: str
    verification: Verification


class Limits(Strict):
    far: float
    far_gfa_m2: float
    use_cap_gfa_m2: float | None
    use_cap_reason: str
    max_gfa_m2: float
    binding_constraint: str
    min_open_space_m2_at_max_gfa: float
    max_coverage_m2: float
    max_coverage_pct: float
    high_rise_allowed: bool
    high_rise_reason: str
    use_permitted: bool
    use_reason: str


class Mesh(Strict):
    """Indexed triangle mesh in the local frame. positions = [x, y, z, ...]."""

    positions: list[float]
    indices: list[int]


class Slice(Strict):
    level: int
    z0: float
    z1: float
    polygons_local: LocalMultiPolygon
    area_m2: float


class Envelope(Strict):
    """The space a building of one height class may fill."""

    id: Literal["low", "mid", "high"]
    label: str
    available: bool
    unavailable_reason: str | None = None
    height_class: str
    min_height_m: float
    max_height_m: float | None
    road_setback_m: list[float] = Field(description="Per frontage, from the road boundary")
    boundary_setback_m: float
    footprint_local: LocalMultiPolygon
    footprint_geo: GeoJSONGeometry | None
    footprint_area_m2: float
    peak_height_m: float
    volume_m3: float
    slices: list[Slice]
    gfa_capacity_m2: float = Field(description="Sum of floor plates that fit, before FAR")
    mesh: Mesh
    road_setback_zones_local: LocalMultiPolygon = Field(default_factory=list)
    boundary_setback_zones_local: LocalMultiPolygon = Field(default_factory=list)


class ConstraintLayers(Strict):
    """Geometry that explains the envelope, for display."""

    road_setback_zones_local: LocalMultiPolygon
    boundary_setback_zones_local: LocalMultiPolygon
    road_surface_local: LocalMultiPolygon
    height_plane: Mesh | None


class Floor(Strict):
    level: int
    z0: float
    z1: float
    use: Literal["residential", "parking", "lobby"]
    polygons_local: LocalMultiPolygon
    area_m2: float


class CheckItem(Strict):
    rule_id: str
    label: str
    status: CheckStatus
    actual: str
    limit: str
    source: Source
    verification: Verification
    note: str | None = None


class ConceptMetrics(Strict):
    gfa_m2: float
    far: float
    footprint_m2: float
    coverage_pct: float
    open_space_m2: float
    open_space_required_m2: float
    permeable_required_m2: float
    height_m: float
    storeys: int
    residential_gfa_m2: float
    parking_gfa_m2: float
    est_units: int
    parking_required: int
    efficiency_vs_max_gfa_pct: float


class Concept(Strict):
    id: str
    name: str
    strategy: str
    description: str
    envelope_id: Literal["low", "mid", "high"]
    floors: list[Floor]
    footprint_geo: GeoJSONGeometry | None
    metrics: ConceptMetrics
    checklist: list[CheckItem]
    passes: bool


class OverlayHit(Strict):
    """An area ordinance whose mapped area contains or crosses the plot."""

    name_th: str
    code: str
    area_th: str | None = None
    gazette_th: str | None = None
    url: str | None = None
    affects_residential: bool
    note: str


class AnalyzeResponse(Strict):
    ok: bool
    errors: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    site: SiteInfo | None = None
    zone: ZoneInfo | None = None
    station: StationTest | None = None
    limits: Limits | None = None
    rules: list[RuleResult] = Field(default_factory=list)
    envelopes: list[Envelope] = Field(default_factory=list)
    constraints: ConstraintLayers | None = None
    concepts: list[Concept] = Field(default_factory=list)
    overlays: list[OverlayHit] | None = Field(
        default=None, description="None when the ordinance layer is unavailable")
    assumptions: list[Assumption] = Field(default_factory=list)
    computed_in_ms: float = 0.0


# --------------------------------------------------------------------- context


class ContextBuilding(Strict):
    id: int
    height_m: float
    height_source: Literal["bma_survey", "default"]
    name: str | None = None
    polygon_local: LocalPolygon


class ContextRoad(Strict):
    id: int
    name_th: str | None
    row_width_m: float | None
    surface_width_m: float | None
    register_name: str | None
    line_local: list[list[float]]
    line_geo: list[list[float]]


class ContextStation(Strict):
    name_th: str
    line: str
    operational: bool
    local: list[float]
    geo: LonLat


class ContextZone(Strict):
    code: str
    subzone: str | None
    far: float
    osr_pct: float
    colour: str
    geo: GeoJSONGeometry


class ContextResponse(Strict):
    origin: LonLat
    radius_m: float
    source: Literal["cache", "live", "mixed", "unavailable"]
    notes: list[str] = Field(default_factory=list)
    buildings: list[ContextBuilding]
    roads: list[ContextRoad]
    stations: list[ContextStation]
    zones: list[ContextZone]


class RoadCandidate(Strict):
    road_id: int
    name_th: str | None
    row_width_m: float | None
    surface_width_m: float | None
    distance_m: float
    suggested_edge_indices: list[int]


class RoadSuggestRequest(Strict):
    plot: PolygonGeometry


class RoadSuggestResponse(Strict):
    candidates: list[RoadCandidate]
    note: str


class ZoneLookupResponse(Strict):
    found: bool
    zone: ZoneInfo | None = None
    note: str | None = None


class MetaResponse(Strict):
    name: str
    version: str
    plan_version: str
    demo_bbox: list[float]
    demo_center: LonLat
    supported_zones: list[str]
    verified_zones: list[str]
    building_types: list[BuildingType]
    datasets: dict[str, dict[str, Any]]
