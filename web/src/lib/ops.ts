import type { ConsoleState, Level, OpsEvent, Recommendation, Source, State } from "./types";
import { clock, day, isoAt } from "./time";

/** Wells keep their colour on every chart. All three are also named wherever they appear. */
export const WELL_COLOUR: Record<string, string> = { biramsar: "#2c4a9e", moolsagar: "#0f7c86", kuchhri: "#b9811f" };

export const SOURCE: Record<Source, string> = {
  sensor: "Level sensor",
  field: "Field report",
  resident: "Resident call",
  delivery: "Delivery record",
};

export const LEVEL: Record<Level, string> = {
  L1: "Console suggests, engineer acts",
  L2: "Console acts alone and says so",
  L3: "Engineer must decide",
};

export const KIND: Record<Recommendation["kind"], string> = {
  dispatch: "Send water",
  replan: "New plan",
  ask: "Ask the village",
  payment: "Payment",
  check: "Second reading",
};

/** The state with its operations layer, or null while it loads. */
export const withOps = (s: State | null): ConsoleState | null => (s && "ops" in s ? (s as ConsoleState) : null);

export const names = (s: State) => ({
  village: (id: string) => s.villages.find((v) => v.id === id)?.name ?? id,
  well: (id: string) => s.wells.find((w) => w.id === id)?.name ?? id,
});

/** 1,83,352 becomes 183 kL: short enough for a tile, and litres stay in the detail. */
export const kl = (l: number) => `${(l / 1000).toLocaleString("en-IN", { maximumFractionDigits: l < 10_000 ? 1 : 0 })} kL`;
export const pct = (x: number) => `${Math.round(100 * x)}%`;
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;

/** "Today 17:25" or "31 May 06:25". */
export function when(state: Pick<State, "day0" | "now_h">, h: number) {
  const iso = isoAt(state.day0, h);
  const gap = Math.floor(h / 24) - Math.floor(state.now_h / 24);
  return `${gap === 0 ? "Today" : gap === 1 ? "Tomorrow" : day(iso)} ${clock(iso)}`;
}

/** The same, for the middle of a sentence. */
export const whenIn = (state: Pick<State, "day0" | "now_h">, h: number) => when(state, h).replace(/^T/, "t");

/** Runs of true values as [from, to) pairs. */
export function runs(flags: boolean[]) {
  const out: [number, number][] = [];
  flags.forEach((on, i) => {
    if (!on) return;
    const last = out[out.length - 1];
    if (last && last[1] === i) last[1] = i + 1;
    else out.push([i, i + 1]);
  });
  return out;
}

export const openEvents = (events: OpsEvent[]) => events.filter((e) => e.status === "open");

/** Light to dark in one hue, for a chance from 0 to 1. */
export function heat(p: number): string {
  const steps = ["#f3f5f8", "#fae9e8", "#f3cfcf", "#e6a9ab", "#d37d81", "#b9484f", "#8f2229"];
  return p < 0.03 ? steps[0] : steps[Math.min(6, 1 + Math.floor(p * 5.999))];
}
export const HEAT_KEY = [0, 0.1, 0.3, 0.5, 0.7, 0.9, 1];

/** "today", "tomorrow" or "31 May", for the middle of a sentence. */
export const dayName = (state: Pick<State, "day0" | "now_h">, d: number) => whenIn(state, d * 24).replace(" 00:00", "");
