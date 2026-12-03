"""Site model and envelope geometry on shapes with known answers."""

import math

import numpy as np
import pytest
from shapely.geometry import Point, Polygon

from geometry.envelope import Tier, build_envelope, envelope_mesh, footprint_region
from geometry.shapes import inset_to_area, largest_rectangle
from geometry.site import SiteError, build_site, max_depth_from

from .conftest import rect_ring


def site_for(ring, width=6.0, edges=(0,), extra=None):
    fr = [{"edge_indices": list(edges), "road_width_m": width}]
    if extra:
        fr.append({"edge_indices": list(extra[0]), "road_width_m": extra[1]})
    return build_site(ring, fr)


def test_rectangle_site_basics():
    s = site_for(rect_ring(40, 60))
    assert s.area == pytest.approx(2400.0)
    assert s.perimeter == pytest.approx(200.0)
    assert [e.is_road for e in s.edges] == [True, False, False, False]
    f = s.frontages[0]
    assert f.length == pytest.approx(40.0)
    # the far side of a 6 m road is 6 m outside the front edge, i.e. south of it
    mid_front = Point((s.ring[0][0] + s.ring[1][0]) / 2, s.ring[0][1])
    assert f.far_line.distance(mid_front) == pytest.approx(6.0, abs=1e-6)
    assert f.centre_line.distance(mid_front) == pytest.approx(3.0, abs=1e-6)
    # ... and outside the plot, not inside it
    assert not s.plot.intersects(f.far_line)
    assert max_depth_from(s, f) == pytest.approx(60.0, abs=1e-6)


def test_winding_order_does_not_change_the_road_side():
    ring = rect_ring(40, 60)
    cw = [ring[0]] + ring[:0:-1]  # same polygon, clockwise; edge 3 is now the front
    s = build_site(cw, [{"edge_indices": [3], "road_width_m": 6.0}])
    assert s.frontages[0].length == pytest.approx(40.0)
    assert not s.plot.intersects(s.frontages[0].far_line)
    assert s.frontages[0].far_line.distance(s.plot) == pytest.approx(6.0, abs=1e-6)


def test_closing_vertex_is_ignored():
    ring = rect_ring(40, 60)
    s = site_for(ring + [ring[0]])
    assert len(s.edges) == 4


@pytest.mark.parametrize(
    ("ring", "message"),
    [
        ([(0, 0), (10, 0)], "three corners"),
        ([(0, 0), (10, 10), (10, 0), (0, 10)], "crosses itself"),
        ([(0, 0), (2, 0), (2, 2), (0, 2)], "too small"),
    ],
)
def test_invalid_plots_are_rejected_with_a_reason(ring, message):
    with pytest.raises(SiteError, match=message):
        build_site(ring, [])


def test_bad_edge_index_is_rejected():
    with pytest.raises(SiteError, match="edge 7"):
        site_for(rect_ring(40, 60), edges=(7,))
    with pytest.raises(SiteError, match="two different roads"):
        site_for(rect_ring(40, 60), edges=(0,), extra=((0,), 10.0))


def test_footprint_of_rectangle_matches_hand_calculation():
    s = site_for(rect_ring(40, 60), width=6.0)
    # mid-rise on a 6 m soi: 3 m from the road (6 m from its centreline), 3 m elsewhere
    assert footprint_region(s, (3.0,), 3.0).area == pytest.approx(34 * 54, rel=1e-6)
    # high-rise: 6 m all round
    assert footprint_region(s, (6.0,), 6.0).area == pytest.approx(28 * 48, rel=1e-6)
    # setbacks that swallow the plot give an empty region, not an error
    assert footprint_region(s, (30.0,), 30.0).is_empty


def test_footprint_follows_an_irregular_outline():
    # L-shaped plot: every point of the footprint keeps its distances
    cx, cy = rect_ring(1, 1)[0]
    ring = [(cx, cy), (cx + 50, cy), (cx + 50, cy + 20), (cx + 22, cy + 20),
            (cx + 22, cy + 55), (cx, cy + 55)]
    s = site_for(ring, width=8.0)
    region = footprint_region(s, (2.0,), 3.0)
    assert not region.is_empty and region.within(s.plot)
    assert region.distance(s.frontages[0].line) == pytest.approx(2.0, abs=1e-6)
    assert region.distance(s.boundary_lines) == pytest.approx(3.0, abs=1e-3)  # arc chord
    # sample the interior: nothing closer than the setbacks
    minx, miny, maxx, maxy = region.bounds
    rng = np.random.default_rng(1)
    for x, y in rng.uniform((minx, miny), (maxx, maxy), size=(400, 2)):
        p = Point(x, y)
        if region.contains(p):
            assert p.distance(s.frontages[0].line) >= 2.0 - 1e-6
            assert p.distance(s.boundary_lines) >= 3.0 - 1e-6


