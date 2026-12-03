"""Which road sets the 2:1 height limit (MR 55 cl. 44-46).

With one public road there is nothing to decide. With two, the wider road may
govern the whole building only under the 60 m conditions of clauses 45 and 46;
otherwise the tool applies both roads' limits. Measured on a geometry: the
buildable region when shaping the envelope, the building itself when checking
a concept.
"""

from __future__ import annotations

from dataclasses import dataclass

from shapely.geometry.base import BaseGeometry
from shapely.ops import unary_union

from geometry.shapes import extent_along, frontage_angle
from geometry.site import RoadFrontage, Site

from . import building_control as bc


@dataclass(frozen=True)
class HeightRoads:
    frontages: tuple[RoadFrontage, ...]  # the roads whose limit applies
    far_line: BaseGeometry | None  # their far-side boundaries
    relation: str | None  # corner | through | None (fewer than two public roads)
    both: bool
    reason: str
    extent_m: float | None  # the measured extent the 60 m test used
    separation_m: float | None  # distance between the roads (through plots)

    @property
    def indices(self) -> frozenset[int]:
        return frozenset(f.index for f in self.frontages)

    def describe(self) -> str:
        names = [f"road {f.index + 1} ({f.width:g} m)" for f in self.frontages]
        return " and ".join(names)


def height_roads(site: Site, geom: BaseGeometry) -> HeightRoads:
    public = site.public_frontages
    if not public:
        return HeightRoads((), None, None, False, "", None, None)
    wide = site.governing_frontage
    assert wide is not None
    if len(public) == 1:
        return HeightRoads((wide,), wide.far_line, None, False, "", None, None)
    narrow = next(f for f in public if f.index != wide.index)
    relation = site.two_road_relation()
    along_narrow = extent_along(geom, frontage_angle(narrow.line))
    along_wide = extent_along(geom, frontage_angle(wide.line))
    separation = site.road_separation_m() if relation == "through" else None
    basis = bc.road_height_basis(
        relation or "corner",
        wider_m=wide.width, narrower_m=narrow.width,
        extent_along_narrower_m=along_narrow, extent_along_wider_m=along_wide,
        separation_m=separation or 0.0,
    )
    roads = tuple(sorted((wide, narrow) if basis.both else (wide,), key=lambda f: f.index))
    return HeightRoads(
        frontages=roads,
        far_line=unary_union([f.far_line for f in roads]),
        relation=relation,
        both=basis.both,
        reason=basis.reason,
        extent_m=along_narrow if relation != "through" else along_wide,
        separation_m=separation,
    )
