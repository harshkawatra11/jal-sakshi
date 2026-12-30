"""One frozen, versioned picture of the district, and a short fingerprint of it."""
import hashlib
import json
from dataclasses import dataclass


@dataclass(frozen=True)
class DistrictState:
    version: int
    now_h: float
    plan_version: int
    villages: tuple
    wells: tuple
    trips: tuple
    bills: tuple
    down: tuple
    closed: tuple

    @classmethod
    def of(cls, ops) -> "DistrictState":
        w = ops.world
        return cls(
            version=w.version,
            now_h=w.now_h,
            plan_version=w.plan_version,
            villages=tuple(
                (v.id, round(v.level_l, 3), round(v.level_sd, 3), round(v.learned, 6), round(v.surge, 4))
                for v in w.villages.values()
            ),
            wells=tuple((k, x.power, round(w.safe_l(k), 1), round(x.pumped_l, 1)) for k, x in w.wells.items()),
            trips=tuple(
                (t.id, t.well_id, t.village_id, t.tanker_id, round(t.depart_h, 4), t.approved, round(t.late_min, 2))
                for t in w.planned
            ),
            bills=tuple((b.id, w._status(b), len(b.answers), b.missed_calls) for b in w.bills),
            down=tuple(sorted((k, tuple(map(tuple, x))) for k, x in w.down.items())),
            closed=tuple(sorted(w.closed)),
        )

    def fingerprint(self) -> str:
        body = {k: v for k, v in self.__dict__.items()}
        return hashlib.sha256(json.dumps(body, sort_keys=True, default=list).encode()).hexdigest()[:16]