def test_height_plane_is_two_to_one_from_the_far_side_of_the_road():
    s = site_for(rect_ring(40, 60), width=4.0)
    env = build_envelope(s, (Tier(0.0, (4.0,), 3.0),), 22.99)
    x0, y0 = s.ring[0]
    # 10 m behind the front edge on a 4 m road: 2 x (4 + 10) = 28 m
    assert env.field.limit_at(np.array([[x0 + 20, y0 + 10]]))[0] == pytest.approx(28.0)
    # at the building line (4 m in): 2 x (4 + 4) = 16 m
    assert env.field.limit_at(np.array([[x0 + 20, y0 + 4]]))[0] == pytest.approx(16.0)
    # a storey topping out at 19.2 m must start 19.2/2 - 4 = 5.6 m behind the front edge
    plate = env.plate(19.2)
    assert plate.area == pytest.approx(34 * (57 - 5.6), rel=1e-6)
    # under 16 m nothing is cut
    assert env.plate(12.8).area == pytest.approx(34 * 53, rel=1e-6)
    # above the class cap nothing is allowed
    assert env.plate(23.5).is_empty


def test_plates_are_nested_and_shrink_with_height():
    s = site_for(rect_ring(30, 30), width=4.0)
    env = build_envelope(s, (Tier(0.0, (6.0,), 6.0),), None)
    prev = None
    for k in range(1, 20):
        plate = env.plate(k * 3.2)
        if plate.is_empty:
            break
        if prev is not None:
            assert plate.area <= prev.area + 1e-6
            assert plate.buffer(-1e-6).within(prev)
        prev = plate
    # peak: farthest buildable point is 24 m behind the front edge -> 2 x (4 + 24)
    assert env.peak_height() == pytest.approx(56.0, abs=0.05)


def test_envelope_volume_and_mesh_agree():
    s = site_for(rect_ring(40, 60), width=12.0)
    env = build_envelope(s, (Tier(0.0, (1.2,), 3.0),), 22.99)
    # on a 12 m road the plane starts at 26.4 m, above the cap: a flat-topped prism
    assert env.volume() == pytest.approx(34 * 55.8 * 22.99, rel=1e-3)
    pos, idx = envelope_mesh(env, *s.ring[0])
    assert len(pos) % 3 == 0 and len(idx) % 3 == 0 and max(idx) < len(pos) // 3
    z = np.array(pos[2::3])
    assert z.max() == pytest.approx(22.99, abs=1e-3) and z.min() >= 0


def test_mesh_top_lies_on_the_limit_surface():
    s = site_for(rect_ring(40, 60), width=4.0)
    env = build_envelope(s, (Tier(0.0, (4.0,), 3.0),), 22.99)
    ox, oy = s.ring[0]
    pos, _ = envelope_mesh(env, ox, oy)
    p = np.array(pos).reshape(-1, 3)
    limit = np.minimum(env.field.limit_at(p[:, :2] + (ox, oy)), 22.99)
    # positions are rounded to the millimetre, so allow 5 mm
    assert np.all(p[:, 2] <= limit + 5e-3)  # no vertex pokes through the height limit
    assert np.any(np.isclose(p[:, 2], 16.0, atol=0.05))  # the eave at the building line


def test_stepped_envelope_uses_the_stricter_setback_above_the_step():
    s = site_for(rect_ring(40, 60), width=12.0)
    env = build_envelope(s, (Tier(0.0, (1.2,), 2.0), Tier(9.0, (1.2,), 3.0)), 22.99)
    assert env.plate(6.4).area == pytest.approx(36 * 56.8, rel=1e-6)
    assert env.plate(9.6).area == pytest.approx(34 * 55.8, rel=1e-6)  # storey crossing 9 m


def test_two_roads_wider_one_governs_height():
    s = site_for(rect_ring(40, 60), width=6.0, edges=(0,), extra=((1,), 16.0))
    assert s.governing_frontage.width == 16.0
    assert [e.frontage_index for e in s.edges] == [0, 1, None, None]


def test_inset_to_area_hits_the_target():
    poly = Polygon([(0, 0), (40, 0), (40, 60), (0, 60)])
    out = inset_to_area(poly, 1000.0)
    assert 990.0 <= out.area <= 1000.25 and out.within(poly)
    assert inset_to_area(poly, 5000.0).equals(poly)


def test_largest_rectangle_fits_inside_a_concave_region():
    region = Polygon([(0, 0), (50, 0), (50, 20), (22, 20), (22, 55), (0, 55)])
    rect = largest_rectangle(region, 0.0, max_depth=20.0)
    assert rect.buffer(-0.01).within(region)
    assert rect.area >= 0.9 * 50 * 20
    b = rect.bounds
    assert b[3] - b[1] <= 20.0 + 1e-6
    rotated = largest_rectangle(region, 90.0, max_depth=20.0)
    assert rotated.buffer(-0.01).within(region) and rotated.area >= 0.85 * 20 * 55


def test_rotation_invariance_of_areas():
    a = site_for(rect_ring(40, 60, rotate_deg=0), width=8.0)
    b = site_for(rect_ring(40, 60, rotate_deg=37), width=8.0)
    fa = footprint_region(a, (2.0,), 3.0).area
    fb = footprint_region(b, (2.0,), 3.0).area
    assert math.isclose(fa, fb, rel_tol=1e-9)
