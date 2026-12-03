"""Shared value objects passed between the regulatory engine, the concept
generator and the compliance validator."""

from __future__ import annotations

from dataclasses import dataclass, field

from core.schemas import AnalysisOptions, BuildingType
from geometry.envelope import EnvelopeGeometry, Tier
from geometry.site import Site

from .building_control import RoadSetback, open_space_required
from .plan_2556 import ZoneRules
from .roads import HeightRoads


@dataclass(frozen=True)
class ClassSpec:
    """One height class of building and the envelope rules it brings."""

    id: str  # low | mid | high
    label: str
    height_class: str
    min_height: float
    height_cap: float | None
    max_storeys: int | None
    tiers: tuple[Tier, ...]
    road_setbacks: tuple[RoadSetback, ...]  # ground tier, per frontage
    boundary_setback: float  # strictest tier
    gfa_limit: float  # limit on FAR-counted floor area
    total_limit: float  # limit on total floor area (use cap, class thresholds)
    available: bool
    reason: str | None = None
    high_rise: bool = False


@dataclass
class Context:
    site: Site
    building_type: BuildingType
    options: AnalysisOptions
    zone_code: str
    zone_rules: ZoneRules | None
    far: float
    osr_pct: float
    station_within: bool = False
    use_permitted: bool = True
    use_reason: str = ""
    use_cap: float = float("inf")
    use_cap_reason: str = ""
    far_gfa: float = 0.0
    max_gfa: float = 0.0
    binding: str = ""
    high_rise_allowed: bool = False
    high_rise_reason: str = ""
    overlays: list | None = None  # OverlayHit items; None = layer unavailable
    classes: dict[str, ClassSpec] = field(default_factory=dict)
    # Which road(s) limit the height, decided on the largest buildable region.
    height_roads: HeightRoads | None = None
    envelopes: dict[str, EnvelopeGeometry] = field(default_factory=dict)

    def open_space_required(self, total_floor_area: float) -> float:
        return open_space_required(self.site.area, total_floor_area, self.osr_pct)


MIN_PLATE_M2 = 30.0


def storey_tops(spec: ClassSpec, f2f: float, peak: float) -> list[float]:
    """Top elevations of the storeys that fit under the class height cap."""
    tops: list[float] = []
    k = 1
    while k <= 150:
        z = round(k * f2f, 6)
        if spec.height_cap is not None and z > spec.height_cap + 1e-9:
            break
        if spec.max_storeys is not None and k > spec.max_storeys:
            break
        if z > peak + 1e-6:
            break
        tops.append(z)
        k += 1
    return tops
