"use client";

import { useConsole } from "@/components/shell/Session";
import { useTip } from "@/components/ui/Tip";
import { names, runs, WELL_COLOUR, when } from "@/lib/ops";
import { backAt } from "@/lib/status";
import { CLOSE_AT, marked } from "@/lib/storm";
import { clock, day, isoAt } from "@/lib/time";
import type { ConsoleState, Proposal } from "@/lib/types";
import { useSize } from "@/lib/useSize";

const LEFT = 30;
const FILL = 25 / 60;
const [DAY_START, DAY_END] = [5, 20];

interface Bar {
  id: string;
  lane: number;
  from: number;
  to: number;
  was: number | null; // hours the start has slipped from its first plan
  well: string;
  approved: boolean;
  done: boolean;
  text: string;
  kind?: "lost" | "new" | "stays";
}

/** One row a tanker. With `actual`, the first plan is an outline and what happened is the fill. */
export function TankerChart({ state, from, hours, actual = false, proposal = null }: { state: ConsoleState; from: number; hours: number; actual?: boolean; proposal?: Proposal | null }) {
  const { trip, pickTrip, pickVillage } = useConsole();
  const [ref, { w, h }] = useSize();
  const { over, tip } = useTip();
  const n = names(state);
  const lanes = state.tankers.map((t) => t.id);
  const inner = w - LEFT - 6;
  const x = (t: number) => LEFT + ((Math.min(from + hours, Math.max(from, t)) - from) / hours) * inner;
  const lane = Math.max(8, (h - 18) / lanes.length);
  const first = Math.floor(state.now_h);
  const shut = runs(Array.from({ length: hours }, (_, i) => {
    const at = from + i;
    const risk = state.risk_by_hour[at - first] ?? 0;
    return risk >= CLOSE_AT || marked(at, state.warnings);
  }));
  const step = hours > 36 ? 12 : w > 0 && w < 520 ? 4 : 2;
  const ticks = Array.from({ length: hours + 1 }, (_, i) => from + i).filter((t) => t % step === 0);

  const broken = new Set([...(proposal?.broken.map((b) => b.trip_id) ?? []), ...(proposal?.changes.flatMap((c) => (c.before ? [c.before.trip_id] : [])) ?? [])]);
  const minutes = (village: string, well: string) => state.planned.find((t) => t.village_id === village && t.well_id === well)?.route.minutes;
  const fresh: Bar[] = (proposal?.changes ?? []).flatMap((c) =>
    c.after
      ? [
          {
            id: c.after.trip_id,
            lane: lanes.indexOf(c.after.tanker_id),
            from: c.after.depart_h - FILL,
            // Home again: the drive out, 25 minutes to empty, and the same drive back.
            to: c.after.arrive_h + FILL + (minutes(c.village_id, c.after.well_id) ?? 60 * (c.after.arrive_h - c.after.depart_h)) / 60,
            was: null,
            well: c.after.well_id,
            approved: true,
            done: false,
            kind: "new" as const,
            text: `New: ${c.after.tanker_id}, ${c.after.well} to ${c.village}. Leaves ${when(state, c.after.depart_h)}.`,
          },
        ]
      : [],
  );
  const bars: Bar[] = [
    ...state.planned.map((t) => ({
      kind: proposal ? (broken.has(t.id) ? ("lost" as const) : ("stays" as const)) : undefined,
      id: t.id,
      lane: lanes.indexOf(t.tanker_id),
      from: t.depart_h - FILL,
      to: backAt(t),
      was: t.first_depart_h !== undefined && t.depart_h - t.first_depart_h > 0.01 ? t.depart_h - t.first_depart_h : null,
      well: t.well_id,
      approved: t.approved,
      done: false,
      text: `${t.id}, ${t.tanker_id}: ${n.well(t.well_id)} to ${n.village(t.village_id)}. Leaves ${when(state, t.depart_h)}, there ${clock(isoAt(state.day0, t.arrive_h))}. ${t.approved ? (state.ops.status[t.id] ?? "approved") : "not approved"}.`,
    })),
    ...state.ops.outcomes.trips.rows
      .filter((d) => !state.planned.some((t) => t.id === d.id))
      .map((d) => ({
        id: d.id,
        lane: lanes.indexOf(d.tanker_id),
        from: d.start_h,
        to: d.back_h,
        was: d.depart_h - d.planned_h > 0.01 ? d.depart_h - d.planned_h : null,
        well: d.well_id,
        approved: true,
        done: true,
        text: `${d.id}, ${d.tanker_id}: ${n.well(d.well_id)} to ${n.village(d.village_id)}. Left ${when(state, d.depart_h)}, ${d.late_min > 0 ? `${d.late_min} minutes late` : "on time"}. Finished.`,
      })),
    ...fresh,
  ].filter((b) => b.to > from && b.from < from + hours && b.lane >= 0);

  return (
    <div ref={ref} className="min-h-0 flex-1">
      {w > 0 && h > 0 && (
        <svg width={w} height={h} role="group" aria-label={`${bars.length} trips on ${lanes.length} tankers`} className="block text-micro">
          <defs>
            <pattern id="shut" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="2" height="6" fill="#d9a441" opacity="0.55" />
            </pattern>
          </defs>
          {/* Night, when no tanker leaves. */}
          {Array.from({ length: Math.ceil(hours / 24) + 2 }, (_, i) => Math.floor(from / 24) + i - 1).map((d) => {
            const [a, b] = [x(d * 24 + DAY_END), x((d + 1) * 24 + DAY_START)];
            return b > a ? <rect key={d} x={a} y={0} width={b - a} height={h - 16} fill="#f3f5f8" opacity={0.7} /> : null;
          })}
          {shut.map(([a, b]) => (
            <rect key={a} x={x(from + a)} y={0} width={x(from + b) - x(from + a)} height={h - 16} fill="url(#shut)">
              <title>Unpaved roads closed by wind</title>
            </rect>
          ))}
          {lanes.map((id, i) => {
            const off = (state.ops.down[id] ?? []).filter(([a, b]) => b > from && a < from + hours);
            return (
              <g key={id}>
                <line x1={LEFT} x2={w - 6} y1={(i + 1) * lane} y2={(i + 1) * lane} stroke="#e2e6ed" />
                <text x={2} y={i * lane + lane / 2 + 4} fill={off.length ? "#a62b32" : "#182036"} fontWeight={500}>
                  {id}
                </text>
                {off.map(([a, b]) => (
                  <g key={a}>
                    <rect x={x(a)} y={i * lane + 1} width={x(b) - x(a)} height={lane - 2} fill="#fbeeee" stroke="#a62b32" strokeDasharray="3 3" />
                    <text x={x(a) + 6} y={i * lane + lane / 2 + 4} fill="#a62b32" fontWeight={500}>
                      Off the road
                    </text>
                  </g>
                ))}
              </g>
            );
          })}
          {ticks.map((t) => {
            const midnight = t % 24 === 0;
            return (
              <g key={t}>
                <line x1={x(t)} x2={x(t)} y1={0} y2={h - 16} stroke={midnight ? "#596378" : "#e2e6ed"} strokeDasharray={midnight ? "2 3" : undefined} />
                <text x={Math.min(w - 20, Math.max(LEFT + 10, x(t)))} y={h - 3} textAnchor="middle" fill="#596378" fontWeight={midnight ? 500 : 400}>
                  {midnight ? day(isoAt(state.day0, t)) : clock(isoAt(state.day0, t))}
                </text>
              </g>
            );
          })}
          {bars.map((b) => {
            const y = b.lane * lane + 2;
            const high = lane - 4;
            const colour = b.kind ? { lost: "#a62b32", new: "#2c4a9e", stays: "#d3dcf2" }[b.kind] : WELL_COLOUR[b.well];
            const on = trip === b.id;
            return (
              <g
                key={b.id}
                role="button"
                tabIndex={-1}
                aria-label={b.text}
                className="cursor-pointer"
                onClick={() => {
                  const t = state.planned.find((p) => p.id === b.id);
                  if (!t) return;
                  pickVillage(t.village_id);
                  pickTrip(on ? null : b.id);
                }}
                {...over(b.text)}
              >
                {actual && b.was !== null && (
                  <rect x={x(b.from - b.was)} y={y} width={Math.max(3, x(b.to - b.was) - x(b.from - b.was))} height={high} fill="none" stroke="#596378" strokeDasharray="3 2" />
                )}
                <rect
                  x={x(b.from) + 0.5}
                  y={actual ? y + high * 0.22 : y}
                  width={Math.max(3, x(b.to) - x(b.from) - 1.5)}
                  height={actual ? high * 0.56 : high}
                  rx={2}
                  fill={b.kind === "lost" ? "#fbeeee" : b.approved ? colour : "#ffffff"}
                  fillOpacity={b.done || !actual ? 1 : b.from <= state.now_h ? 1 : 0.45}
                  stroke={on ? "#182036" : colour}
                  strokeWidth={on ? 2.5 : 1}
                  strokeDasharray={b.approved && b.kind !== "lost" ? undefined : "3 2"}
                />
              </g>
            );
          })}
          {state.now_h >= from && state.now_h <= from + hours && (
            <g pointerEvents="none">
              <line x1={x(state.now_h)} x2={x(state.now_h)} y1={0} y2={h - 16} stroke="#a62b32" strokeWidth={2} />
              {hours <= 36 && (
                <text x={x(state.now_h) + 4} y={h - 20} fill="#a62b32" fontWeight={500}>
                  now
                </text>
              )}
            </g>
          )}
        </svg>
      )}
      {tip}
    </div>
  );
}
