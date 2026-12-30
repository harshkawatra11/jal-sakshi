"use client";

import { useWords } from "@/lib/useWords";
import { Warning as WarningIcon } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { CLOSE_AT, marked } from "@/lib/storm";
import { backAt } from "@/lib/status";
import { clock, day, isoAt } from "@/lib/time";
import type { State, Warning } from "@/lib/types";

const H = 108;
const PLOT_TOP = 16;
const PLOT_BOTTOM = 58;
const LANE_TOP = 64;
const LANE = 3.5;
const LEFT = 34;
const RIGHT = 8;

const runs = (flags: boolean[]) => {
  const out: [number, number][] = [];
  flags.forEach((on, i) => {
    if (!on) return;
    const last = out[out.length - 1];
    if (last && last[1] === i) last[1] = i + 1;
    else out.push([i, i + 1]);
  });
  return out;
};

/** The next 48 hours: gusts, closed hours, marked warnings, and the trips that fit between them. */
export function Strip({
  state,
  hover,
  busy,
  selectedTrip,
  onHover,
  onWarn,
  onClear,
  className = "",
}: {
  state: State | null;
  hover: number | null;
  busy: string | null;
  selectedTrip: string | null;
  onHover: (hour: number | null) => void;
  onWarn: (w: Warning) => void;
  onClear: () => void;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  // Hours from now, while the engineer is marking a window.
  const [draft, setDraft] = useState<{ from: number; to: number } | null>(null);
  const anchor = useRef<number | null>(null);
  useEffect(() => {
    if (!box.current) return;
    const watch = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);

  const { w } = useWords();
  // Index 0 of the series is the hour that "now" falls in.
  const first = Math.floor(state?.now_h ?? 0);
  const day0 = state?.day0 ?? "2026-05-29";
  const iso = (h: number) => isoAt(day0, first + h);
  const risk = state?.risk_by_hour ?? [];
  const gusts = state?.gust_by_hour;
  const inner = Math.max(0, width - LEFT - RIGHT);
  const x = (h: number) => LEFT + (h / 48) * inner;
  const top = Math.max(60, Math.ceil(Math.max(0, ...(gusts ?? [])) / 20) * 20);
  const values = gusts ?? risk;
  const max = gusts ? top : 1;
  const y = (v: number) => PLOT_BOTTOM - (v / max) * (PLOT_BOTTOM - PLOT_TOP);
  const line = values.map((v, i) => `${i ? "L" : "M"}${x(i + 0.5).toFixed(1)},${y(v).toFixed(1)}`).join("");

  const windows = state?.warnings ?? [];
  const windy = runs(risk.map((r) => r >= CLOSE_AT));
  const shown = draft
    ? [[draft.from, draft.to] as [number, number]]
    : windows.map((w) => [Math.max(0, w.from_h - first), Math.min(48, w.to_h - first)] as [number, number]);
  const warned = shown.filter(([a, b]) => b > a);

  const hourNow = ((first % 24) + 24) % 24;
  const ticks = Array.from({ length: 49 }, (_, i) => i).filter((i) => (hourNow + i) % 6 === 0);
  const label = (h: number) => `${clock(iso(h))}, ${day(iso(h))}`;

  const trips = (state?.planned ?? [])
    .map((t) => ({
      t,
      from: t.depart_h - first,
      to: backAt(t) - first,
      lane: Math.max(0, state!.tankers.findIndex((k) => k.id === t.tanker_id)),
    }))
    .filter((r) => r.to > 0 && r.from < 48);

  const hourAt = (e: React.PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    return Math.max(0, Math.min(47, Math.floor(((px - LEFT) / inner) * 48)));
  };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") return onHover(null);
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    onHover(Math.max(0, Math.min(47, (hover ?? 0) + step)));
  };

  const startDraft = () => {
    // An evening window at least half a day ahead, so there is still time to move trips.
    let from = (18 - hourNow + 24) % 24;
    if (from < 12) from += 24;
    setDraft({ from, to: from + 3 });
  };

  const readout =
    hover === null || risk[hover] === undefined
      ? null
      : `${label(hover)}${gusts ? `: gusts ${Math.round(gusts[hover])} km/h` : ""}, storm risk ${risk[hover].toFixed(2)}${
          marked(first + hover, windows) ? ", warning marked" : risk[hover] >= CLOSE_AT ? ", unpaved roads closed" : ""
        }`;

  return (
    <section aria-labelledby="strip-title" className={`panel relative min-w-0 rounded-md border border-line bg-white px-3 pt-1 ${className}`}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-ink-500">
        <h2 id="strip-title" className="text-[15px] font-bold text-indigo-900">
          {windy.length
            ? `Unpaved roads close for ${windy.reduce((n, [a, b]) => n + b - a, 0)} of the next 48 hours`
            : "All roads stay open for 48 hours"}
        </h2>
        <span className="flex items-center gap-1.5">
          <i className="h-0.5 w-4 bg-indigo-900" />
          {gusts ? "Wind gusts, km/h" : "Storm risk, 0 to 1 (MODEL)"}
        </span>
        <span className="flex items-center gap-1.5">
          <i className="h-2.5 w-4 bg-stone-400/50" />
          Unpaved roads closed
        </span>
        {warned.length > 0 && (
          <span className="flex items-center gap-1.5">
            <i className="h-2.5 w-4 border border-indigo-900 bg-[repeating-linear-gradient(135deg,#141e3c_0_1.5px,transparent_1.5px_4px)]" />
            Marked warning
          </span>
        )}
        <span className="flex items-center gap-1.5">
          <i className="h-1 w-4 bg-indigo-600" />
          Trip, one row per {w("tanker")}
        </span>
        <span className="ml-auto text-[13px] font-semibold text-indigo-900" aria-live="polite">
          {readout}
        </span>
        {windows.length > 0 && !draft && (
          <button type="button" className="btn btn-quiet !min-h-7" disabled={busy !== null} onClick={onClear}>
            Remove warnings
          </button>
        )}
        <button
          type="button"
          className="btn btn-quiet !min-h-7"
          aria-expanded={draft !== null}
          disabled={!state}
          onClick={() => (draft ? setDraft(null) : startDraft())}
        >
          <WarningIcon aria-hidden="true" weight="bold" />
          Mark a {w("storm")} warning
        </button>
      </div>

      {draft && (
        <form
          className="slide-in absolute bottom-full right-2 z-30 flex flex-wrap items-end gap-2 rounded-md border border-line bg-white p-3 shadow-lift"
          onSubmit={(e) => {
            e.preventDefault();
            onWarn({ from_h: first + draft.from, to_h: first + draft.to });
            setDraft(null);
          }}
          onKeyDown={(e) => e.key === "Escape" && setDraft(null)}
        >
          <p className="w-full text-sm">Drag across the chart, or pick the hours. Unpaved roads count as closed.</p>
          {(["from", "to"] as const).map((end) => (
            <label key={end} className="text-xs font-semibold">
              {end === "from" ? "Start" : "End"}
              <select
                autoFocus={end === "from"}
                value={draft[end]}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setDraft(
                    end === "from"
                      ? { from: v, to: Math.max(draft.to, v + 1) }
                      : { from: Math.min(draft.from, v - 1), to: v },
                  );
                }}
                className="mt-0.5 block min-h-9 rounded-md border border-line bg-white px-2 text-sm font-normal"
              >
                {Array.from({ length: 48 }, (_, i) => (end === "from" ? i : i + 1)).map((h) => (
                  <option key={h} value={h}>
                    {label(h)}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <button type="submit" className="btn btn-primary" disabled={busy !== null}>
            Mark window
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => setDraft(null)}>
            Cancel
          </button>
        </form>
      )}

      <div ref={box} style={{ height: H }}>
        {width > 0 && state && (
          <svg
            width={width}
            height={H}
            role="img"
            tabIndex={0}
            aria-label={`48 hour forecast. ${windy.reduce((n, [a, b]) => n + b - a, 0)} windy hours in the model, ${windows.length} marked warnings, ${trips.length} tanker trips. Use the arrow keys to read an hour.`}
            onPointerDown={(e) => {
              if (!draft) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              anchor.current = hourAt(e);
              setDraft({ from: anchor.current, to: anchor.current + 1 });
            }}
            onPointerMove={(e) => {
              const h = hourAt(e);
              onHover(h);
              if (anchor.current !== null)
                setDraft({ from: Math.min(anchor.current, h), to: Math.max(anchor.current, h) + 1 });
            }}
            onPointerUp={() => (anchor.current = null)}
            onPointerLeave={() => onHover(null)}
            onKeyDown={key}
            className={`block text-[11px] ${draft ? "cursor-crosshair touch-none" : ""}`}
          >
            <defs>
              <pattern id="warn-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="1.6" height="6" fill="#141e3c" opacity="0.4" />
              </pattern>
            </defs>
            {risk.map((r, i) =>
              r >= 0.2 && r < CLOSE_AT ? (
                <rect key={i} x={x(i)} y={PLOT_TOP} width={inner / 48} height={PLOT_BOTTOM - PLOT_TOP} fill="#d9a441" opacity={r * 0.25} />
              ) : null,
            )}
            {windy.map(([a, b]) => (
              <g key={a}>
                <rect x={x(a)} y={PLOT_TOP - 3} width={x(b) - x(a)} height={H - PLOT_TOP - 12} fill="#d9a441" opacity={0.28} />
                {x(b) - x(a) > 70 && (
                  <text x={(x(a) + x(b)) / 2} y={10} textAnchor="middle" fill="#7a5410" fontWeight={700}>
                    Windy hours
                  </text>
                )}
              </g>
            ))}
            {warned.map(([a, b]) => (
              <g key={a}>
                <rect x={x(a)} y={PLOT_TOP - 3} width={x(b) - x(a)} height={H - PLOT_TOP - 12} fill="url(#warn-hatch)" stroke="#141e3c" />
                <text x={(x(a) + x(b)) / 2} y={10} textAnchor="middle" fill="#141e3c" fontWeight={700}>
                  {x(b) - x(a) > 90 ? "Marked warning" : "Warning"}
                </text>
              </g>
            ))}
            {(gusts ? [0, top / 2, top] : [0, 0.5, 1]).map((v) => (
              <g key={v}>
                <line x1={LEFT} x2={width - RIGHT} y1={y(v)} y2={y(v)} stroke="#dde1e8" />
                <text x={LEFT - 6} y={y(v) + 4} textAnchor="end" fill="#5a6478">
                  {v}
                </text>
              </g>
            ))}
            {ticks.map((i) => {
              const midnight = (hourNow + i) % 24 === 0;
              return (
                <g key={i}>
                  {midnight && <line x1={x(i)} x2={x(i)} y1={PLOT_TOP} y2={H - 14} stroke="#5a6478" strokeDasharray="2 3" />}
                  <text
                    x={Math.min(x(i), width - 28)}
                    y={H - 2}
                    textAnchor={i === 0 ? "start" : "middle"}
                    fill={midnight ? "#141e3c" : "#5a6478"}
                    fontWeight={midnight ? 700 : 400}
                  >
                    {midnight ? day(iso(i)) : clock(iso(i))}
                  </text>
                </g>
              );
            })}
            <path d={line} fill="none" stroke="#141e3c" strokeWidth={2} strokeLinejoin="round" />
            {trips.map(({ t, from, to, lane }) => (
              <rect
                key={t.id}
                x={x(Math.max(0, from))}
                y={LANE_TOP + lane * LANE}
                width={Math.max(3, x(Math.min(48, to)) - x(Math.max(0, from)) - 1)}
                height={selectedTrip === t.id ? LANE : LANE - 1}
                fill={selectedTrip === t.id ? "#a62b32" : "#2b4a9b"}
                opacity={t.approved || selectedTrip === t.id ? 1 : 0.5}
              />
            ))}
            {trips.length === 0 && (
              <text x={LEFT + 6} y={LANE_TOP + 18} fill="#5a6478">
                No trips planned yet
              </text>
            )}
            {hover !== null && !draft && (
              <line x1={x(hover + 0.5)} x2={x(hover + 0.5)} y1={PLOT_TOP} y2={H - 14} stroke="#141e3c" />
            )}
          </svg>
        )}
      </div>
    </section>
  );
}
