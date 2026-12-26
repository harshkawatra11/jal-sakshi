"""Eight checks on a trip bill, then a verdict. A hold is a request to look, never a finding about anyone."""
from math import ceil, floor

from .plan import FILL_H, MARKED, UNLOAD_H, WINDY, clock
from .roads import CLOSE_AT
from .types import Bill, Check, Verdict

HARD = {"C1", "C2", "C3", "C4", "C6"}
FAR_FROM_ROAD_M = 1000
FAST_DRIVER = 0.8
METER_SLACK = 1.05
CONFIDENT = 0.7
FULL_LOAD_L = 5000
LEVEL_WINDOW_H = 6
BIG_LOAD = 0.4  # MODEL: a load this much of the tank must lift it above "little"
MAX_ATTEMPTS = 3
LABELS = {
    "C1": "Is it a tanker",
    "C2": "Can a road reach it",
    "C3": "Is the time possible",
    "C4": "One place at a time",
    "C5": "Did the well give it",
    "C6": "Was the road open",
    "C7": "What the village says",
    "C8": "Does the level fit",
}


def _check(code: str, result: str, detail: str) -> Check:
    return Check(code, LABELS[code], result, detail)


def c1(bill, all_bills, world) -> Check:
    if bill.vehicle_class == "tanker":
        return _check("C1", "pass", f"Registration {bill.reg} is recorded as a tanker.")
    return _check("C1", "fail", f"Registration {bill.reg} is recorded as a {bill.vehicle_class}, not a tanker.")


def c2(bill, all_bills, world) -> Check:
    name, well = world.village(bill.village_id).name, world.well_name(bill.well_id)
    gap = world.road_gap_m(bill.village_id)
    if gap > FAR_FROM_ROAD_M:
        return _check("C2", "fail", f"For {name}, the nearest mapped road is {gap / 1000:.1f} km away.")
    route = world.route(bill.well_id, bill.village_id)
    if route is None:
        return _check("C2", "fail", f"No mapped road joins {well} and {name}.")
    return _check("C2", "pass", f"A mapped road of {route.km:.0f} km joins {well} and {name}.")


def c3(bill, all_bills, world) -> Check:
    route = world.route(bill.well_id, bill.village_id)
    if route is None:
        return _check("C3", "unknown", "With no mapped road, the time needed cannot be worked out.")
    need = 2 * route.minutes + 60 * (FILL_H + UNLOAD_H)
    took = 60 * (bill.end_h - bill.start_h)
    text = f"The trip is recorded as {took:.0f} minutes; road, filling and unloading need about {need:.0f} minutes."
    return _check("C3", "fail" if took < FAST_DRIVER * need else "pass", text)


def c4(bill, all_bills, world) -> Check:
    for other in all_bills:
        if other.id != bill.id and other.reg == bill.reg and bill.start_h < other.end_h and other.start_h < bill.end_h:
            span = f"{clock(other.start_h)} to {clock(other.end_h)}"
            return _check("C4", "fail", f"{bill.reg} is also on bill {other.id} from {span}, so one record needs a look.")
    return _check("C4", "pass", f"{bill.reg} is on no other trip from {clock(bill.start_h)} to {clock(bill.end_h)}.")


def c6(bill, all_bills, world) -> Check:
    risks = [(h, world.risk_at(h)) for h in range(floor(bill.start_h), ceil(bill.end_h - 1e-9))]
    closed = next((h for h, r in risks if r is not None and r >= CLOSE_AT), None)
    if closed is not None:
        cause = MARKED if world.warned(closed) else WINDY
        return _check("C6", "fail", f"The trip claims {clock(closed)}, inside {cause}, when unpaved roads are closed.")
    if any(r is None for _, r in risks):
        return _check("C6", "unknown", "There is no weather record for these hours.")
    span = f"{clock(bill.start_h)} to {clock(bill.end_h)}"
    return _check("C6", "pass", f"No road closure was in force from {span}.")


PAPER = (c1, c2, c3, c4, c6)


def _fails_on_paper(bill, all_bills, world) -> bool:
    return any(check(bill, all_bills, world).result == "fail" for check in PAPER)


