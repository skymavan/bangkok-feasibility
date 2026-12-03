"""End-to-end engine behaviour on real zoning data (zone ย.4 near MRT Lat
Phrao 71), with expected numbers worked by hand."""

import math

import numpy as np
import pytest
from shapely.geometry import Point, Polygon

from core.crs import lonlat_to_metric
from regulations.engine import analyze

from .conftest import DEMO_LAT, DEMO_LON, make_request, rect_ring

RING = rect_ring(40, 60)  # 2,400 m2, 40 m frontage


def env_of(resp, cid):
    return next(e for e in resp.envelopes if e.id == cid)


def rule(resp, rid):
    return next(r for r in resp.rules if r.id == rid)


def test_zone_is_read_from_the_official_map(store):
    r = analyze(make_request(RING), store)
    assert r.ok
    assert r.zone.code == "ย.4" and r.zone.subzone == "ย.4-28"
    assert (r.zone.far, r.zone.osr_pct) == (3.0, 10.0)
    assert r.zone.rule_set == "verified" and r.zone.source == "bma_gis"
    assert r.site.area_m2 == pytest.approx(2400.0, abs=0.01)
    assert r.site.area_rai == pytest.approx(1.5, abs=1e-4)


def test_narrow_soi_caps_a_condo_at_2000_m2(store):
    r = analyze(make_request(RING, road_width=6.0), store)
    assert r.limits.far_gfa_m2 == pytest.approx(7200.0)
    assert r.limits.use_cap_gfa_m2 == pytest.approx(2000.0)
    assert r.limits.max_gfa_m2 == pytest.approx(2000.0)
    assert "Use cap" in r.limits.binding_constraint
    assert not r.limits.high_rise_allowed
    assert not env_of(r, "high").available
    for c in r.concepts:
        assert c.metrics.gfa_m2 <= 2000.0 + 0.5


def test_ten_metre_road_lifts_the_cap_fivefold(store):
    r = analyze(make_request(RING, road_width=10.0), store)
    assert r.limits.use_cap_gfa_m2 == pytest.approx(10_000.0)
    assert r.limits.max_gfa_m2 == pytest.approx(7200.0)  # FAR 3 x 2,400 now binds
    assert r.limits.binding_constraint.startswith("FAR")
    assert r.limits.high_rise_allowed and env_of(r, "high").available
    assert rule(r, "use.road_condition").result == "Met"


def test_station_within_500_m_is_an_alternative_to_the_road(store):
    off = analyze(make_request(RING, road_width=6.0, station_override=False), store)
    on = analyze(make_request(RING, road_width=6.0, station_override=True), store)
    measured = analyze(make_request(RING, road_width=6.0, station_override=None), store)
    assert off.limits.max_gfa_m2 == pytest.approx(2000.0)
    assert on.limits.max_gfa_m2 == pytest.approx(7200.0)
    # the demo plot is about 234 m from the Lat Phrao 71 station point
    assert measured.station.nearest.name_th == "สถานีลาดพร้าว 71"
    assert 200 < measured.station.nearest.distance_m < 280
    assert measured.station.within_500m and measured.station.verification == "provisional"
    assert measured.limits.max_gfa_m2 == pytest.approx(7200.0)
    # ... but a station does not make a high-rise possible on a 6 m soi
    assert not on.limits.high_rise_allowed


def test_frontage_shorter_than_12_m_fails_the_road_condition(store):
    ring = rect_ring(10, 80)  # 10 m frontage on a 12 m road
    r = analyze(make_request(ring, road_width=12.0), store)
    assert r.limits.use_cap_gfa_m2 == pytest.approx(2000.0)
    assert rule(r, "use.road_condition").result == "Not met"
    assert not r.limits.high_rise_allowed


