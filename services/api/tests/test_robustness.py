"""Randomised plots: the engine must never crash, never return geometry outside
the plot, and never pass a concept that breaks a measured rule."""

import math

import numpy as np
import pytest
from shapely.geometry import LineString, MultiLineString, Polygon

from core.crs import lonlat_to_metric
from regulations.engine import analyze

from .conftest import DEMO_LAT, DEMO_LON, make_request


def random_plot(rng: np.random.Generator) -> list[tuple[float, float]]:
    """Star-shaped polygon (possibly concave) with 3-12 corners, 5-60 m across."""
    cx, cy = lonlat_to_metric(DEMO_LON, DEMO_LAT)
    n = int(rng.integers(3, 13))
    angles = np.sort(rng.uniform(0, 2 * math.pi, n))
    scale = rng.uniform(5, 60)
    radii = scale * rng.uniform(0.35, 1.0, n)
    stretch = rng.uniform(0.4, 1.0)
    return [(cx + r * math.cos(a), cy + stretch * r * math.sin(a))
            for r, a in zip(radii, angles, strict=True)]


def local_polys(multi, ox, oy):
    return [Polygon(np.array(p[0]) + (ox, oy), [np.array(h) + (ox, oy) for h in p[1:]])
            for p in multi]


@pytest.mark.parametrize("seed", range(120))
def test_random_plots_keep_every_invariant(store, seed):
    rng = np.random.default_rng(seed)
    ring = random_plot(rng)
    if not Polygon(ring).is_valid or Polygon(ring).area < 20:
        pytest.skip("degenerate random polygon")
    n = len(ring)
    width = float(rng.choice([3.0, 4.0, 5.5, 6.0, 8.0, 10.0, 12.0, 16.0, 20.0, 30.0, 40.0]))
    first = int(rng.integers(0, n))
    edges = tuple(sorted({first, (first + 1) % n} if rng.random() < 0.3 else {first}))
    second = None
    if rng.random() < 0.25 and n >= 4:
        other = (first + 2) % n
        if other not in edges:
            second = ((other,), float(rng.choice([6.0, 12.0, 24.0])))
    req = make_request(
        ring, road_width=width, edges=edges, second=second,
        building_type="detached_house" if rng.random() < 0.2 else "condominium",
        station_override=bool(rng.random() < 0.5),
        conflict_policy="bma_ordinance" if rng.random() < 0.3 else "stricter",
        count_parking_in_far=bool(rng.random() < 0.7),
        floor_to_floor_m=float(rng.choice([2.8, 3.0, 3.2, 3.6])),
    )
    r = analyze(req, store)
    assert r.ok, r.errors
    assert r.computed_in_ms < 1500
    plot = Polygon(ring)
    ox, oy = lonlat_to_metric(r.site.origin.lon, r.site.origin.lat)
    assert r.site.area_m2 == pytest.approx(plot.area, abs=0.02)
    boundary = [LineString([np.array(e.a_local) + (ox, oy), np.array(e.b_local) + (ox, oy)])
                for e in r.site.edges if e.kind == "boundary"]
    road_edges = [(e.frontage_index,
                   LineString([np.array(e.a_local) + (ox, oy), np.array(e.b_local) + (ox, oy)]))
                  for e in r.site.edges if e.kind == "road"]
    stepped = req.options.conflict_policy == "bma_ordinance"

    for e in r.envelopes:
        assert math.isfinite(e.volume_m3) and e.volume_m3 >= 0
        assert math.isfinite(e.peak_height_m)
        fps = local_polys(e.footprint_local, ox, oy)
        for fp in fps:
            assert fp.is_valid and fp.buffer(-0.02).within(plot)
            # a stepped mid-rise envelope starts at 2 m and steps to 3 m above 9 m
            ground_setback = 2.0 if (stepped and e.id == "mid") else e.boundary_setback_m
            for b in boundary:
                assert fp.distance(b) >= ground_setback - 0.03
            for fi, line in road_edges:
                assert fp.distance(line) >= e.road_setback_m[fi] - 0.03
        if e.max_height_m is not None and e.slices:
            assert e.slices[-1].z1 <= e.max_height_m + 1e-6
        areas = [s.area_m2 for s in e.slices]
        # plates never grow with height
        assert all(a >= b - 0.05 for a, b in zip(areas, areas[1:], strict=False))
        if e.mesh.indices:
            assert max(e.mesh.indices) < len(e.mesh.positions) // 3
            assert all(math.isfinite(v) for v in e.mesh.positions)

    # every road whose limit applies (both, when the 60 m conditions fail)
    lines = [LineString(np.array(f.far_side_local) + (ox, oy))
             for f in r.site.frontages if f.is_governing]
    far_line = MultiLineString(lines) if lines else None
    for c in r.concepts:
        m = c.metrics
        assert all(math.isfinite(v) for v in m.model_dump().values())
        assert m.gfa_m2 == pytest.approx(sum(f.area_m2 for f in c.floors), abs=0.3)
        prev = None
        for f in c.floors:
            polys = local_polys(f.polygons_local, ox, oy)
            assert len(polys) == 1
            p = polys[0]
            assert p.buffer(-0.02).within(plot)
            if prev is not None:
                assert p.buffer(-0.03).within(prev)  # no overhangs
            prev = p
            if c.passes and far_line is not None:
                assert f.z1 <= 2 * p.distance(far_line) + 0.05  # 2:1 road rule
        if c.passes:
            assert m.far <= r.zone.far + 1e-3 or not req.options.count_parking_in_far
            assert m.open_space_m2 >= m.open_space_required_m2 - 0.6
            if r.limits.use_cap_gfa_m2 is not None:
                assert m.gfa_m2 <= r.limits.use_cap_gfa_m2 + 0.6