def c5(bill, all_bills, world) -> Check:
    day = int(bill.start_h // 24)
    metered = world.metered_l(bill.well_id, day)
    well = world.well_name(bill.well_id)
    if metered is None:
        return _check("C5", "unknown", f"There is no meter reading for {well} for that day.")
    claimed = sum(
        b.litres
        for b in all_bills
        if b.well_id == bill.well_id
        and int(b.start_h // 24) == day
        and (b.id == bill.id or not _fails_on_paper(b, all_bills, world))
    )
    numbers = f"{claimed:,.0f} litres billed from {well} and {metered:,.0f} litres metered that day"
    if claimed > METER_SLACK * metered:
        # a group signal: it cannot say which trip is wrong, so it never holds a bill by itself
        text = f"{numbers}. The well total does not match, so the village answer decides this trip."
        return _check("C5", "fail", text)
    return _check("C5", "pass", f"{numbers}.")


def _answers(bill):
    return bill.answers or ([bill.answer] if bill.answer else [])


def _firm(bill) -> dict:
    """Latest clear yes or no from each contact."""
    return {a.contact: a for a in _answers(bill) if a.confidence >= CONFIDENT and a.arrived in ("yes", "no")}


def c7(bill, all_bills, world) -> Check:
    firm = _firm(bill)
    said = {a.arrived for a in firm.values()}
    attempts = len(_answers(bill)) + bill.missed_calls
    who = ", ".join(c for c in firm if c) or "the village"
    if said == {"yes", "no"}:
        return _check("C7", "unknown", "Two residents gave different answers, so an engineer looks.")
    if said == {"no"}:
        return _check("C7", "fail", f"A resident ({who}) said no tanker came.")
    if said == {"yes"}:
        return _check("C7", "pass", f"A resident ({who}) said the tanker came.")
    if attempts >= MAX_ATTEMPTS:
        if not _answers(bill):
            return _check("C7", "unknown", f"Nobody could be reached in {attempts} calls. An engineer decides.")
        return _check("C7", "unknown", f"{attempts} calls gave no clear answer. An engineer decides.")
    if _answers(bill):
        return _check("C7", "unknown", "The answer was not clear, so another call is needed.")
    if bill.missed_calls:
        return _check("C7", "unknown", f"Calls unanswered so far: {bill.missed_calls}. Another contact is tried.")
    return _check("C7", "unknown", "No resident has confirmed this trip yet.")


def c8(bill, all_bills, world) -> Check:
    share = bill.litres / world.village(bill.village_id).capacity_l
    if share < BIG_LOAD:
        text = f"One load is {100 * share:.0f} percent of this tank, so the level cannot settle it."
        return _check("C8", "unknown", text)
    heard = [
        (i, a)
        for i, a in enumerate(_answers(bill))
        if a.arrived == "yes" and a.confidence >= CONFIDENT and a.fill != "unknown"
    ]
    if not heard:
        return _check("C8", "unknown", "No resident has described the water level.")
    for i, a in heard:
        since = world.heard_h(bill, i) - bill.end_h
        if a.fill == "little" and bill.litres >= FULL_LOAD_L and since <= LEVEL_WINDOW_H:
            text = f"A resident reports little water {max(since, 0):.0f} hours after a load of {bill.litres:,.0f} litres."
            return _check("C8", "fail", text)
    return _check("C8", "pass", f"The reported level ({heard[-1][1].fill}) fits the load.")


def run_checks(bill: Bill, all_bills: list[Bill], world) -> list[Check]:
    """All eight in order. world gives village, well_name, road_gap_m, route, risk_at, warned, metered_l, heard_h."""
    return [check(bill, all_bills, world) for check in (c1, c2, c3, c4, c5, c6, c7, c8)]


def verdict(checks: list[Check]) -> tuple[Verdict, str]:
    by = {c.code: c for c in checks}
    for c in checks:
        if c.code in HARD and c.result == "fail":
            return "hold", c.detail
    if by["C7"].result == "fail":
        return "hold", by["C7"].detail
    if by["C7"].result == "unknown":
        return "call", by["C7"].detail
    if by["C8"].result == "fail":
        return "hold", by["C8"].detail
    return "pay", "The record is possible and a resident confirmed it."
