"use client";

import { Plus } from "@phosphor-icons/react";
import { useState } from "react";
import { useConsole } from "@/components/shell/Session";
import { Empty, Key, Panel, Segments } from "@/components/ui/Panel";
import { Paged } from "@/components/ui/Paged";
import { Shift } from "@/components/ui/Shift";
import { useTip } from "@/components/ui/Tip";
import { api } from "@/lib/api";
import { HEAT_KEY, heat, kl, names, pct, plural, runs, SOURCE, when, whenIn } from "@/lib/ops";
import { localX } from "@/lib/pointer";
import { CLOSE_AT } from "@/lib/storm";
import { ago, clock, day, isoAt } from "@/lib/time";
import type { ConsoleState, ForecastPath, Reading, Source, VillageForecast } from "@/lib/types";
import { useForecast } from "@/lib/useForecast";
import { useSize } from "@/lib/useSize";
import { Loading } from "./Loading";

type View = "approved" | "planned";
const VIEWS = [
  ["approved", "Approved trips"],
  ["planned", "Whole plan"],
] as const;

export function Intelligence() {
  const { sid, state, village } = useConsole();
  const [view, setView] = useState<View>("approved");
  const ranked = state ? [...state.villages].sort((a, b) => state.ops.villages[b.id].risk - state.ops.villages[a.id].risk) : [];
  const picked = village ?? ranked[0]?.id ?? null;
  const { data, error } = useForecast(sid, picked, state?.version);
  if (!state || !picked) return <Loading kind="s-intel" areas={["", ""]} />;
  return (
    <div className="screen s-intel">
      <Heatmap state={state} ids={ranked.map((v) => v.id)} view={view} onView={setView} picked={picked} />
      <div className="stack">
        <Forecast state={state} data={data} view={view} error={error} />
        <div className="pair">
          <Demand state={state} data={data} />
          <Readings state={state} picked={picked} />
        </div>
      </div>
    </div>
  );
}

const CELLS = 25;
const LABEL = 118;
const RISK = 58;
const WIND = 62; // the gust strip, drawn over the same hours as the cells under it

