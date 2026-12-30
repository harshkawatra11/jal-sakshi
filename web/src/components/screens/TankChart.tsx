"use client";

import { useState } from "react";
import { kl, when } from "@/lib/ops";
import { localX } from "@/lib/pointer";
import type { ConsoleState, VillageForecast } from "@/lib/types";
import { useSize } from "@/lib/useSize";

const GREY = "#6b7488";
const WATER = "#0f7c86";

/** One village's tank over three days: on approved trips only, and with the trips that wait for approval. */
export function TankChart({ state, data }: { state: ConsoleState; data: VillageForecast }) {
  const [ref, { w, h }] = useSize();
  const [hour, setHour] = useState<number | null>(null);
  const waits = data.arrivals.some((a) => !a.approved);
  const top = data.capacity_l;
  const [L, R, T, B] = [26, 8, 8, 18];
  const x = (i: number) => L + (i / 72) * (w - L - R);
  const y = (l: number) => T + (1 - l / top) * (h - T - B);
  const line = (v: number[]) => v.map((l, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(l).toFixed(1)}`).join("");
  const at = hour ?? 72;
  const low = data.approved.hours_to_reserve;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={ref} className="min-h-0 flex-1">
        {w > 0 && h > 30 && (
          <svg
            width={w}
            height={h}
            role="img"
            tabIndex={0}
            aria-label={`${data.name}, water in the tank for 72 hours. ${low === null ? "It stays above a day of reserve" : `It is below a day of reserve in ${Math.round(low)} hours`} on approved trips${waits ? `, and holds ${kl(data.planned.level[72])} after three days with the waiting loads` : ""}. Use the arrow keys to read an hour.`}
            className="block text-micro"
            onPointerMove={(e) => setHour(Math.max(0, Math.min(72, Math.round(((localX(e) - L) / (w - L - R)) * 72))))}
            onPointerLeave={() => setHour(null)}
            onKeyDown={(e) => {
              const step = e.key === "ArrowRight" ? 3 : e.key === "ArrowLeft" ? -3 : 0;
              if (!step) return;
              e.preventDefault();
              setHour(Math.max(0, Math.min(72, (hour ?? 0) + step)));
            }}
          >
            {[0, 0.5, 1].map((s) => (
              <g key={s}>
                <line x1={L} x2={w - R} y1={y(s * top)} y2={y(s * top)} stroke="#e2e6ed" />
                <text x={L - 5} y={y(s * top) + 4} textAnchor="end" fill="#596378">
                  {Math.round((s * top) / 1000)}
                </text>
              </g>
            ))}
            <rect x={L} y={y(data.reserve_l)} width={w - L - R} height={y(0) - y(data.reserve_l)} fill="#fbeeee" />
            <line x1={L} x2={w - R} y1={y(data.reserve_l)} y2={y(data.reserve_l)} stroke="#a62b32" strokeDasharray="4 3" />
            {waits && <path d={`${line(data.planned.level)}${data.approved.level.map((l, i) => [l, i] as const).reverse().map(([l, i]) => `L${x(i).toFixed(1)},${y(l).toFixed(1)}`).join("")}Z`} fill="#cde6e8" opacity={0.6} />}
            <path d={line(data.approved.level)} fill="none" stroke={waits ? GREY : WATER} strokeWidth={2} strokeLinejoin="round" />
            {waits && <path d={line(data.planned.level)} fill="none" stroke={WATER} strokeWidth={2.4} strokeLinejoin="round" />}
            {data.arrivals
              .filter((a) => a.arrive_h - data.now_h <= 72)
              .map((a) => (
                <path key={a.trip_id} d={`M${x(a.arrive_h - data.now_h).toFixed(1)},${y(0)}l-3.500,-6h7z`} fill={a.approved ? WATER : "#fff"} stroke={WATER}>
                  <title>{`${a.trip_id} brings ${kl(a.litres)}, ${when(state, a.arrive_h)}`}</title>
                </path>
              ))}
            {[0, 24, 48, 72].map((i) => (
              <text key={i} x={x(i)} y={h - 3} textAnchor={i === 0 ? "start" : i === 72 ? "end" : "middle"} fill="#596378">
                {i === 0 ? "Now" : `+${i} h`}
              </text>
            ))}
            {hour !== null && <line x1={x(at)} x2={x(at)} y1={T} y2={y(0)} stroke="#182036" pointerEvents="none" />}
            {[...(waits ? [[data.planned.level[at], WATER] as const] : []), [data.approved.level[at], waits ? GREY : WATER] as const].map(([l, c]) => (
              <circle key={c} cx={x(at)} cy={y(l)} r={3.5} fill={c} stroke="#fff" strokeWidth={1.5} pointerEvents="none" />
            ))}
          </svg>
        )}
      </div>
      <p className="flex flex-wrap gap-x-3 text-note" aria-live="polite">
        <span className="text-ink-500">{hour === null ? "In three days" : when(state, state.now_h + at)}</span>
        <span>
          <i aria-hidden="true" className="mr-1 inline-block size-2 rounded-full" style={{ background: waits ? GREY : WATER }} />
          {waits ? "Without" : "On approved trips"} <b className="font-medium">{kl(data.approved.level[at])}</b>
        </span>
        {waits && (
          <span>
            <i aria-hidden="true" className="mr-1 inline-block size-2 rounded-full bg-water-600" />
            With <b className="font-medium">{kl(data.planned.level[at])}</b>
          </span>
        )}
      </p>
    </div>
  );
}