@pytest.mark.parametrize(
    ("width", "road_setback", "mid_area"),
    [
        # clause 41: 6 m from the centreline of a road under 10 m
        (4.0, 4.0, 34 * (60 - 4.0 - 3)),
        (6.0, 3.0, 34 * 54),
        (8.0, 2.0, 34 * 55),
        # clause 41 gives W/10 = 1.2 m, but a building over 15 m needs 2 m of clear
        # space all round (BMA-O cl. 55), which governs for the mid-rise class
        (12.0, 2.0, 34 * 55),
        (30.0, 2.0, 34 * 55),
    ],
)
def test_each_road_width_changes_the_envelope(store, width, road_setback, mid_area):
    r = analyze(make_request(RING, road_width=width), store)
    mid = env_of(r, "mid")
    assert mid.road_setback_m == [pytest.approx(road_setback)]
    assert mid.boundary_setback_m == 3.0
    assert mid.footprint_area_m2 == pytest.approx(mid_area, abs=0.05)
    low_road = {4.0: 4.0, 6.0: 3.0, 8.0: 2.0, 12.0: 1.2, 30.0: 2.0}[width]
    assert env_of(r, "low").footprint_area_m2 == pytest.approx(36 * (60 - low_road - 2),
                                                               abs=0.05)
    assert env_of(r, "high").footprint_area_m2 == pytest.approx(28 * 48, abs=0.05)
    assert rule(r, "height.road_plane").value == pytest.approx(2 * (width + road_setback))


def test_floor_plates_add_up(store):
    r = analyze(make_request(RING, road_width=4.0), store)
    mid = env_of(r, "mid")
    assert mid.gfa_capacity_m2 == pytest.approx(sum(s.area_m2 for s in mid.slices), abs=0.05)
    # 3.2 m storeys under 23 m: 7 storeys. The 2:1 plane (16 m at the building
    # line) trims storeys 6 and 7.
    full = 34 * 53
    expect = 5 * full + 34 * (57 - (19.2 / 2 - 4)) + 34 * (57 - (22.4 / 2 - 4))
    assert len(mid.slices) == 7
    assert mid.gfa_capacity_m2 == pytest.approx(expect, abs=0.5)
    for c in r.concepts:
        assert c.metrics.gfa_m2 == pytest.approx(sum(f.area_m2 for f in c.floors), abs=0.2)
        assert c.metrics.residential_gfa_m2 + c.metrics.parking_gfa_m2 == pytest.approx(
            c.metrics.gfa_m2, abs=0.2)
        assert c.metrics.open_space_m2 + c.metrics.footprint_m2 == pytest.approx(2400.0, abs=0.2)


def test_at_least_two_concepts_fit_and_pass(store):
    for width in (4.0, 6.0, 10.0, 18.0, 30.0):
        r = analyze(make_request(RING, road_width=width), store)
        passing = [c for c in r.concepts if c.passes]
        assert len(passing) >= 2, f"road {width}"
        assert len({c.id for c in r.concepts}) == len(r.concepts)
        for c in passing:
            assert all(k.status != "fail" for k in c.checklist)
            assert c.metrics.far <= 3.0 + 1e-6
            assert c.metrics.open_space_m2 >= c.metrics.open_space_required_m2 - 0.5
            assert c.metrics.open_space_required_m2 >= 0.30 * 2400 - 1e-6


def test_max_yield_reaches_the_floor_area_limit(store):
    r = analyze(make_request(RING, road_width=12.0), store)
    best = max(c.metrics.gfa_m2 for c in r.concepts)
    assert best >= 0.985 * r.limits.max_gfa_m2
    top = next(c for c in r.concepts if c.id == "max-yield")
    assert top.metrics.efficiency_vs_max_gfa_pct >= 98.5
    assert top.metrics.height_m < 23.0  # stays out of high-rise rules
    tower = next(c for c in r.concepts if c.id == "tower")
    assert tower.metrics.height_m >= 23.0 and tower.envelope_id == "high"


