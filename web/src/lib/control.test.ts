import { describe, expect, it } from "vitest";
import captured from "./captured/storm.json";
import { placeLabels } from "./labels";
import { backAt, byDay, byTrouble, callSummary, needsEngineer, soonestDry, STATUS, urgency } from "./status";
import { marked } from "./storm";
import { ago, at, isoAt } from "./time";
import type { BillDetail, State } from "./types";
import { newer } from "./useSession";

// One reply captured from the service at the opening of the storm replay.
const state = captured.state as unknown as State;
const detail = captured.detail as unknown as BillDetail;

describe("replay time", () => {
  it("counts hours from 00:00 of day0, with minutes", () => {
    expect(at("2026-05-29", 17)).toBe("17:00, 29 May");
    expect(at("2026-05-29", 42)).toBe("18:00, 30 May");
    expect(isoAt("2026-05-29", 17 + 25 / 60)).toBe("2026-05-29T17:25");
    expect(isoAt(state.day0, state.now_h)).toBe(state.now);
    expect(ago(0.4)).toBe("just now");
    expect(ago(72)).toBe("3 days ago");
  });
  it("marks a warning from its first hour up to its last", () => {
    const window = [{ from_h: 42, to_h: 45 }];
    expect([41, 42, 44, 45].map((h) => marked(h, window))).toEqual([false, true, true, false]);
  });
});

describe("status words", () => {
  it("splits villages at 24 and 72 hours", () => {
    expect([urgency(23.9), urgency(24), urgency(71.9), urgency(72)]).toEqual(["day", "three", "three", "stocked"]);
  });
  it("never calls a held bill anything accusing", () => {
    expect(STATUS.held.title).toBe("Held for a check");
  });
  it("says where the calls stand", () => {
    expect(callSummary({ answers: [], missed_calls: 3 })).toBe("Nobody reached in 3 calls. You decide.");
    expect(needsEngineer({ status: "waiting", another_call: false })).toBe(true);
  });
  it("opens with Lanela soonest to run dry and its bill waiting on six passed checks", () => {
    expect(soonestDry(state.villages)[0].id).toBe("lanela");
    expect(detail.status).toBe("waiting");
    expect(detail.another_call).toBe(true);
    expect(detail.checks.filter((c) => c.result === "pass")).toHaveLength(6);
  });
  it("puts failed checks first, then unknown, then passed", () => {
    const sorted = byTrouble([
      { code: "a", label: "a", result: "pass", detail: "" },
      { code: "b", label: "b", result: "unknown", detail: "" },
      { code: "c", label: "c", result: "fail", detail: "" },
    ]);
    expect(sorted.map((c) => c.result)).toEqual(["fail", "unknown", "pass"]);
  });
});

describe("plan", () => {
  it("groups trips by the day they leave, earliest first", () => {
    const groups = byDay(state.planned);
    expect(groups.flatMap((g) => g.trips)).toHaveLength(state.planned.length);
    expect(groups[0].day).toBe(Math.floor(state.planned[0].depart_h / 24));
  });
  it("has the tanker back after it empties and drives home", () => {
    for (const t of state.planned) expect(backAt(t)).toBeGreaterThan(t.arrive_h);
  });
});

describe("polling", () => {
  const held = { version: 3 } as State;
  it("keeps the state on an unchanged or older reply", () => {
    expect(newer(held, { version: 3, changed: false })).toBe(held);
    expect(newer(held, { version: 2 } as State)).toBe(held);
    expect(newer(held, { version: 4 } as State)?.version).toBe(4);
  });
});

describe("map labels", () => {
  it("moves a second label aside and skips optional ones", () => {
    const sides = placeLabels(
      [
        { id: "a", x: 100, y: 100, w: 80, h: 20, must: true },
        { id: "b", x: 140, y: 100, w: 80, h: 20, must: true },
        { id: "c", x: 300, y: 300, w: 80, h: 20, must: false },
      ],
      { width: 600, height: 400 },
    );
    // b sits just right of a, so a's name goes left and b's goes right.
    expect(sides.get("a")).toBe("left");
    expect(sides.get("b")).toBe("right");
    expect(sides.has("c")).toBe(false);
  });
});
