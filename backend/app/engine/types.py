"""Shapes shared by every module. Fields named true_l and truth are the simulator's answer key."""
from dataclasses import asdict, dataclass, field
from typing import Any, Literal

Verdict = Literal["pay", "hold", "call"]
SECRET = frozenset({"true_l", "truth"})


@dataclass
class Village:
    id: str
    name: str
    name_hi: str
    lat: float
    lon: float
    people: int
    animals: int
    capacity_l: float
    level_l: float  # our estimate
    level_sd: float
    true_l: float  # simulator only
    contacts: list[str] = field(default_factory=list)  # masked, for example "98xxxxxx12"
    local_share: float = 0.0  # simulated: share of demand met by pipe or local source, not by tanker
    learned: float = 1.0  # correction to daily use, learned from readings
    learned_sd: float = 0.04
    used_l: float = 0.0  # expected use since the last reading, before the learned correction
    surge: float = 1.0  # a rise in demand an engineer has reported


@dataclass
class Well:
    id: str
    name: str
    lat: float
    lon: float
    safe_l_day: float
    pumped_l: float = 0.0  # meter reading today
    power: bool = True  # off means nothing can be planned from this well


@dataclass
class Tanker:
    id: str
    reg: str
    litres: float
    vehicle_class: str = "tanker"


@dataclass
class Route:
    minutes: float
    km: float
    max_risk: float
    path: list[tuple[float, float]]


@dataclass
class PlannedTrip:
    id: str
    well_id: str
    village_id: str
    tanker_id: str
    depart_h: float
    arrive_h: float
    litres: float
    route: Route
    reason: str
    approved: bool = False
    first_depart_h: float | None = None  # as first planned, so planned and actual can be compared
    late_min: float = 0.0
    version: int = 1  # the plan version that made this trip


@dataclass
class Answer:
    arrived: Literal["yes", "no", "unsure"]
    fill: Literal["full", "half", "little", "unknown"] = "unknown"
    clean: Literal["yes", "no", "unknown"] = "unknown"
    confidence: float = 1.0
    transcript: str = ""
    contact: str = ""


@dataclass
class Bill:
    id: str
    reg: str
    vehicle_class: str
    well_id: str
    village_id: str
    start_h: float
    end_h: float
    litres: float
    rupees: float
    answer: Answer | None = None  # latest completed answer
    truth: str = "honest"  # simulator only
    answers: list[Answer] = field(default_factory=list)
    missed_calls: int = 0


@dataclass
class Check:
    code: str
    label: str
    result: Literal["pass", "fail", "unknown"]
    detail: str  # one plain sentence with numbers


def _clean(value: Any) -> Any:
    if isinstance(value, dict):
        return {k: _clean(v) for k, v in value.items() if k not in SECRET}
    if isinstance(value, list | tuple):
        return [_clean(v) for v in value]
    return value


def public(obj: Any) -> dict:
    """The only way an engine object may reach a client: the answer key is removed at every depth."""
    return _clean(asdict(obj))


def trip_row(trip: PlannedTrip) -> dict:
    """The same as public() for a planned trip, which holds no secret. The road is shared, not copied: it has
    hundreds of points and there are over a hundred trips in every reply. Nobody may change it."""
    return vars(trip) | {"route": dict(vars(trip.route))}