def test_concept_geometry_obeys_setbacks_and_height_independently(store):
    """Re-measure concept floor plates from the response, without engine code."""
    ring = rect_ring(40, 60)
    r = analyze(make_request(ring, road_width=12.0), store)
    ox, oy = lonlat_to_metric(r.site.origin.lon, r.site.origin.lat)
    plot = Polygon(ring)
    front = (np.array(ring[0]), np.array(ring[1]))
    for c in r.concepts:
        tall = c.metrics.height_m >= 23.0
        need_road, need_side = (6.0, 6.0) if tall else (2.0, 3.0)
        for f in c.floors:
            for poly in f.polygons_local:
                pts = np.array(poly[0]) + (ox, oy)
                assert Polygon(pts).buffer(-0.01).within(plot)
                depth = pts[:, 1] - front[0][1]  # distance behind the front edge
                assert depth.min() >= need_road - 0.03
                assert (pts[:, 0] - ring[0][0]).min() >= need_side - 0.03
                assert (ring[1][0] - pts[:, 0]).min() >= need_side - 0.03
                assert (ring[2][1] - pts[:, 1]).min() >= need_side - 0.03
                # 2:1 from the far side of the 12 m road
                assert f.z1 <= 2 * (12.0 + depth.min()) + 0.03


def test_arbitrary_plot_shapes_are_handled(store):
    cx, cy = lonlat_to_metric(DEMO_LON, DEMO_LAT)
    shapes = {
        "triangle": [(cx, cy), (cx + 45, cy), (cx + 10, cy + 50)],
        "L": [(cx, cy), (cx + 50, cy), (cx + 50, cy + 20), (cx + 22, cy + 20),
              (cx + 22, cy + 55), (cx, cy + 55)],
        "trapezium": [(cx, cy), (cx + 30, cy + 4), (cx + 38, cy + 44), (cx - 6, cy + 39)],
        "flag": [(cx, cy), (cx + 6, cy), (cx + 6, cy + 30), (cx + 40, cy + 30),
                 (cx + 40, cy + 70), (cx - 10, cy + 70), (cx - 10, cy + 30), (cx, cy + 30)],
        "sliver": [(cx, cy), (cx + 60, cy), (cx + 60, cy + 7), (cx, cy + 7)],
    }
    for name, ring in shapes.items():
        for width in (5.0, 12.0):
            r = analyze(make_request(ring, road_width=width), store)
            assert r.ok, name
            plot = Polygon(ring)
            ox, oy = lonlat_to_metric(r.site.origin.lon, r.site.origin.lat)
            for e in r.envelopes:
                for poly in e.footprint_local:
                    fp = Polygon(np.array(poly[0]) + (ox, oy))
                    assert fp.buffer(-0.02).within(plot), (name, e.id)
                    need = e.boundary_setback_m
                    for edge in r.site.edges:
                        if edge.kind == "boundary":
                            a = np.array(edge.a_local) + (ox, oy)
                            b = np.array(edge.b_local) + (ox, oy)
                            from shapely.geometry import LineString
                            assert fp.distance(LineString([a, b])) >= need - 0.03, (name, e.id)
                assert len(e.mesh.positions) % 3 == 0
                if e.mesh.indices:
                    assert max(e.mesh.indices) < len(e.mesh.positions) // 3
            for c in r.concepts:
                assert c.passes or any(k.status == "fail" for k in c.checklist)


def test_plot_too_narrow_for_setbacks_reports_no_buildable_area(store):
    ring = rect_ring(5, 30)  # 5 m wide: 3 m each side leaves nothing
    r = analyze(make_request(ring, road_width=6.0), store)
    assert r.ok
    mid = env_of(r, "mid")
    assert not mid.available and "no buildable area" in mid.unavailable_reason
    assert mid.footprint_area_m2 == 0 and mid.mesh.indices == []


