import type { Bill, BillStatus, Check, PlannedTrip, Village } from "./types";

export type Urgency = "day" | "three" | "stocked";

export const urgency = (hoursLeft: number): Urgency =>
  hoursLeft < 24 ? "day" : hoursLeft < 72 ? "three" : "stocked";

export const URGENCY: Record<Urgency, { label: string; colour: string; text: string; tint: string }> = {
  day: { label: "Dry within a day", colour: "var(--color-madder-600)", text: "text-madder-600", tint: "bg-madder-50" },
  three: { label: "Dry within 3 days", colour: "var(--color-stone-400)", text: "text-stone-800", tint: "bg-stone-50" },
  stocked: { label: "More than 3 days", colour: "var(--color-water-600)", text: "text-water-700", tint: "bg-water-50" },
};

export const STATUS: Record<BillStatus, { label: string; title: string; text: string; tint: string }> = {
  waiting: { label: "Waiting", title: "Waiting for the village", text: "text-stone-800", tint: "bg-stone-50" },
  held: { label: "Held for a check", title: "Held for a check", text: "text-madder-600", tint: "bg-madder-50" },
  cleared: { label: "Cleared", title: "Cleared for payment", text: "text-water-700", tint: "bg-water-50" },
};

/** Village totals with no Census 2011 match (backend/data/census.json). */
export const ASSUMED_PEOPLE = new Set(["lodurva", "joga"]);

export const MAX_CALLS = 3;

/** One line on where the calls for a bill stand. The status itself always comes from the service. */
export function callSummary(b: Pick<Bill, "answers" | "missed_calls">): string {
  const yes = b.answers.some((a) => a.arrived === "yes");
  const no = b.answers.some((a) => a.arrived === "no");
  if (yes && no) return "Two residents disagree. You decide.";
  if (!b.answers.length && b.missed_calls >= MAX_CALLS) return "Nobody reached in 3 calls. You decide.";
  if (!b.answers.length) {
    return b.missed_calls ? `No answer yet, ${b.missed_calls} of ${MAX_CALLS} calls tried` : "Not called yet";
  }
  return `${b.answers.length} answered${b.missed_calls ? `, ${b.missed_calls} missed` : ""}`;
}

/** Still waiting and no further call is on offer: only the engineer can move it. */
export const needsEngineer = (b: Pick<Bill, "status" | "another_call">) => b.status === "waiting" && !b.another_call;

export const soonestDry = (villages: Village[]) => [...villages].sort((a, b) => a.hours_left - b.hours_left);

/** Failed checks first, then unknown, then passed, so the reason is in view. */
export const byTrouble = (checks: Check[]) => {
  const rank = { fail: 0, note: 1, unknown: 2, pass: 3 };
  return [...checks].sort((a, b) => rank[shownAs(a)] - rank[shownAs(b)]);
};

/** The well total (C5) covers many trips and never holds a bill by itself, so its failure is only a note. */
export const shownAs = (c: Check) => (c.code === "C5" && c.result === "fail" ? "note" : c.result);

export function tally(checks: Check[]) {
  const n = { pass: 0, fail: 0, note: 0, unknown: 0 };
  for (const c of checks) n[shownAs(c)] += 1;
  return n;
}

/** Trips grouped by the day they leave, in order. */
export function byDay(trips: PlannedTrip[]): { day: number; trips: PlannedTrip[] }[] {
  const groups = new Map<number, PlannedTrip[]>();
  for (const t of [...trips].sort((a, b) => a.depart_h - b.depart_h)) {
    const d = Math.floor(t.depart_h / 24);
    groups.set(d, [...(groups.get(d) ?? []), t]);
  }
  return [...groups].map(([d, list]) => ({ day: d, trips: list }));
}

/** When the tanker is back from a trip: it empties for 25 minutes and drives home. */
export const backAt = (t: PlannedTrip) => t.arrive_h + 25 / 60 + t.route.minutes / 60;

export const litres = (n: number) => `${Math.round(n).toLocaleString("en-IN")} L`;
/** Half a rupee rounds down, as in the README. Adding 0 turns minus zero into zero. */
export const rupees = (n: number) => `₹${(Math.ceil(n - 0.5) + 0).toLocaleString("en-IN")}`;