/** The storm and what it does to every village, on one clock. */
function Heatmap({ state, ids, view, onView, picked }: { state: ConsoleState; ids: string[]; view: View; onView: (v: View) => void; picked: string }) {
  const { pickVillage } = useConsole();
  const [ref, { w, h }] = useSize();
  const { over, tip } = useTip();
  const { ops, gust_by_hour: gusts, risk_by_hour: storm } = state;
  const n = names(state);
  const likely = ids.filter((id) => (view === "approved" ? ops.villages[id].p : ops.villages[id].p_plan).slice(0, 17).some((p) => p >= 0.5)).length;
  const left = LABEL + RISK;
  const cw = (w - left) / CELLS;
  const y0 = WIND + 22;
  const row = Math.min(34, (h - y0) / ids.length);
  const hour = (i: number) => state.now_h + i * ops.curve.step_h;
  const px = cw / ops.curve.step_h; // one hour
  const top = Math.max(60, ...gusts);
  const gy = (g: number) => WIND - 4 - (g / top) * (WIND - 18);
  const shut = runs(storm.map((r) => r >= CLOSE_AT));
  const closed = shut.reduce((sum, [a, b]) => sum + b - a, 0);
  return (
    <Panel
      className="g-heat"
      name="Chance of holding less than a day of water"
      kind="MODEL"
      title={`${likely === ids.length ? "Every village is" : `${likely} of ${ids.length} villages are`} likely to fall below reserve in 48 h${view === "planned" ? " if the plan is approved" : ""}`}
      note={
        <span className="flex items-center gap-1.5">
          0
          <svg width={98} height={9} aria-hidden="true">
            {HEAT_KEY.map((k, i) => (
              <rect key={k} x={i * 14} width={14} height={9} fill={heat(k)} />
            ))}
          </svg>
          100%
        </span>
      }
      aside={<Segments label="Trips counted" value={view} options={VIEWS} onChange={onView} />}
    >
      <div ref={ref} className="min-h-0 flex-1">
        {w > 0 && (
          <svg width={w} height={h} role="group" aria-label="Wind, then risk by village and hour" className="block text-note">
            <text x={0} y={14} fontWeight={500} fill="#182036">
              Wind gusts, km/h
            </text>
            <text x={0} y={30} fill="#596378">
              {closed ? `Roads shut ${plural(closed, "hour")}` : "No road is shut"}
            </text>
            <text x={0} y={46} fill="#596378">
              {closed ? `First ${whenIn(state, Math.floor(state.now_h) + shut[0][0])}` : "Next 48 hours"}
            </text>
            {shut.map(([a, b]) => (
              <rect key={a} x={left + a * px} y={2} width={(b - a) * px} height={WIND - 6} fill="#f3e0b8" opacity={0.75} />
            ))}
            <line x1={left} x2={w} y1={gy(0)} y2={gy(0)} stroke="#c6cdd9" />
            <path d={gusts.map((g, i) => `${i ? "L" : "M"}${(left + (i + 0.5) * px).toFixed(1)},${gy(g).toFixed(1)}`).join("")} fill="none" stroke="#182036" strokeWidth={1.8} strokeLinejoin="round" />
            {gusts.map((g, i) => (
              <rect
                key={i}
                x={left + i * px}
                y={0}
                width={px}
                height={WIND}
                fill="transparent"
                {...over(`${when(state, Math.floor(state.now_h) + i)}: gusts ${Math.round(g)} km/h${storm[i] >= CLOSE_AT ? ", unpaved roads closed" : ""}`)}
              />
            ))}
            {gusts.length > 0 && gusts.length * px < w - left - 60 && (
              <text x={left + gusts.length * px + 8} y={gy(gusts[gusts.length - 1]) + 4} fill="#596378" fontSize={11}>
                Peak {Math.round(Math.max(...gusts))} km/h
              </text>
            )}
            <text x={0} y={y0 - 7} fill="#596378" fontSize={11}>
              Village
            </text>
            <text x={LABEL} y={y0 - 7} fill="#596378" fontSize={11}>
              Risk
              <title>Next 24 hours, weighted by people, 0 to 100</title>
            </text>
            {(cw * 4 < 40 ? [0, 8, 16, 24] : [0, 4, 8, 12, 16, 20, 24]).map((i) => {
              const iso = isoAt(state.day0, hour(i));
              return (
                <text key={i} x={i === 24 ? w : left + (i + (i ? 0.5 : 0)) * cw} y={y0 - 7} textAnchor={i === 0 ? "start" : i === 24 ? "end" : "middle"} fill="#596378" fontSize={11}>
                  {i === 0 ? "Now" : cw * 4 > 74 ? `${day(iso)} ${clock(iso)}` : `+${i * ops.curve.step_h} h`}
                </text>
              );
            })}
            {ids.map((id, r) => {
              const v = ops.villages[id];
              const y = y0 + r * row;
              const on = id === picked;
              return (
                <g
                  key={id}
                  role="button"
                  tabIndex={0}
                  aria-pressed={on}
                  aria-label={`${n.village(id)}, risk ${v.risk} of 100`}
                  className="group cursor-pointer outline-none"
                  onClick={() => pickVillage(id)}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" && e.key !== " ") return;
                    e.preventDefault();
                    pickVillage(id);
                  }}
                >
                  <rect x={0} y={y} width={left - 6} height={row - 2} rx={5} fill={on ? "#eef2fb" : "transparent"} className={on ? "" : "group-hover:fill-cloth-50"} />
                  <text x={6} y={y + row / 2 + 3} fontWeight={on ? 600 : 400} fill={on ? "#2c4a9e" : "#182036"} fontSize={n.village(id).length > 14 ? 11 : 12.5}>
                    {n.village(id)}
                  </text>
                  <text x={LABEL + 16} y={y + row / 2 + 3} textAnchor="end" fill="#182036" fontWeight={500}>
                    {Math.round(v.risk)}
                  </text>
                  <rect x={LABEL + 21} y={y + row / 2 - 3.5} width={28} height={5} rx={2.5} fill="#e2e6ed" />
                  <rect x={LABEL + 21} y={y + row / 2 - 3.5} width={Math.max(2, (v.risk / 100) * 28)} height={5} rx={2.5} fill="#596378" />
                  {(view === "approved" ? v.p : v.p_plan).map((x, i) => (
                    <rect
                      key={i}
                      x={left + i * cw + 0.5}
                      y={y + 0.5}
                      width={cw - 1}
                      height={row - 2}
                      rx={2}
                      fill={heat(x)}
                      {...over(
                        <>
                          <b>{n.village(id)}</b>, {when(state, hour(i))}
                          <br />
                          {pct(x)} chance of being below reserve
                        </>,
                      )}
                    />
                  ))}
                  <rect
                    x={0.75}
                    y={y - 0.75}
                    width={w - 1.5}
                    height={row}
                    rx={5}
                    fill="none"
                    strokeWidth={1.5}
                    pointerEvents="none"
                    className={on ? "stroke-indigo-600" : "stroke-transparent group-focus-visible:stroke-indigo-600"}
                  />
                </g>
              );
            })}
          </svg>
        )}
      </div>
      {tip}
    </Panel>
  );
}