def test_detached_house_uses_different_rules(store):
    ring = rect_ring(20, 30)
    r = analyze(make_request(ring, road_width=5.0, building_type="detached_house"), store)
    low = env_of(r, "low")
    assert low.available and not env_of(r, "mid").available and not env_of(r, "high").available
    # 2 m from side and rear boundaries; 1 m on the road side (3 m from the
    # centreline of a 5 m road is only 0.5 m, so the 1 m clear space governs)
    assert low.road_setback_m == [pytest.approx(1.0)]
    assert low.footprint_area_m2 == pytest.approx(16 * 27, abs=0.05)
    assert low.max_height_m == 8.0 and len(low.slices) == 2
    assert r.limits.use_cap_gfa_m2 is None
    assert len([c for c in r.concepts if c.passes]) >= 2
    condo = analyze(make_request(ring, road_width=5.0), store)
    assert env_of(condo, "low").footprint_area_m2 != low.footprint_area_m2


def test_corner_plot_uses_the_wider_road_for_height(store):
    r = analyze(make_request(RING, road_width=6.0, second=((1,), 16.0)), store)
    gov = [f for f in r.site.frontages if f.is_governing]
    assert len(gov) == 1 and gov[0].road_width_m == 16.0
    assert r.limits.high_rise_allowed  # 60 m of frontage on the 16 m road
    mid = env_of(r, "mid")
    # road 2 is 16 m: W/10 = 1.6 m, raised to the 2 m clear space of a building over 15 m
    assert mid.road_setback_m == [pytest.approx(3.0), pytest.approx(2.0)]
    assert mid.footprint_area_m2 == pytest.approx((40 - 3 - 2.0) * (60 - 3 - 3), abs=0.05)
    assert any(x.id == "height.two_roads" for x in r.rules)


def test_conflict_policy_changes_the_mid_rise_envelope(store):
    strict = analyze(make_request(RING, road_width=12.0), store)
    local = analyze(make_request(RING, road_width=12.0, conflict_policy="bma_ordinance"), store)
    assert env_of(local, "mid").footprint_area_m2 > env_of(strict, "mid").footprint_area_m2
    assert env_of(local, "mid").slices[0].area_m2 == pytest.approx(36 * 56, abs=0.05)
    assert env_of(local, "mid").slices[3].area_m2 == pytest.approx(34 * 55, abs=0.05)


def test_parking_floors_out_of_far_allows_more_floor_area(store):
    counted = analyze(make_request(RING, road_width=12.0), store)
    excluded = analyze(make_request(RING, road_width=12.0, count_parking_in_far=False), store)
    a = max(c.metrics.gfa_m2 for c in counted.concepts)
    b = max(c.metrics.gfa_m2 for c in excluded.concepts)
    assert b > a + 100
    for c in excluded.concepts:
        assert c.metrics.residential_gfa_m2 <= 7200.0 + 1.0  # FAR applies to the rest
        assert c.metrics.gfa_m2 < 10_000.0 or c.metrics.height_m >= 23.0


def test_every_rule_carries_source_and_verification(store):
    r = analyze(make_request(RING, road_width=12.0), store)
    assert len(r.rules) >= 12
    for x in r.rules:
        assert x.source.instrument and x.conditions and x.calculation and x.result
        assert x.verification in ("verified", "provisional", "missing")
    assert rule(r, "overlay.other").verification == "missing"
    assert rule(r, "overlay.ordinances").verification == "provisional"
    assert {a.status for a in r.assumptions} == {"verified", "provisional", "missing"}
    for c in r.concepts:
        ids = [k.rule_id for k in c.checklist]
        assert len(ids) == len(set(ids))
        assert {"density.far", "open_space.required", "setback.road.0", "setback.boundary",
                "height.road_plane", "overlay.ordinances"} <= set(ids)


def test_no_frontage_still_analyses_but_concepts_fail_access(store):
    r = analyze(make_request(RING, road_width=None), store)
    assert r.ok
    # The access check and the rule rows carry the fact; no warning repeats it.
    assert not any("marked as facing" in w for w in r.warnings)
    assert rule(r, "height.road_plane").verification == "missing"
    for rid in ("height.road_plane", "setback.road"):
        assert rule(r, rid).result == "Mark the side facing the road to apply this rule"
    assert r.concepts
    for c in r.concepts:
        access = next(k for k in c.checklist if k.rule_id == "access.public_road")
        assert access.status == "fail" and access.actual == "no side marked"
        assert not c.passes


