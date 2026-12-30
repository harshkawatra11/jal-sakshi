import type { ConsoleState, Recommendation } from "./types";

/**
 * What the screen shows between the press and the service's answer: the trips count as approved and the request
 * leaves the list. Forecast figures stay as they are until the service has worked out the new ones.
 */
export function approved(s: ConsoleState, recs: Pick<Recommendation, "id" | "trip_ids">[]): ConsoleState {
  const gone = new Set(recs.map((r) => r.id));
  const trips = new Set(recs.flatMap((r) => r.trip_ids));
  return {
    ...s,
    planned: s.planned.map((t) => (trips.has(t.id) ? { ...t, approved: true } : t)),
    ops: {
      ...s.ops,
      status: Object.fromEntries(Object.entries(s.ops.status).map(([id, was]) => [id, trips.has(id) && was === "proposed" ? "approved" : was])) as typeof s.ops.status,
      recs: s.ops.recs.filter((r) => !gone.has(r.id)),
    },
  };
}

/** The same for the whole plan. The service already sent what the district looks like with every trip approved. */
export function planApproved(s: ConsoleState): ConsoleState {
  if (s.ops.proposal) return s;
  const open = s.planned.filter((t) => !t.approved).map((t) => t.id);
  const next = approved(s, [{ id: "", trip_ids: open }]);
  const { curve, unmet_72h_l: unmet } = s.ops;
  return {
    ...next,
    ops: { ...next.ops, recs: next.ops.recs.filter((r) => r.kind !== "dispatch"), curve: { ...curve, approved: curve.planned }, unmet_72h_l: { ...unmet, approved: unmet.planned } },
  };
}
