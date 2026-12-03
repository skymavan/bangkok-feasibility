"""Building-control rule functions against figures worked by hand from the
regulation text (docs/research/02-building-control.md)."""

import pytest

from regulations import building_control as bc
from regulations.plan_2556 import ZONES, road_tier


@pytest.mark.parametrize(
    ("width", "expected"),
    [
        (4.0, 4.0),  # 6 m from centreline: 6 - 4/2
        (6.0, 3.0),
        (8.0, 2.0),
        (9.99, 6 - 9.99 / 2),
        (10.0, 1.0),  # W/10
        (16.0, 1.6),
        (20.0, 2.0),
        (20.01, 2.0),  # 2 m
        (40.0, 2.0),
    ],
)
def test_road_setback_tall_building(width, expected):
    assert bc.road_setback(width, tall=True, high_rise=False).metres == pytest.approx(expected)


@pytest.mark.parametrize(("width", "expected"), [(4.0, 1.0), (5.0, 0.5), (6.0, 0.0), (12.0, 0.0)])
def test_road_setback_small_building(width, expected):
    # 3 m from the centreline, only for roads narrower than 6 m
    assert bc.road_setback(width, tall=False, high_rise=False).metres == pytest.approx(expected)


@pytest.mark.parametrize("width", [4.0, 10.0, 18.0, 40.0])
def test_road_setback_high_rise_is_six_metres(width):
    rs = bc.road_setback(width, tall=True, high_rise=True)
    assert rs.metres == pytest.approx(6.0)
    assert rs.source.clause == "4"


def test_road_setback_never_negative():
    assert bc.road_setback(14.0, tall=True, high_rise=False).metres >= 0
    assert bc.road_setback(5.99, tall=False, high_rise=False).metres >= 0


def test_large_building_definition():
    assert not bc.is_large_building(2_000.0, 10.0)
    assert bc.is_large_building(2_000.1, 10.0)
    assert bc.is_large_building(1_000.1, 15.0)
    assert not bc.is_large_building(1_000.0, 15.0)
    assert not bc.is_large_building(1_500.0, 14.99)


def test_parking_is_greater_of_per_unit_and_per_area():
    # 7,200 m2 large building, small units: ceil(7200 / 120) = 60
    n, _ = bc.parking_required(7_200.0, 22.4, units=150, avg_unit_m2=35.0)
    assert n == 60
    # big units: one per unit of 60 m2 or more wins
    n, _ = bc.parking_required(7_200.0, 22.4, units=80, avg_unit_m2=70.0)
    assert n == 80
    # not a large building and small units: none required
    n, _ = bc.parking_required(900.0, 9.0, units=20, avg_unit_m2=35.0)
    assert n == 0
    # fraction rounds up
    n, _ = bc.parking_required(2_001.0, 12.0, units=0, avg_unit_m2=35.0)
    assert n == 17


def test_open_space_is_max_of_plot_share_and_osr():
    # ย.4, 1,600 m2 plot at FAR 3: 30% of plot = 480; OSR 10% x 4,800 = 480
    assert bc.open_space_required(1_600.0, 4_800.0, 10.0) == pytest.approx(480.0)
    # below full FAR the 30% floor governs
    assert bc.open_space_required(1_600.0, 2_000.0, 10.0) == pytest.approx(480.0)
    # a high OSR zone: ย.1 at FAR 1 -> 40% of floor area beats 30% of plot
    assert bc.open_space_required(1_000.0, 1_000.0, 40.0) == pytest.approx(400.0)


def test_plan_table_matches_regulation_text():
    z = ZONES["ย.4"]
    assert (z.far, z.osr_pct, z.clause) == (3.0, 10.0, 11)
    tiers = [(t.max_gfa_m2, t.min_road_m, t.station_alternative) for t in z.condo_tiers]
    assert tiers == [(2_000, 0, False), (10_000, 10, True)]
    # the commonly swapped pair: ย.3 needs a 30 m road, ย.4 needs 10 m
    assert ZONES["ย.3"].condo_tiers[1].min_road_m == 30
    assert ZONES["ย.1"].condo_tiers == ()
    assert ZONES["ย.10"].condo_tiers[0].max_gfa_m2 is None


def test_clause_36_tiers():
    t = road_tier(10)
    assert (t.min_frontage_m, t.max_depth_m, t.connects_to_m) == (12, 200, (10, 8))
    t = road_tier(30)
    assert (t.min_frontage_m, t.max_depth_m) == (30, 500)
    assert road_tier(16).min_frontage_m == 16


# ------------------------------------------------- two roads, MR 55 cl. 44-46


def basis(relation, **kw):
    args = {"wider_m": 16.0, "narrower_m": 6.0, "extent_along_narrower_m": 40.0,
            "extent_along_wider_m": 40.0, "separation_m": 40.0}
    return bc.road_height_basis(relation, **{**args, **kw})


def test_corner_plot_wider_road_governs_up_to_60_m_along_the_narrower():
    assert not basis("corner", extent_along_narrower_m=60.0).both
    long = basis("corner", extent_along_narrower_m=60.5)
    assert long.both and "60" in long.reason


def test_through_plot_needs_roads_within_60_m_and_a_building_within_60_m():
    assert not basis("through", separation_m=60.0, extent_along_wider_m=60.0).both
    assert basis("through", separation_m=61.0).both
    assert basis("through", extent_along_wider_m=61.0).both


def test_roads_of_equal_width_get_no_wider_road_benefit():
    assert basis("corner", wider_m=8.0, narrower_m=8.0).both
    assert basis("through", wider_m=8.0, narrower_m=8.0).both
