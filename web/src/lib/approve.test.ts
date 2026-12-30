import { expect, it } from "vitest";
import { approved, planApproved } from "./approve";
import opening from "./captured/opening.json";
import type { ConsoleState } from "./types";

const state = opening as unknown as ConsoleState;
const rec = state.ops.recs.find((r) => r.kind === "dispatch")!;

it("shows one approval at once and changes nothing else", () => {
  const before = JSON.stringify(state);
  const next = approved(state, [rec]);
  expect(next.planned.filter((t) => t.approved).map((t) => t.id).sort()).toEqual([...rec.trip_ids].sort());
  expect(next.ops.recs).toHaveLength(state.ops.recs.length - 1);
  expect(rec.trip_ids.every((id) => next.ops.status[id] === "approved")).toBe(true);
  expect(next.ops.unmet_72h_l).toEqual(state.ops.unmet_72h_l);
  expect(JSON.stringify(state)).toBe(before);
});

it("shows the whole plan approved, with the figures the service gave for it", () => {
  const next = planApproved(state);
  expect(next.planned.every((t) => t.approved)).toBe(true);
  expect(next.ops.recs.some((r) => r.kind === "dispatch")).toBe(false);
  expect(next.ops.unmet_72h_l.approved).toBe(state.ops.unmet_72h_l.planned);
});
