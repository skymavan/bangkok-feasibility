"""HTTP contract tests through the FastAPI app (no network)."""

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from api.main import app

SAMPLES = json.loads(
    (Path(__file__).resolve().parents[3] / "docs" / "sample-plots.json").read_text("utf-8")
)


@pytest.fixture(scope="module")
def client(store):
    with TestClient(app) as c:
        yield c


def body(sample, **over):
    return {
        "plot": {"type": "Polygon", "coordinates": [sample["ring"]]},
        "frontages": [sample["frontage"]],
        "building_type": "condominium",
        **over,
    }


def test_meta_reports_datasets_and_scope(client):
    m = client.get("/api/meta").json()
    assert m["plan_version"] == "2556" and m["verified_zones"] == ["ย.4"]
    assert m["datasets"]["zoning"]["feature_count"] == 607
    assert m["datasets"]["buildings"]["feature_count"] > 30_000
    assert set(m["building_types"]) == {"condominium", "detached_house"}


def test_context_returns_real_surroundings_in_one_frame(client):
    r = client.get("/api/context", params={"lon": 100.6062, "lat": 13.7890, "radius": 300,
                                           "origin_lon": 100.6062, "origin_lat": 13.7890})
    d = r.json()
    assert r.status_code == 200 and d["source"] == "cache"
    assert len(d["buildings"]) > 300
    assert all(b["height_m"] > 0 for b in d["buildings"])
    assert any(s["name_th"] == "สถานีลาดพร้าว 71" for s in d["stations"])
    assert any(z["code"] == "ย.4" for z in d["zones"])
    assert any(rd["row_width_m"] for rd in d["roads"])
    # local coordinates are metres from the origin: nothing far outside the radius
    xs = [abs(v) for b in d["buildings"] for ring in b["polygon_local"] for p in ring for v in p]
    assert max(xs) < 300 + 150


def test_zone_lookup(client):
    z = client.get("/api/zone", params={"lon": 100.6062, "lat": 13.7890}).json()
    assert z["found"] and z["zone"]["code"] == "ย.4" and z["zone"]["far"] == 3.0
    assert client.get("/api/zone", params={"lon": 99.0, "lat": 13.7}).status_code == 422


@pytest.mark.parametrize("sample", SAMPLES, ids=lambda s: s["id"])
def test_sample_plots_analyse_with_two_passing_concepts(client, sample):
    d = client.post("/api/analyze", json=body(sample)).json()
    assert d["ok"], d["errors"]
    assert d["zone"]["code"] == "ย.4" and d["zone"]["rule_set"] == "verified"
    assert sum(c["passes"] for c in d["concepts"]) >= 2
    assert {e["id"] for e in d["envelopes"]} == {"low", "mid", "high"}
    assert d["constraints"]["height_plane"]["indices"]


def test_narrow_soi_sample_shows_the_use_cap_and_widening_the_road_lifts_it(client):
    soi = SAMPLES[0]
    d = client.post("/api/analyze", json=body(soi)).json()
    assert d["limits"]["max_gfa_m2"] == 2000.0 and not d["station"]["within_500m"]
    wide = json.loads(json.dumps(soi))
    wide["frontage"]["road_width_m"] = 10
    wide["frontage"]["width_source"] = "user"
    d2 = client.post("/api/analyze", json=body(wide)).json()
    assert d2["limits"]["max_gfa_m2"] == pytest.approx(3 * d2["site"]["area_m2"], abs=0.2)
    assert d2["limits"]["high_rise_allowed"]


def test_road_suggestions_find_the_registered_road(client):
    for sample in SAMPLES:
        d = client.post("/api/roads/suggest",
                        json={"plot": {"type": "Polygon", "coordinates": [sample["ring"]]}}).json()
        top = d["candidates"][0]
        assert top["name_th"] == sample["frontage"]["road_name"]
        assert top["row_width_m"] == sample["frontage"]["road_width_m"]
        assert top["suggested_edge_indices"] == [0]


def test_invalid_requests(client):
    soi = SAMPLES[0]
    bow = [soi["ring"][0], soi["ring"][2], soi["ring"][1], soi["ring"][3]]
    d = client.post("/api/analyze", json={"plot": {"type": "Polygon", "coordinates": [bow]}}).json()
    assert d["ok"] is False and "crosses itself" in d["errors"][0]
    d = client.post("/api/analyze",
                    json={"plot": {"type": "Polygon", "coordinates": [[[2.35, 48.85], [2.36, 48.85],
                                                                       [2.36, 48.86]]]}}).json()
    assert d["ok"] is False and "outside Bangkok" in d["errors"][0]
    bad = body(soi)
    bad["frontages"][0]["edge_indices"] = [9]
    d = client.post("/api/analyze", json=bad).json()
    assert d["ok"] is False and "edge 9" in d["errors"][0]
    # schema violations are rejected by validation, not by a crash
    assert client.post("/api/analyze", json={"plot": {"type": "Point"}}).status_code == 422
    bad = body(soi)
    bad["frontages"][0]["road_width_m"] = -3
    assert client.post("/api/analyze", json=bad).status_code == 422
    assert client.post("/api/analyze", json=body(soi, unknown_field=1)).status_code == 422


def test_origin_puts_analysis_and_context_in_the_same_frame(client):
    s = SAMPLES[2]
    origin = {"lon": 100.6078, "lat": 13.7897}
    a = client.post("/api/analyze", json=body(s, origin=origin)).json()
    b = client.post("/api/analyze", json=body(s)).json()
    assert a["site"]["origin"] == origin and b["site"]["origin"] != origin
    assert a["site"]["area_m2"] == b["site"]["area_m2"]
    pa, pb = a["site"]["plot_local"][0][0], b["site"]["plot_local"][0][0]
    assert pa != pb  # same plot, different frame
