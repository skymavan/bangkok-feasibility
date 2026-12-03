import type { components } from "./schema";

type S = components["schemas"];

export type AnalysisOptions = S["AnalysisOptions"];
export type AnalyzeRequest = S["AnalyzeRequest"];
export type AnalyzeResponse = S["AnalyzeResponse"];
export type Assumption = S["Assumption"];
export type CheckItem = S["CheckItem"];
export type Concept = S["Concept"];
export type ConceptMetrics = S["ConceptMetrics"];
export type ConstraintLayers = S["ConstraintLayers"];
export type ContextBuilding = S["ContextBuilding"];
export type ContextResponse = S["ContextResponse"];
export type ContextRoad = S["ContextRoad"];
export type ContextStation = S["ContextStation"];
export type ContextZone = S["ContextZone"];
export type EdgeInfo = S["EdgeInfo"];
export type Envelope = S["Envelope"];
export type Floor = S["Floor"];
export type Frontage = S["Frontage"];
export type FrontageInfo = S["FrontageInfo"];
export type Limits = S["Limits"];
export type LonLat = S["LonLat"];
export type Mesh = S["Mesh"];
export type MetaResponse = S["MetaResponse"];
export type OverlayHit = S["OverlayHit"];
export type PolygonGeometry = S["PolygonGeometry"];
export type RoadCandidate = S["RoadCandidate"];
export type RoadSuggestResponse = S["RoadSuggestResponse"];
export type RuleResult = S["RuleResult"];
export type SiteInfo = S["SiteInfo"];
export type Source = S["Source"];
export type StationTest = S["StationTest"];
export type ZoneInfo = S["ZoneInfo"];
export type ZoneLookupResponse = S["ZoneLookupResponse"];

export type BuildingType = AnalyzeRequest["building_type"];
export type Verification = RuleResult["verification"];
export type CheckStatus = CheckItem["status"];
export type EnvelopeId = Envelope["id"];
export type RuleCategory = RuleResult["category"];

/** Metres east (x) and north (y) of the scene origin. */
export type LocalRing = number[][];
export type LocalPolygon = LocalRing[];
export type LocalMultiPolygon = LocalPolygon[];
