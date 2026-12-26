"""How many false bills each stage of checking catches, and how many honest ones it holds, on planted trips.

20 seeds of 250 trips each, 24 of them false in six equal kinds. Uses the product's own checks.
Writes the "checks" block of data/eval.json. Run: uv run python evals/eval_checks.py
"""
import json
import os
import sys
import time
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from contextlib import contextmanager
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.engine import checks
from app.engine.lab import COMPLETION, KINDS, WRONG, _call, _draw, _outcome, rupees
from app.engine.plan import FILL_H, UNLOAD_H
from app.engine.roads import CLOSE_AT
from app.engine.types import Bill
from app.engine.world import TANKER_L, World

EVAL = ROOT / "data" / "eval.json"
SEEDS = list(range(101, 121))  # fresh after the rule change
OLD_SEEDS = list(range(1, 21))  # the first rules were measured on these
HARD = {"C1", "C2", "C3", "C4", "C6"}
CAUSES = ("held_paper", "held_no", "held_c8", "disputed", "unreached_open", "unreached_cleared")
TRIPS, PER_KIND = 250, 4
LYING = (0, 10, 20, 30)
# automated is the lower completion we should expect from a voice agent (ASSUMPTION)
SETTINGS = {"realistic": (COMPLETION, WRONG), "automated": (0.30, WRONG), "ideal": (1.0, 0.0)}
STAGES = {
    "paper": {"C1", "C4"},
    "road_and_time": {"C1", "C4", "C2", "C3", "C6"},
    "well_meter": {"C1", "C4", "C2", "C3", "C6", "C5"},
    "village_call": None,  # the whole verdict
}


@contextmanager
def _lock(path: Path):
    lock = path.with_suffix(".lock")
    deadline = time.monotonic() + 30
    while True:
        try:
            os.close(os.open(lock, os.O_CREAT | os.O_EXCL))
            break
        except FileExistsError:
            if time.monotonic() > deadline:
                raise
            time.sleep(0.05)
    try:
        yield
    finally:
        lock.unlink()


def headline(everything: dict) -> dict:
    """The few numbers the slides quote, copied from the blocks so they cannot drift."""
    lab, checked = everything["lab"], everything["checks"]
    stages = checked["stages"]
    # planned arms come from the whole-number planner that the live service runs, not the lab's faster relaxation
    arms = lab["cases"]["realistic"] | lab["cases"]["exact_allocator"]
    return {
        "date": date.today().isoformat(),
        "seeds": lab["seeds"],
        "village_days_out_of": 22 * lab["settings"]["days"],
        "village_days_dry": {arm: row["village_days_dry"] for arm, row in arms.items()},
        "recall_by_stage": {
            stage: {k: row[k] for k in ("recall", "recall_held", "false_hold_share")}
            for stage, row in stages["realistic"].items()
        },
        "perfect_paper_recall": {
            name: stages[setting]["village_call"]["recall_by_kind"]["no_water"]
            for name, setting in (("calls_0.48", "realistic"), ("calls_0.30", "automated"), ("ideal", "ideal"))
        },
        "honest_held": {
            "planted_trips": checked["honest"]["realistic"],
            "lab_share": arms["jal_sakshi"]["honest_held_share"],
        },
        "engineer_bills_per_day": arms["jal_sakshi"]["engineer_bills_per_day"],
        "note": "on a simulated district with planted trips",
    }


def save(key: str, block: dict) -> None:
    """Merge one block into eval.json. Safe when two evaluations finish together."""
    with _lock(EVAL):
        everything = json.loads(EVAL.read_text(encoding="utf-8")) if EVAL.exists() else {}
        everything[key] = block
        if "honest" in everything.get("checks", {}) and "old_seeds" in everything.get("lab", {}):
            everything["headline"] = headline(everything)
        part = EVAL.with_suffix(".part")
        part.write_text(json.dumps(everything, indent=1), encoding="utf-8")
        os.replace(part, EVAL)


class Record:
    """What the checks ask of a world, for a set of planted trips."""

    def __init__(self, world: World, meter: dict):
        self.w, self.meter = world, meter
        self.village, self.well_name, self.road_gap_m = world.village, world.well_name, world.road_gap_m
        self.route = world.route

    def risk_at(self, hour):
        return self.w._modelled_risk(hour)

    def warned(self, hour):
        return False

    def metered_l(self, well, day):
        return self.meter.get((well, day), 0.0)