def test_access_check_counts_the_marked_sides(store):
    one = analyze(make_request(RING, road_width=10.0), store)
    two = analyze(make_request(RING, road_width=10.0, second=((1,), 6.0)), store)
    for resp, text in ((one, "1 public road side marked"), (two, "2 public road sides marked")):
        access = next(k for k in resp.concepts[0].checklist if k.rule_id == "access.public_road")
        assert access.status == "pass" and access.actual == text


def test_inputs_outside_scope_fail_cleanly(store):
    # self-intersecting bow-tie
    cx, cy = lonlat_to_metric(DEMO_LON, DEMO_LAT)
    bow = [(cx, cy), (cx + 30, cy + 30), (cx + 30, cy), (cx, cy + 30)]
    r = analyze(make_request(bow), store)
    assert not r.ok and "crosses itself" in r.errors[0]
    # a rural conservation zone (ก.) is outside the rule set
    r = analyze(make_request(rect_ring(40, 60, lon=100.86, lat=13.80)), store)
    assert not r.ok and r.zone is not None and "outside the tool's rule set" in r.errors[0]


def test_other_zones_use_their_own_numbers(store):
    # Ari is ย.10: FAR 8, OSR 4, no plan-level condo conditions
    r = analyze(make_request(rect_ring(40, 60, lon=100.5440, lat=13.7800), road_width=6.0),
                store)
    assert r.ok and r.zone.code == "ย.10" and r.zone.rule_set == "provisional"
    assert r.limits.far_gfa_m2 == pytest.approx(8 * 2400.0)
    assert r.limits.use_cap_gfa_m2 is None
    # open space at full FAR: max(30% x 2400, 4% x 19200) = 768
    assert r.limits.min_open_space_m2_at_max_gfa == pytest.approx(768.0)


def test_same_input_same_output(store):
    a = analyze(make_request(RING, road_width=12.0), store)
    b = analyze(make_request(RING, road_width=12.0), store)
    a.computed_in_ms = b.computed_in_ms = 0
    assert a.model_dump() == b.model_dump()


def test_analysis_is_fast_enough_for_live_editing(store):
    r = analyze(make_request(RING, road_width=12.0), store)
    assert r.computed_in_ms < 400
    assert math.isfinite(r.computed_in_ms)


def test_point_lookup_matches_grid_checks(store):
    # ย.4 around Chok Chai 4 Road; พ.5 at Asok (cross-checked against the BMA server)
    for lon, lat, sub in [(100.5950, 13.8050, "ย.4-21"), (100.5605, 13.7373, "พ.5-3")]:
        hits = store.zones_touching(Point(lonlat_to_metric(lon, lat)).buffer(0.5))
        assert hits[0][0].subzone == sub


def test_plot_inside_an_ordinance_area_is_flagged(store):
    # demo plot: only retail/signage ordinances cover it, which do not affect housing
    r = analyze(make_request(RING, road_width=12.0), store)
    assert r.overlays is not None and all(not o.affects_residential for o in r.overlays)
    assert not any("ordinance area" in w for w in r.warnings)
    item = next(k for k in r.concepts[0].checklist if k.rule_id == "overlay.ordinances")
    assert item.status == "pass"
    # a plot on Pradit Manutham Road sits in the Ram Inthra-Sukhumvit 63 frontage-road strip
    r = analyze(make_request(rect_ring(40, 60, lon=100.6105, lat=13.7900), road_width=40.0),
                store)
    assert r.ok
    hit = [o for o in r.overlays if o.affects_residential]
    assert hit and any("รามอินทรา" in o.name_th for o in hit)
    assert any("ordinance area" in w for w in r.warnings)
    item = next(k for k in r.concepts[0].checklist if k.rule_id == "overlay.ordinances")
    assert item.status == "warning"
    assert rule(r, "overlay.ordinances").applies


