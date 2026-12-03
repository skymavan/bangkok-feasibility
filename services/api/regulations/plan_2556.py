"""Bangkok Comprehensive Plan B.E. 2556 (2013), in force as of December 2026.

Data only. Every number here was read in the regulation text (ASA-hosted copy
of the Royal Gazette text) by the research in docs/research/01-zoning-plan.md.
Rules are keyed by plan version so the 4th revision (expected late 2027, zones
renumbered) can be added as a second table without touching the engine.

Verification scope: the tool is built and checked end to end for ย.4. The other
zones use the same engine with values from the same text, but their example
locations and rule interactions were not individually reviewed, so they are
marked provisional.
"""

from __future__ import annotations

from dataclasses import dataclass

PLAN_VERSION = "2556"
PLAN_NAME = "Bangkok Comprehensive Plan B.E. 2556 (2013)"
PLAN_URL = "https://download.asa.or.th/03media/04law/cpa/mr56-bma.pdf"

VERIFIED_ZONES = ("ย.4",)


@dataclass(frozen=True)
class UseTier:
    """Multi-unit residential allowed up to ``max_gfa_m2`` (None = no cap) when
    the plot is on a road of at least ``min_road_m`` (0 = unconditional) or, if
    ``station_alternative``, within 500 m of a mass-transit station."""

    max_gfa_m2: float | None
    min_road_m: float
    station_alternative: bool = False


@dataclass(frozen=True)
class ZoneRules:
    code: str
    clause: int
    name_en: str
    name_th: str
    colour: str
    far: float
    osr_pct: float
    plan_height_cap_m: float | None
    condo_tiers: tuple[UseTier, ...]  # ascending by max_gfa; empty = prohibited
    condo_clause: str


_LOW = ("Low-density residential", "ที่ดินประเภทที่อยู่อาศัยหนาแน่นน้อย", "#f5e05a")
_MED = ("Medium-density residential", "ที่ดินประเภทที่อยู่อาศัยหนาแน่นปานกลาง", "#f29e3c")
_HIGH = ("High-density residential", "ที่ดินประเภทที่อยู่อาศัยหนาแน่นมาก", "#a8683a")
_COM = ("Commercial", "ที่ดินประเภทพาณิชยกรรม", "#e0453a")

_ANY = (UseTier(None, 0),)


def _z(code, clause, cat, far, osr, tiers, condo_clause, cap=None) -> ZoneRules:
    return ZoneRules(code, clause, cat[0], cat[1], cat[2], far, osr, cap, tiers, condo_clause)


ZONES: dict[str, ZoneRules] = {
    z.code: z
    for z in (
        _z("ย.1", 8, _LOW, 1.0, 40.0, (), "8 (12)", cap=12.0),
        _z("ย.2", 9, _LOW, 1.5, 20.0, (UseTier(1_000, 16),), "9 (12)(ค)", cap=12.0),
        _z("ย.3", 10, _LOW, 2.5, 12.5,
           (UseTier(1_000, 0), UseTier(10_000, 30, True)), "10 (11)"),
        _z("ย.4", 11, _LOW, 3.0, 10.0,
           (UseTier(2_000, 0), UseTier(10_000, 10, True)), "11 (11)"),
        _z("ย.5", 12, _MED, 4.0, 7.5,
           (UseTier(10_000, 0), UseTier(None, 30, True)), "12 (11)"),
        _z("ย.6", 13, _MED, 4.5, 6.5,
           (UseTier(10_000, 0), UseTier(None, 30, True)), "13 (11)"),
        _z("ย.7", 14, _MED, 5.0, 6.0,
           (UseTier(10_000, 0), UseTier(None, 30, True)), "14 (11)"),
        _z("ย.8", 15, _HIGH, 6.0, 5.0, _ANY, "15"),
        _z("ย.9", 16, _HIGH, 7.0, 4.5, _ANY, "16"),
        _z("ย.10", 17, _HIGH, 8.0, 4.0, _ANY, "17"),
        _z("พ.1", 18, _COM, 5.0, 6.0, (UseTier(5_000, 0),), "18 (9)"),
        _z("พ.2", 19, _COM, 6.0, 5.0,
           (UseTier(5_000, 0), UseTier(10_000, 16, True), UseTier(None, 30, True)), "19 (9)"),
        _z("พ.3", 20, _COM, 7.0, 4.5,
           (UseTier(5_000, 0), UseTier(10_000, 16, True), UseTier(None, 30, True)), "20 (9)"),
        _z("พ.4", 21, _COM, 8.0, 4.0, _ANY, "21"),
        _z("พ.5", 22, _COM, 10.0, 3.0, _ANY, "22"),
    )
}


@dataclass(frozen=True)
class RoadTier:
    """Clause 36 (as corrected by the 9 Oct 2013 erratum): what "located on a
    public road of right-of-way >= X" requires of the plot."""

    min_road_m: float
    min_frontage_m: float
    max_depth_m: float
    connects_to_m: tuple[float, float]
    item: str


CLAUSE_36: tuple[RoadTier, ...] = (
    RoadTier(10, 12, 200, (10, 8), "36 (1)"),
    RoadTier(12, 12, 200, (12, 8), "36 (2)"),
    RoadTier(16, 16, 300, (16, 12), "36 (3)"),
    RoadTier(30, 30, 500, (30, 16), "36 (4)"),
)


def road_tier(min_road_m: float) -> RoadTier:
    for t in CLAUSE_36:
        if t.min_road_m >= min_road_m:
            return t
    return CLAUSE_36[-1]


STATION_RADIUS_M = 500.0  # clause 37, measured from the platform boundary
PERMEABLE_SHARE_OF_OPEN_SPACE = 0.5  # every zone clause, paragraph three (2)
FAR_BONUS_CAP = 0.20  # clause 57 (not applied by the tool; reported only)