def plant(seed: int):
    """250 claimed trips on the days before 29 May: honest ones fit the road, the tanker and the open hours."""
    world, rng = World(seed=seed), _draw(seed, "plant")
    near = {v: min(world.wells, key=lambda w: getattr(world.route(w, v), "minutes", 1e9)) for v in world.villages}

    def need(well, village):
        return FILL_H + UNLOAD_H + 2 * world.route(well, village).minutes / 60

    trips, day = [], -1
    while len(trips) < TRIPS:
        for tanker in world.tankers.values():
            start = day * 24 + 5 + rng.random()
            while len(trips) < TRIPS and start < day * 24 + 19:
                village = rng.choice(list(world.villages))
                end = start + need(near[village], village) * rng.uniform(0.9, 1.25)
                hours = range(int(start // 1), int(-(-end // 1)))
                if end <= day * 24 + 20 and all((world._modelled_risk(h) or 0) < CLOSE_AT for h in hours):
                    trips.append([tanker.reg, "tanker", near[village], village, start, end])
                    start = end + rng.uniform(0, 0.3)
                else:
                    start += 0.5
        day -= 1

    false = rng.sample(range(TRIPS), PER_KIND * len(KINDS))
    kinds = dict(zip(false, KINDS * PER_KIND, strict=True))
    for i, kind in kinds.items():
        reg, cls, well, village, start, end = trips[i]
        if kind == "wrong_vehicle":
            trips[i][:2] = f"RJ99 SM {i:04d}", rng.choice(("motorcycle", "car"))
        elif kind == "no_road":
            off = world.off_road.id
            trips[i][0], trips[i][3] = f"RJ99 GB {i:04d}", off
            trips[i][5] = start + need(well, off)
        elif kind == "too_fast":
            trips[i][5] = start + need(well, village) * rng.uniform(0.2, 0.7)
        elif kind == "overlapping":
            j = rng.choice([j for j in range(TRIPS) if j not in kinds])
            other = trips[j]
            begin = other[4] + (other[5] - other[4]) * rng.uniform(0.1, 0.6)
            trips[i][0], trips[i][4], trips[i][5] = other[0], begin, begin + need(well, village)

    bills, meter = [], Counter()
    for i, (reg, cls, well, village, start, end) in enumerate(trips):
        kind = kinds.get(i, "honest")
        km = world.route(well, village).km
        bills.append(Bill(f"B-{i:03d}", reg, cls, well, village, start, end, TANKER_L, rupees(km), truth=kind))
        if kind in ("honest", "no_water"):
            meter[well, int(start // 24)] += TANKER_L
    meter = {k: v * _draw(seed, "meter", *k).uniform(0.99, 1.01) for k, v in meter.items()}
    return world, bills, Record(world, meter)


def _ask(world, seed, bill, failed, completion, wrong, lying, second) -> str:
    """Where the whole verdict leaves a bill."""
    if failed & HARD:
        return "held_paper"
    village = world.village(bill.village_id)
    liars = {c for c in village.contacts if _draw(seed, "liar", village.id, c).random() < lying / 100}
    delivered = bill.truth == "honest"
    share = _draw(seed, "level", bill.id).uniform(0.0, 0.6) + (TANKER_L / village.capacity_l if delivered else 0)
    fresh = Bill(bill.id, bill.reg, "tanker", bill.well_id, bill.village_id, bill.start_h, bill.end_h, bill.litres,
                 bill.rupees)
    _call(fresh, village.contacts, delivered, min(1.0, share), (seed, bill.id), completion, wrong, liars, second)
    return _outcome(fresh, village, "C5" not in failed)


def one_seed(seed: int) -> Counter:
    world, bills, record = plant(seed)
    paper = (checks.c1, checks.c2, checks.c3, checks.c4, checks.c5, checks.c6)
    failed = {b.id: {c.code for c in (f(b, bills, record) for f in paper) if c.result == "fail"} for b in bills}
    out: Counter = Counter()

    def tally(where: tuple, bill, flagged: bool, held: bool):
        group = "honest" if bill.truth == "honest" else "false"
        out[(*where, group, "all")] += 1
        out[(*where, group, "flagged")] += flagged
        out[(*where, group, "held")] += held
        out[(*where, "kind", bill.truth, "all")] += 1
        out[(*where, "kind", bill.truth, "flagged")] += flagged

    for setting, (completion, wrong) in SETTINGS.items():
        for stage, codes in STAGES.items():
            if codes is None:
                continue
            for b in bills:
                # the well meter marks a bill for a look but does not hold it
                tally(("stage", setting, stage), b, bool(failed[b.id] & codes), bool(failed[b.id] & codes & HARD))
        for lying in LYING:
            for second in (True, False):
                for b in bills:
                    end = _ask(world, seed, b, failed[b.id], completion, wrong, lying, second)
                    flagged, held = end not in ("cleared", "engineer"), end.startswith("held")
                    tally(("lying", setting, second, lying), b, flagged, held)
                    if lying == 0 and second:
                        tally(("stage", setting, "village_call"), b, flagged, held)
                        if b.truth == "honest":
                            out["honest", setting, "unreached_cleared" if end == "engineer" else end] += 1
    return out


def _share(total: Counter, where: tuple, group: str, what: str = "flagged") -> float:
    return round(total[(*where, group, what)] / max(total[(*where, group, "all")], 1), 4)


def _row(total: Counter, where: tuple) -> dict:
    return {
        "recall": _share(total, where, "false"),
        "recall_held": _share(total, where, "false", "held"),
        "false_hold_share": _share(total, where, "honest"),
        "false_hold_share_held": _share(total, where, "honest", "held"),
        "recall_by_kind": {
            k: round(total[(*where, "kind", k, "flagged")] / max(total[(*where, "kind", k, "all")], 1), 4)
            for k in KINDS
        },
    }


def _tables(total: Counter) -> dict:
    honest = {}
    for s in SETTINGS:
        n = total["stage", s, "village_call", "honest", "all"]
        honest[s] = {c: round(total["honest", s, c] / n, 4) for c in CAUSES}
        honest[s]["not_paid"] = round(total["stage", s, "village_call", "honest", "flagged"] / n, 4)
    return {
        "stages": {s: {stage: _row(total, ("stage", s, stage)) for stage in STAGES} for s in SETTINGS},
        "honest": honest,
        "lying": {
            s: {
                name: {str(p): _row(total, ("lying", s, second, p)) for p in LYING}
                for name, second in (("with_second_call", True), ("without_second_call", False))
            }
            for s in SETTINGS
        },
    }


def main() -> None:
    started = time.perf_counter()
    with ProcessPoolExecutor(min(8, os.cpu_count() or 2)) as pool:
        total = sum(pool.map(one_seed, SEEDS), Counter())
        old = sum(pool.map(one_seed, OLD_SEEDS), Counter())
    block = {
        "date": date.today().isoformat(),
        "command": "uv run python evals/eval_checks.py",
        "seeds": SEEDS,
        "settings": {
            "trips_per_seed": TRIPS,
            "false_per_seed": PER_KIND * len(KINDS),
            "kinds": list(KINDS),
            "call_completion": {k: v[0] for k, v in SETTINGS.items()},
            "wrong_answers": {k: v[1] for k, v in SETTINGS.items()},
            "rules": "the well meter never holds a bill by itself; the level check needs a load of at least 40 "
            "percent of the tank; a second resident is asked only after a no",
            "flagged": "not cleared: held, disputed, or nobody reached with the well total short. At the well "
            "meter stage it means marked for a look, and recall_held counts holds only",
            "unreached": "cleared by an engineer when the paper checks pass and the well total matches",
            "honest": "share of honest trips by where they end; unreached_cleared is paid, the rest of not_paid "
            "is not",
            "level_heard": "an honest village tank holds 0 to 60 percent before the load (ASSUMPTION)",
            "note": "on simulated trips that we planted",
        },
        **_tables(total),
        "old_seeds": {"seeds": OLD_SEEDS, **_tables(old)},
        "run_seconds": round(time.perf_counter() - started, 1),
    }
    save("checks", block)
    for name, part in (("new seeds", block), ("old seeds", block["old_seeds"])):
        print("=====", name)
        for s in SETTINGS:
            for stage, row in part["stages"][s].items():
                print(s, stage, row["recall"], row["recall_held"], row["false_hold_share"],
                      row["recall_by_kind"]["no_water"], row["recall_by_kind"]["never_pumped"])
            print(s, "honest", part["honest"][s])
            for second, levels in part["lying"][s].items():
                print(s, second, {p: (r["recall"], r["false_hold_share"], r["recall_by_kind"]["no_water"])
                                  for p, r in levels.items()})
    print(block["run_seconds"], "s")


if __name__ == "__main__":
    main()