def test_concept_labels_describe_what_is_built():
    from concepts.generate import _condo_strategies

    by_id = {s.id: s for s in _condo_strategies()}
    # "Maximum yield" was wrong whenever another concept yielded more floor area.
    assert by_id["max-yield"].name == "Full-footprint mid-rise"
    # The walk-up is bounded by 9 m, not by a storey count.
    assert by_id["walk-up"].strategy == "Up to 9 m, 2 m setbacks"


# ------------------------------------------- coverage-audit fixes (2026-12-03)

LONG_CORNER = rect_ring(80, 40)  # 80 m along edge 0 (south), 40 m along edge 1 (east)


def check(concept_or_list, rid):
    items = getattr(concept_or_list, "checklist", concept_or_list)
    return next(k for k in items if k.rule_id == rid)


def context_of(req, store, monkeypatch):
    """The engine's Context for a request, to drive the validator directly."""
    from regulations import engine

    seen = {}
    real = engine.generate_concepts

    def spy(ctx, frame, *a, **kw):
        seen["ctx"] = ctx
        return real(ctx, frame, *a, **kw)

    monkeypatch.setattr(engine, "generate_concepts", spy)
    analyze(req, store)
    return seen["ctx"]


def test_long_corner_plot_is_limited_by_both_roads(store):
    # 6 m road along the 80 m side, 16 m road along the 40 m side. The buildable
    # region runs 75 m along the narrower road: more than the 60 m within which
    # MR 55 cl. 46 lets the wider road govern, so both limits apply.
    r = analyze(make_request(LONG_CORNER, road_width=6.0, second=((1,), 16.0)), store)
    assert sorted(f.index for f in r.site.frontages if f.is_governing) == [0, 1]
    mid = env_of(r, "mid")
    assert mid.footprint_area_m2 == pytest.approx(75 * 34, abs=0.1)
    # 6 m road, building line 3 m in: limit 2 x (6 + 3) = 18 m, rising 2:1 to the
    # 22.99 m cap. Missing wedge = 75 x 4.99^2 / 4 = 466.9 m3.
    assert mid.volume_m3 == pytest.approx(75 * 34 * 22.99 - 466.9, abs=15)
    assert mid.slices[-1].area_m2 < mid.slices[0].area_m2 - 100
    two = rule(r, "height.two_roads")
    assert two.verification == "provisional" and "both" in two.result.lower()
    assert r.concepts and all(c.passes for c in r.concepts)


def test_short_corner_plot_keeps_the_wider_road_only(store):
    r = analyze(make_request(RING, road_width=6.0, second=((1,), 16.0)), store)
    mid = env_of(r, "mid")
    # a full prism: the 16 m road allows 2 x (16 + 2) = 36 m at the building line
    assert mid.volume_m3 == pytest.approx(mid.footprint_area_m2 * 22.99, rel=0.002)
    assert "wider" in rule(r, "height.two_roads").result.lower()


def test_through_plot_with_roads_far_apart_is_limited_by_both(store):
    far = analyze(make_request(rect_ring(40, 70), road_width=6.0, second=((2,), 16.0)), store)
    assert sorted(f.index for f in far.site.frontages if f.is_governing) == [0, 1]
    near = analyze(make_request(rect_ring(40, 50), road_width=6.0, second=((2,), 16.0)), store)
    assert [f.road_width_m for f in near.site.frontages if f.is_governing] == [16.0]


def test_equal_roads_both_limit_the_height(store):
    r = analyze(make_request(RING, road_width=8.0, second=((1,), 8.0)), store)
    assert sorted(f.index for f in r.site.frontages if f.is_governing) == [0, 1]


