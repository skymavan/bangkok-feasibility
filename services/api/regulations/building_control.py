"""Building-control rules for a private residential building in Bangkok, as
deterministic functions.

Instruments (docs/research/02-building-control.md):
- MR 55: Ministerial Regulation No. 55 (B.E. 2543), general building form.
- MR 33: Ministerial Regulation No. 33 (B.E. 2535) as amended by No. 50,
  high-rise and extra-large buildings.
- BMA-O: Bangkok Metropolitan Administration Ordinance on Building Control
  B.E. 2544.
The Building Control Act (ss. 9-10) makes the ordinance a supplement to the
ministerial regulations, so by default the stricter of the two is applied.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

from core.schemas import Source

MR55_URL = "https://download.asa.or.th/03media/04law/cba/mr/mr43-55-upd68(bm).pdf"
MR33_URL = "https://download.asa.or.th/03media/04law/cba/mr/mr35-33-upd69.pdf"
BMAO_URL = "https://download.asa.or.th/03media/04law/cba/bb/bb44-03.pdf"
MR7_URL = "https://download.asa.or.th/03media/04law/cba/mr/mr17-07-upd64.pdf"
EIA_URL = "https://www.onep.go.th/wp-content/uploads/2024/01/2567-01-05-p240-mnre-announcement.pdf"


def mr55(clause: str) -> Source:
    return Source(instrument="Ministerial Regulation No. 55 (B.E. 2543)", clause=clause,
                  url=MR55_URL)


def mr33(clause: str) -> Source:
    return Source(instrument="Ministerial Regulation No. 33 (B.E. 2535), as amended",
                  clause=clause, url=MR33_URL)


def bmao(clause: str) -> Source:
    return Source(instrument="BMA Ordinance on Building Control B.E. 2544", clause=clause,
                  url=BMAO_URL)


# ---- thresholds -------------------------------------------------------------

HIGH_RISE_M = 23.0  # MR 33 cl. 1: occupiable building 23.00 m or taller
EXTRA_LARGE_M2 = 10_000.0  # MR 33 cl. 1: total floor area 10,000 m2 or more
LARGE_M2 = 2_000.0  # MR 55 cl. 1: over 2,000 m2 ...
LARGE_ALT_HEIGHT_M = 15.0  # ... or 15 m and taller with over 1,000 m2
LARGE_ALT_M2 = 1_000.0
LOW_OPENING_BAND_M = 9.0  # MR 55 cl. 50: building up to 9 m high
SMALL_BUILDING_M = 8.0  # MR 55 cl. 41: over 2 storeys or over 8 m
SMALL_BUILDING_STOREYS = 2

HIGH_RISE_SETBACK_M = 6.0  # MR 33 cl. 4
HIGH_RISE_FRONTAGE_M = 12.0  # MR 33 cl. 2
HIGH_RISE_ROAD_M = 10.0  # MR 33 cl. 2, total floor area up to 30,000 m2
HIGH_RISE_ROAD_BIG_M = 18.0  # MR 33 cl. 2, over 30,000 m2
HIGH_RISE_BIG_M2 = 30_000.0
HIGH_RISE_MAX_FAR = 10.0  # MR 33 cl. 5

CLEAR_SPACE_LOW_M = 1.0  # BMA-O cl. 55: building up to 15 m, clear space all round
CLEAR_SPACE_TALL_M = 2.0  # BMA-O cl. 55: building over 15 m
CLEAR_SPACE_HEIGHT_M = 15.0

RESIDENTIAL_OPEN_SPACE_SHARE = 0.30  # BMA-O cl. 52(1); MR 33 cl. 6(1)
PARKING_M2_PER_SPACE_RULE = 120.0  # BMA-O cl. 84(16): large building
PARKING_UNIT_THRESHOLD_M2 = 60.0  # BMA-O cl. 83(3), 84(3)
EIA_UNITS = 80  # MNRE notification B.E. 2566, annex 4 item 31
EIA_USABLE_M2 = 4_000.0
MIN_FLOOR_TO_FLOOR_M = 2.6  # MR 55 cl. 22
CORNER_MAX_LENGTH_M = 60.0  # MR 55 cl. 45-46
PARKING_FLOOR_BOUNDARY_M = 3.0  # BMA-O cl. 95 (1), 96: open space beside a parking floor
PARKING_ACCESS_SPACES = 15  # BMA-O cl. 90
PARKING_ACCESS_ROAD_M = 6.0

# Planning assumptions (not law), surfaced to the user as provisional.
PARKING_GROSS_M2_PER_SPACE = 30.0
SURFACE_PARKING_M2_PER_SPACE = 25.0
SURFACE_PARKING_SHARE = 0.5  # share of non-planted open ground usable for cars
RESIDENTIAL_EFFICIENCY = 0.80


@dataclass(frozen=True)
class RoadSetback:
    metres: float  # from the road boundary (the plot edge facing the road)
    source: Source
    conditions: str
    calculation: str


def road_setback(width: float, *, tall: bool, high_rise: bool) -> RoadSetback:
    """Distance the building line must keep from the road boundary.

    ``tall`` = over 2 storeys or over 8 m (MR 55 cl. 41 para. 2; BMA-O cl. 50).
    The regulation measures from the road centreline for narrow roads; with the
    plot edge on the road boundary and a right-of-way W symmetric about its
    centreline, "X m from the centreline" is X - W/2 from the plot edge.
    """
    if high_rise:
        general = road_setback(width, tall=True, high_rise=False)
        m = max(HIGH_RISE_SETBACK_M, general.metres)
        return RoadSetback(
            m, mr33("4"),
            "High-rise (23 m or taller) or extra-large (10,000 m² or more) building",
            f"6.00 m from the public road for every part of the building, above and below "
            f"ground (general rule would give {general.metres:.2f} m) → {m:.2f} m",
        )
    if tall:
        if width < 10:
            m = max(6.0 - width / 2, 0.0)
            return RoadSetback(
                m, mr55("41 para. 2 (1)"),
                f"Building over 2 storeys or 8 m; road narrower than 10 m (W = {width:g} m)",
                f"6 m from the road centreline = 6 − W/2 = 6 − {width / 2:g} = {m:.2f} m "
                "from the road boundary",
            )
        if width <= 20:
            m = width / 10
            return RoadSetback(
                m, mr55("41 para. 2 (2)"),
                f"Building over 2 storeys or 8 m; road 10–20 m wide (W = {width:g} m)",
                f"W / 10 = {width:g} / 10 = {m:.2f} m from the road boundary",
            )
        return RoadSetback(
            2.0, mr55("41 para. 2 (3)"),
            f"Building over 2 storeys or 8 m; road wider than 20 m (W = {width:g} m)",
            "2 m from the road boundary",
        )
    if width < 6:
        m = max(3.0 - width / 2, 0.0)
        return RoadSetback(
            m, mr55("41 para. 1"),
            f"Building up to 2 storeys and 8 m; road narrower than 6 m (W = {width:g} m)",
            f"3 m from the road centreline = 3 − W/2 = 3 − {width / 2:g} = {m:.2f} m "
            "from the road boundary",
        )
    return RoadSetback(
        0.0, mr55("41 para. 1"),
        f"Building up to 2 storeys and 8 m; road 6 m or wider (W = {width:g} m)",
        "No road setback under clause 41",
    )


def clear_space(height: float) -> float:
    """BMA-O cl. 55: open space all round the building, on its own plot. This
    also binds on the road side, where it can exceed the clause 41 setback."""
    return CLEAR_SPACE_TALL_M if height > CLEAR_SPACE_HEIGHT_M else CLEAR_SPACE_LOW_M


def is_large_building(total_floor_area: float, height: float) -> bool:
    return total_floor_area > LARGE_M2 or (
        height >= LARGE_ALT_HEIGHT_M and total_floor_area > LARGE_ALT_M2
    )


def parking_required(total_floor_area: float, height: float, units: int, avg_unit_m2: float
                     ) -> tuple[int, str]:
    """BMA-O cl. 83-85 (same numbers as MR 7): the greater of one space per unit
    of 60 m2 or more, and one per 120 m2 of floor area for a large building."""
    per_unit = units if avg_unit_m2 >= PARKING_UNIT_THRESHOLD_M2 else 0
    per_area = (
        math.ceil(total_floor_area / PARKING_M2_PER_SPACE_RULE)
        if is_large_building(total_floor_area, height)
        else 0
    )
    n = max(per_unit, per_area)
    area_part = (
        f"ceil({total_floor_area:,.0f} / 120) = {per_area}" if per_area
        else "not a large building = 0"
    )
    calc = f"max(units of 60 m² or more = {per_unit}, {area_part}) = {n}"
    return n, calc


def open_space_required(plot_area: float, total_floor_area: float, osr_pct: float) -> float:
    """max(30 % of the plot, OSR x floor area). The plan's OSR is a share of the
    floor area built and may not fall below the building-control minimum."""
    return max(RESIDENTIAL_OPEN_SPACE_SHARE * plot_area, osr_pct / 100.0 * total_floor_area)


@dataclass(frozen=True)
class RoadHeightBasis:
    both: bool  # True: every public road's 2:1 limit applies
    reason: str


def road_height_basis(relation: str, *, wider_m: float, narrower_m: float,
                      extent_along_narrower_m: float, extent_along_wider_m: float,
                      separation_m: float) -> RoadHeightBasis:
    """MR 55 cl. 44-46. Clause 44 limits each point by the nearest public road.
    Clauses 45 (through plot) and 46 (corner plot) let the wider of two unequal
    roads govern the whole building, within 60 m limits. Where they do not
    apply the tool uses both roads' limits, which is never looser than cl. 44.
    """
    lim = CORNER_MAX_LENGTH_M
    if abs(wider_m - narrower_m) < 1e-9:
        return RoadHeightBasis(True, (
            f"the two roads are the same width ({wider_m:g} m); clauses 45-46 cover roads "
            "of unequal width, so each road limits the height"))
    if relation == "through":
        if separation_m > lim + 1e-6:
            return RoadHeightBasis(True, (
                f"the two roads are {separation_m:.1f} m apart, more than the {lim:g} m "
                "within which the wider road may govern a through plot (cl. 45)"))
        if extent_along_wider_m > lim + 1e-6:
            return RoadHeightBasis(True, (
                f"{extent_along_wider_m:.1f} m along the wider road, more than the "
                f"{lim:g} m within which it may govern a through plot (cl. 45)"))
        return RoadHeightBasis(False, (
            f"through plot: roads {separation_m:.1f} m apart and {extent_along_wider_m:.1f} m "
            f"along the wider road, both within {lim:g} m (cl. 45)"))
    if extent_along_narrower_m > lim + 1e-6:
        return RoadHeightBasis(True, (
            f"{extent_along_narrower_m:.1f} m along the narrower road, more than the "
            f"{lim:g} m within which the wider road may govern a corner plot (cl. 46)"))
    return RoadHeightBasis(False, (
        f"corner plot: {extent_along_narrower_m:.1f} m along the narrower road, within "
        f"{lim:g} m (cl. 46)"))