/** A tank cannot gain water that no tanker brings, so the top of the band only rises with an arrival. */
function bounded(data: VillageForecast, view: View): ForecastPath {
  const high = [...data[view].high];
  for (let i = 1; i < high.length; i++) {
    const came = data.arrivals
      .filter((a) => (view === "planned" || a.approved) && a.arrive_h - data.now_h > i - 2 && a.arrive_h - data.now_h <= i + 1)
      .reduce((n, a) => n + a.litres, 0);
    high[i] = Math.min(high[i], high[i - 1] + came);
  }
  return { ...data[view], high };
}

function Forecast({ state, data, view, error }: { state: ConsoleState; data: VillageForecast | null; view: View; error: string | null }) {
  const [ref, { w, h }] = useSize();
  const [hour, setHour] = useState<number | null>(null);
  const f: ForecastPath | null = data ? bounded(data, view) : null;
  const title = !data || !f
    ? "Reading the forecast"
    : f.hours_to_reserve === null
      ? `${data.name} stays above its reserve for three days`
      : f.hours_to_reserve === 0
        ? `${data.name} is below its reserve now`
        : `${data.name} falls below its reserve in ${Math.round(f.hours_to_reserve)} hours`;
  // On approved trips only, the open plan is drawn as well, so the gap between them is what approval buys.
  const other = data && view === "approved" && data.arrivals.some((a) => !a.approved) ? data.planned.level : null;
  const top = data?.capacity_l ?? 1;
  const [L, R, T, B] = [28, 10, 8, 20];
  const x = (i: number) => L + (i / 72) * (w - L - R);
  const y = (l: number) => T + (1 - l / top) * (h - T - B);
  const line = (v: number[]) => v.map((l, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(l).toFixed(1)}`).join("");
  const at = hour ?? 0;
  return (
    <Panel
      name="Tank level, 72 h, kL"
      kind="MODEL"
      title={title}
      note={
        <>
          <Key colour="#0f7c86" name="Expected" line />
          <Key colour="#cde6e8" name="80% range" />
          {other && <Key colour="#2c4a9e" name="Whole plan" line dashed />}
        </>
      }
      aside={
        data && (
          <span className="text-right">
            {view === "approved" && data.planned.p_dry_48h + 0.005 < data.approved.p_dry_48h ? (
              <Shift size="title" from={pct(data.approved.p_dry_48h)} to={pct(data.planned.p_dry_48h)} />
            ) : (
              <b className={`block text-title font-semibold ${data[view].p_dry_48h > 0.5 ? "text-madder-600" : "text-water-700"}`}>{pct(data[view].p_dry_48h)}</b>
            )}
            <span className="block text-note text-ink-500">{view === "approved" && data.planned.p_dry_48h + 0.005 < data.approved.p_dry_48h ? "dry in 48 h, now and with the plan" : "chance of a dry tank in 48 h"}</span>
          </span>
        )
      }
    >
      <div ref={ref} className="min-h-0 flex-1">
        {error && !data ? (
          <Empty>{error}</Empty>
        ) : (
          data &&
          f &&
          w > 0 && (
            <svg
              width={w}
              height={h}
              role="img"
              tabIndex={0}
              aria-label={`${title}. Use the arrow keys to read an hour.`}
              className="block text-micro"
              onPointerMove={(e) => setHour(Math.max(0, Math.min(72, Math.round(((localX(e) - L) / (w - L - R)) * 72))))}
              onPointerLeave={() => setHour(null)}
              onKeyDown={(e) => {
                const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
                if (!step) return;
                e.preventDefault();
                setHour(Math.max(0, Math.min(72, at + step)));
              }}
            >
              {[0, 0.5, 1].map((s) => (
                <g key={s}>
                  <line x1={L} x2={w - R} y1={y(s * top)} y2={y(s * top)} stroke="#e2e6ed" />
                  <text x={L - 4} y={y(s * top) + 4} textAnchor="end" fill="#596378">
                    {Math.round((s * top) / 1000)}
                  </text>
                </g>
              ))}
              <rect x={L} y={y(data.reserve_l)} width={w - L - R} height={y(0) - y(data.reserve_l)} fill="#fbeeee" />
              <path d={`${line(f.high)}${[...f.low].map((l, i) => [l, i] as const).reverse().map(([l, i]) => `L${x(i).toFixed(1)},${y(l).toFixed(1)}`).join("")}Z`} fill="#cde6e8" opacity={0.85} />
              <line x1={L} x2={w - R} y1={y(data.reserve_l)} y2={y(data.reserve_l)} stroke="#a62b32" strokeWidth={1.3} strokeDasharray="4 3" />
              <text x={w - R - 2} y={y(data.reserve_l) - 4} textAnchor="end" fill="#a62b32" fontWeight={500}>
                A day of reserve, {kl(data.reserve_l)}
              </text>
              {other && <path d={line(other)} fill="none" stroke="#2c4a9e" strokeWidth={1.8} strokeDasharray="5 3" strokeLinejoin="round" />}
              <path d={line(f.level)} fill="none" stroke="#0f7c86" strokeWidth={2.4} strokeLinejoin="round" />
              {data.arrivals
                .filter((a) => a.arrive_h - data.now_h <= 72)
                .map((a) => (
                  <path key={a.trip_id} d={`M${x(a.arrive_h - data.now_h)},${y(0)}l-4,-7h8z`} fill={a.approved ? "#0f7c86" : "#fff"} stroke="#0f7c86">
                    <title>{`${a.trip_id} brings ${kl(a.litres)}, ${when(state, a.arrive_h)}`}</title>
                  </path>
                ))}
              {[0, 24, 48, 72].map((i) => (
                <text key={i} x={x(i)} y={h - 4} textAnchor={i === 0 ? "start" : i === 72 ? "end" : "middle"} fill="#596378">
                  {i === 0 ? "Now" : when(state, state.now_h + i)}
                </text>
              ))}
              {hour !== null && (
                <g pointerEvents="none">
                  <line x1={x(at)} x2={x(at)} y1={T} y2={y(0)} stroke="#182036" />
                  <circle cx={x(at)} cy={y(f.level[at])} r={4} fill="#0f7c86" stroke="#fff" strokeWidth={2} />
                </g>
              )}
            </svg>
          )
        )}
      </div>
      {data && f && (
        <p className="min-h-4 text-note text-ink-500" aria-live="polite">
          {hour === null ? (
            <>Triangles are loads, filled once approved. Move over the chart to read any hour.</>
          ) : (
            <>
              <b className="font-medium text-indigo-900">{when(state, state.now_h + at)}</b>: {kl(f.level[at])}, between {kl(f.low[at])} and {kl(f.high[at])}, {other && `${kl(other[at])} with the plan, `}{pct(f.p_low[at])} below reserve
            </>
          )}
        </p>
      )}
    </Panel>
  );
}

const PART: Record<VillageForecast["demand"][number]["part"], string> = {
  people: "People, 55 L each",
  animals: "Animals",
  heat: "Extra for heat",
  local: "Pipes and local sources",
  event: "Reported rise",
  learned: "Learned from readings",
};

function Demand({ state, data }: { state: ConsoleState; data: VillageForecast | null }) {
  const net = data?.demand.reduce((n, d) => n + d.litres, 0) ?? 0;
  const v = data && state.villages.find((x) => x.id === data.village_id);
  // Each bar starts where the one before it ended, so the parts add up to the total by eye.
  const ends = (data?.demand ?? []).reduce<number[]>((a, d) => [...a, (a[a.length - 1] ?? 0) + d.litres], []);
  const top = Math.max(1, ...ends);
  const bar = (from: number, size: number, colour: string) => (
    <span aria-hidden="true" className="relative mt-0.5 block h-1.5 rounded-full bg-cloth-50">
      <span className={`absolute h-full min-w-[2px] rounded-full ${colour}`} style={{ left: `${(100 * from) / top}%`, width: `${(100 * size) / top}%` }} />
    </span>
  );
  return (
    <Panel name={`Tank water used a day${v ? `, ${plural(v.people, "person", "people")}` : ""}`} kind="MODEL" title={data ? `${data.name} uses ${net.toLocaleString("en-IN")} L a day` : "Reading demand"}>
      {data && (
        <ul className="flex min-h-0 flex-1 flex-col justify-between text-note">
          {data.demand.map((d, i) => (
            <li key={d.part}>
              <span className="flex justify-between gap-2">
                <span>{PART[d.part]}</span>
                <b className="font-medium">{d.litres.toLocaleString("en-IN")}</b>
              </span>
              {bar(Math.min(i ? ends[i - 1] : 0, ends[i]), Math.abs(d.litres), d.litres < 0 ? "bg-stone-400" : "bg-water-600")}
            </li>
          ))}
          <li className="border-t border-line pt-1.5">
            <span className="flex justify-between gap-2 font-semibold">
              <span>From the tank</span>
              <span>{net.toLocaleString("en-IN")} L</span>
            </span>
            {bar(0, net, "bg-indigo-900")}
          </li>
        </ul>
      )}
    </Panel>
  );
}

function Readings({ state, picked }: { state: ConsoleState; picked: string }) {
  const [adding, setAdding] = useState(false);
  const n = names(state);
  const rows = [...state.ops.readings].sort((a, b) => b.at_h - a.at_h);
  const mean = state.ops.outcomes.errors.mean_abs;
  return (
    <Panel
      name="Share of a tank, newest first"
      kind="SIMULATED"
      title={mean === null ? "No readings yet" : `Readings sit ${Math.round(100 * mean)}% off the estimate`}
      aside={
        <button type="button" className="btn btn-quiet !px-2.5" aria-expanded={adding} onClick={() => setAdding(!adding)}>
          <Plus aria-hidden="true" weight="bold" /> Add
        </button>
      }
    >
      {adding && <AddReading state={state} picked={picked} onDone={() => setAdding(false)} />}
      <Paged items={rows} row={40} label="Readings" empty="No readings yet.">
        {(r) => <ReadingRow r={r} name={n.village(r.village_id)} now={state.now_h} />}
      </Paged>
    </Panel>
  );
}

function ReadingRow({ r, name, now }: { r: Reading; name: string; now: number }) {
  return (
    <div className="flex h-full items-center justify-between gap-2 text-body">
      <div className="min-w-0">
        <p className="truncate font-medium">
          {name} {!r.used && <span className="text-madder-600">set aside</span>}
        </p>
        <p className="text-note text-ink-500">
          {SOURCE[r.source]}, {ago(now - r.at_h)}
        </p>
      </div>
      <div className="shrink-0 text-right">
        <p className="font-medium">{pct(r.share)} full</p>
        <p className="text-note text-ink-500">
          {r.error >= 0 ? "+" : "-"}
          {Math.abs(Math.round(100 * r.error))} points
        </p>
      </div>
    </div>
  );
}

function AddReading({ state, picked, onDone }: { state: ConsoleState; picked: string; onDone: () => void }) {
  const { act, busy, say } = useConsole();
  const [village, setVillage] = useState(picked);
  const [source, setSource] = useState<Source>("sensor");
  const [share, setShare] = useState(50);
  return (
    <form
      className="pop mb-1 grid grid-cols-2 gap-1.5 rounded-md bg-cloth-50 p-2 text-body"
      onSubmit={async (e) => {
        e.preventDefault();
        const after = (await act("observe", (s) => api.observe(s, { village_id: village, source, share: share / 100 }))) as ConsoleState | null;
        if (!after) return;
        const last = after.ops.readings[after.ops.readings.length - 1];
        say(last.used ? "Reading taken in. The forecast and the open trips follow it." : "This reading is far from the estimate. A second one is needed first.");
        onDone();
      }}
    >
      <select aria-label="Village" value={village} onChange={(e) => setVillage(e.target.value)} className="field">
        {state.villages.map((v) => (
          <option key={v.id} value={v.id}>
            {v.name}
          </option>
        ))}
      </select>
      <select aria-label="Source" value={source} onChange={(e) => setSource(e.target.value as Source)} className="field">
        {(Object.keys(SOURCE) as Source[]).map((k) => (
          <option key={k} value={k}>
            {SOURCE[k]}
          </option>
        ))}
      </select>
      <label className="flex items-center gap-2">
        <input type="range" min={0} max={100} step={5} value={share} onChange={(e) => setShare(Number(e.target.value))} aria-label="How full" className="min-w-0 flex-1" />
        <b className="w-9 text-right font-medium">{share}%</b>
      </label>
      <button type="submit" className="btn btn-primary" disabled={busy !== null}>
        Save reading
      </button>
    </form>
  );
}