def test_validator_applies_the_narrower_road_to_a_building_over_60_m(store, monkeypatch):
    from shapely.geometry import box

    from concepts.validate import Plate, validate

    ctx = context_of(make_request(LONG_CORNER, road_width=6.0, second=((1,), 16.0)), store,
                     monkeypatch)
    x0 = min(x for x, _ in LONG_CORNER)
    y0 = min(y for _, y in LONG_CORNER)

    def stack(length):
        # 3 m from the south (6 m) road, 3 m from the west boundary, 7 storeys = 22.4 m
        g = box(x0 + 3, y0 + 3, x0 + 3 + length, y0 + 23)
        return [Plate(i + 1, i * 3.2, (i + 1) * 3.2, "residential", g) for i in range(7)]

    # 70 m along the narrower road: its 2 x (6 + 3) = 18 m limit applies, 22.4 m fails
    _, long_checks, long_ok = validate(ctx, stack(70))
    assert check(long_checks, "height.road_plane").status == "fail" and not long_ok
    # 50 m along it: the wider road alone governs and 22.4 m is fine
    _, short_checks, _ = validate(ctx, stack(50))
    assert check(short_checks, "height.road_plane").status == "pass"
    assert check(short_checks, "height.two_roads").status == "pass"


def test_parking_floors_keep_3_m_from_neighbouring_land(store, monkeypatch):
    from concepts.generate import _build, _condo_strategies
    from concepts.validate import Plate, validate
    from geometry.envelope import footprint_region

    # 4,200 m2 plot: a 9 m walk-up is a large building, so it needs parking floors
    ctx = context_of(make_request(rect_ring(60, 70), road_width=12.0), store, monkeypatch)
    walk_up = next(s for s in _condo_strategies() if s.id == "walk-up")
    plates = _build(ctx, walk_up)
    parking = [p for p in plates if p.use == "parking"]
    assert parking, "expected at least one parking floor"
    for p in parking:
        assert p.geom.distance(ctx.site.boundary_lines) >= 3.0 - 0.02
    _, checks, ok = validate(ctx, plates)
    assert check(checks, "setback.parking_floor").status == "pass" and ok

    # the same building 2 m from the boundary, as the low-rise setback alone would allow
    spec = ctx.classes["low"]
    at_2m = footprint_region(ctx.site, spec.tiers[0].road_setbacks, 2.0)
    bad = [Plate(p.level, p.z0, p.z1, p.use, at_2m) for p in plates]
    _, checks, ok = validate(ctx, bad)
    assert check(checks, "setback.parking_floor").status == "fail" and not ok


def test_fifteen_parking_spaces_need_a_6_m_access_road(store):
    # Within 500 m of a station the 10,000 m2 tier is open whatever the road, so a
    # 5 m soi can carry a large building: 7,200 m2 needs 60 spaces (1 per 120 m2).
    narrow = analyze(make_request(RING, road_width=5.0, station_override=True), store)
    wide = analyze(make_request(RING, road_width=6.0, station_override=True), store)
    assert narrow.concepts and wide.concepts
    for c in narrow.concepts:
        assert c.metrics.parking_required >= 15
        assert check(c, "access.parking_road").status == "fail" and not c.passes
    for c in wide.concepts:
        assert check(c, "access.parking_road").status == "pass"
    # no parking needed: the rule has nothing to say
    small = analyze(make_request(RING, road_width=5.0), store)
    assert all(check(c, "access.parking_road").status == "pass" for c in small.concepts)
    assert rule(narrow, "access.parking_road").applies


def test_rules_the_tool_does_not_evaluate_are_listed_as_missing(store):
    r = analyze(make_request(RING, road_width=12.0), store)
    for rid in ("access.clear_strip", "access.on_public_way", "setback.corner_chamfer",
                "height.wide_road_nearby", "environment.eia_riverside"):
        row = rule(r, rid)
        assert row.verification == "missing" and not row.applies
        assert row.source.instrument and row.result
    assert rule(r, "setback.parking_floor").verification == "provisional"
