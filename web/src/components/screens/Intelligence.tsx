"use client";

import { Plus } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { useConsole } from "@/components/shell/Session";
import { Chip, Empty, Panel, Segments } from "@/components/ui/Panel";
import { Paged } from "@/components/ui/Paged";
import { useTip } from "@/components/ui/Tip";
import { api } from "@/lib/api";
import { HEAT_KEY, heat, kl, names, pct, plural, runs, SOURCE, when, whenIn } from "@/lib/ops";
import { CLOSE_AT } from "@/lib/storm";
import { ago, clock, day, isoAt } from "@/lib/time";
import type { ConsoleState, ForecastPath, Reading, Source, VillageForecast } from "@/lib/types";
import { useSize } from "@/lib/useSize";
import { Loading } from "./Loading";

type View = "approved" | "planned";
const VIEWS = [
  ["approved", "Approved trips only"],
  ["planned", "With the open plan"],
] as const;

export function Intelligence() {
  const { sid, state, village } = useConsole();
  const [view, setView] = useState<View>("approved");
  const [data, setData] = useState<VillageForecast | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ranked = state ? [...state.villages].sort((a, b) => state.ops.villages[b.id].risk - state.ops.villages[a.id].risk) : [];
  const picked = village ?? ranked[0]?.id ?? null;
  const version = state?.version;

  useEffect(() => {
    if (!sid || !picked) return;
    let live = true;
    api.forecast(sid, picked).then(
      (d) => {
        if (!live) return;
        setData(d);
        setError(null);
      },
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [sid, picked, version]);

  if (!state || !picked) return <Loading kind="s-intel" />;
  const shown = data?.village_id === picked ? data : null;
  return (
    <div className="screen s-intel">
      <Heatmap state={state} ids={ranked.map((v) => v.id)} view={view} onView={setView} picked={picked} />
      <div className="stack">
        <Forecast state={state} data={shown} view={view} error={error} />
        <Demand state={state} data={shown} />
      </div>
      <div className="stack">
        <Readings state={state} picked={picked} />
        <Storm state={state} />
      </div>
    </div>
  );
}

function Heatmap({ state, ids, view, onView, picked }: { state: ConsoleState; ids: string[]; view: View; onView: (v: View) => void; picked: string }) {
  const { pickVillage } = useConsole();
  const [ref, { w, h }] = useSize();
  const { over, tip } = useTip();
  const { ops } = state;
  const n = names(state);
  const likely = ids.filter((id) => (view === "approved" ? ops.villages[id].p : ops.villages[id].p_plan).slice(0, 17).some((p) => p >= 0.5)).length;
  const label = 112;
  const risk = 52;
  const cells = 25;
  const cw = (w - label - risk) / cells;
  const row = Math.min(30, (h - 40) / ids.length);
  const hour = (i: number) => state.now_h + i * ops.curve.step_h;
  return (
    <Panel
      name="Chance of holding less than a day of water (MODEL)"
      title={`${plural(likely, "village")} of ${ids.length} likely to fall below reserve in 48 h${view === "planned" ? " if the plan is approved" : ""}`}
      aside={<Segments label="Trips counted" value={view} options={VIEWS} onChange={onView} />}
    >
      <div ref={ref} className="min-h-0 flex-1">
        {w > 0 && (
          <svg width={w} height={h} role="group" aria-label="Risk by village and hour" className="block text-[12px]">
            <text x={0} y={12} fill="#5a6478">
              Village
            </text>
            <text x={label} y={12} fill="#5a6478">
              Risk
            </text>
            {Array.from({ length: cells }, (_, i) => i)
              .filter((i) => i % 4 === 0)
              .map((i) => {
                const iso = isoAt(state.day0, hour(i));
                return (
                  <text key={i} x={Math.min(w - 26, label + risk + i * cw)} y={12} fill="#5a6478" fontSize={11}>
                    {i === 0 ? "Now" : cw * 4 > 62 ? `${day(iso)} ${clock(iso)}` : `+${i * 3} h`}
                  </text>
                );
              })}
            {ids.map((id, r) => {
              const v = ops.villages[id];
              const y = 18 + r * row;
              const p = view === "approved" ? v.p : v.p_plan;
              const on = id === picked;
              return (
                <g
                  key={id}
                  role="button"
                  tabIndex={0}
                  aria-pressed={on}
                  aria-label={`${n.village(id)}, risk ${v.risk} of 100`}
                  className="cursor-pointer outline-none focus-visible:[&>rect:first-child]:stroke-indigo-600"
                  onClick={() => pickVillage(id)}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" && e.key !== " ") return;
                    e.preventDefault();
                    pickVillage(id);
                  }}
                >
                  <rect x={0} y={y} width={w} height={row - 1} fill={on ? "#eef1fa" : "transparent"} />
                  <text x={2} y={y + row / 2 + 4} fontWeight={on ? 800 : 600} fill="#141e3c" fontSize={n.village(id).length > 14 ? 10.5 : 12.5}>
                    {n.village(id)}
                  </text>
                  <rect x={label} y={y + row * 0.28} width={Math.max(1.5, (v.risk / 100) * 26)} height={row * 0.42} rx={1.5} fill="#5a6478" />
                  <text x={label + 30} y={y + row / 2 + 4} fill="#141e3c" fontWeight={700} fontSize={11.5}>
                    {Math.round(v.risk)}
                  </text>
                  {p.map((x, i) => (
                    <rect
                      key={i}
                      x={label + risk + i * cw + 0.5}
                      y={y + 0.5}
                      width={cw - 1}
                      height={row - 2}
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
                  {on && <rect x={0.5} y={y} width={w - 1} height={row - 1} fill="none" stroke="#2b4a9b" strokeWidth={1.5} pointerEvents="none" />}
                </g>
              );
            })}
            <g transform={`translate(0, ${18 + ids.length * row + 4})`} fill="#5a6478" fontSize={11.5}>
              {HEAT_KEY.map((k, i) => (
                <rect key={k} x={i * 24} width={24} height={9} fill={heat(k)} />
              ))}
              <text x={176} y={9}>
                0 to 100%. Risk: next 24 h, by people
              </text>
            </g>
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
  const top = data?.capacity_l ?? 1;
  const [L, R, T, B] = [36, 10, 8, 20];
  const x = (i: number) => L + (i / 72) * (w - L - R);
  const y = (l: number) => T + (1 - l / top) * (h - T - B);
  const line = (v: number[]) => v.map((l, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(l).toFixed(1)}`).join("");
  const at = hour ?? 0;
  return (
    <Panel
      name="Water in the tank, next 72 hours (MODEL)"
      title={title}
      aside={f && <Chip tone={f.p_dry_48h > 0.5 ? "bad" : f.p_dry_48h > 0.1 ? "warn" : "good"}>{pct(f.p_dry_48h)} dry in 48 h</Chip>}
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
              className="block text-[11.5px]"
              onPointerMove={(e) => {
                const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
                setHour(Math.max(0, Math.min(72, Math.round(((px - L) / (w - L - R)) * 72))));
              }}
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
                  <line x1={L} x2={w - R} y1={y(s * top)} y2={y(s * top)} stroke="#dde1e8" />
                  <text x={L - 4} y={y(s * top) + 4} textAnchor="end" fill="#5a6478">
                    {Math.round((s * top) / 1000)}
                  </text>
                </g>
              ))}
              <rect x={L} y={y(data.reserve_l)} width={w - L - R} height={y(0) - y(data.reserve_l)} fill="#faecec" opacity={0.7} />
              <path d={`${line(f.high)}${[...f.low].map((l, i) => [l, i] as const).reverse().map(([l, i]) => `L${x(i).toFixed(1)},${y(l).toFixed(1)}`).join("")}Z`} fill="#2b4a9b" opacity={0.16} />
              <line x1={L} x2={w - R} y1={y(data.reserve_l)} y2={y(data.reserve_l)} stroke="#a62b32" strokeWidth={1.5} strokeDasharray="5 3" />
              <text x={w - R - 2} y={y(data.reserve_l) - 4} textAnchor="end" fill="#a62b32" fontWeight={700}>
                Reserve, one day of water: {kl(data.reserve_l)}
              </text>
              <path d={line(f.level)} fill="none" stroke="#2b4a9b" strokeWidth={2.2} strokeLinejoin="round" />
              {data.arrivals
                .filter((a) => (view === "planned" || a.approved) && a.arrive_h - data.now_h <= 72)
                .map((a) => (
                  <path key={a.trip_id} d={`M${x(a.arrive_h - data.now_h)},${y(0)}l-4,-7h8z`} fill={a.approved ? "#0f7c86" : "#fff"} stroke="#0f7c86">
                    <title>{`${a.trip_id} brings ${kl(a.litres)}, ${when(state, a.arrive_h)}`}</title>
                  </path>
                ))}
              {[0, 24, 48, 72].map((i) => (
                <text key={i} x={x(i)} y={h - 4} textAnchor={i === 0 ? "start" : i === 72 ? "end" : "middle"} fill="#5a6478">
                  {i === 0 ? "Now" : when(state, state.now_h + i)}
                </text>
              ))}
              {hour !== null && (
                <g pointerEvents="none">
                  <line x1={x(at)} x2={x(at)} y1={T} y2={y(0)} stroke="#141e3c" />
                  <circle cx={x(at)} cy={y(f.level[at])} r={4} fill="#2b4a9b" stroke="#fff" strokeWidth={2} />
                </g>
              )}
            </svg>
          )
        )}
      </div>
      {data && f && (
        <p className="min-h-[18px] text-[12.5px] leading-[18px] text-ink-500" aria-live="polite">
          {hour === null ? (
            <>Thousand litres. Band: 80% range. Triangles: arrivals.</>
          ) : (
            <>
              <b className="text-indigo-900">{when(state, state.now_h + at)}</b>: {kl(f.level[at])}, between {kl(f.low[at])} and {kl(f.high[at])}, {pct(f.p_low[at])} below reserve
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
  return (
    <Panel
      name="What the tanker water is for, a day (MODEL)"
      title={data ? `${data.name} draws ${net.toLocaleString("en-IN")} L a day from its tank${v ? `, ${plural(v.people, "person", "people")}` : ""}` : "Reading demand"}
    >
      {data && (
        <div className="flex min-h-0 flex-1 flex-col justify-evenly text-[12.5px]">
          {data.demand.map((d, i) => {
            const a = i ? ends[i - 1] : 0;
            const left = Math.min(a, ends[i]);
            return (
              <div key={d.part} className="grid grid-cols-[9.5rem_1fr_4rem] items-center gap-2 leading-4">
                <span>{PART[d.part]}</span>
                <span aria-hidden="true" className="relative h-2.5">
                  <span
                    className={`absolute h-full min-w-[2px] rounded-sm ${d.litres < 0 ? "bg-water-600" : "bg-indigo-600"}`}
                    style={{ left: `${(100 * left) / top}%`, width: `${(100 * Math.abs(d.litres)) / top}%` }}
                  />
                </span>
                <span className="text-right font-bold">{d.litres.toLocaleString("en-IN")}</span>
              </div>
            );
          })}
          <div className="grid grid-cols-[9.5rem_1fr_4rem] items-center gap-2 border-t border-indigo-900 pt-0.5 font-bold leading-4">
            <span>From the tank</span>
            <span aria-hidden="true" className="h-2.5 rounded-sm bg-indigo-900" style={{ width: `${(100 * net) / top}%` }} />
            <span className="text-right">{net.toLocaleString("en-IN")}</span>
          </div>
        </div>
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
      name="Readings, newest first"
      title={mean === null ? "No readings yet" : `Readings miss the estimate by ${Math.round(100 * mean)}% of a tank on average`}
      aside={
        <button type="button" className="btn btn-quiet !min-h-8 !px-2.5" aria-expanded={adding} onClick={() => setAdding(!adding)}>
          <Plus aria-hidden="true" weight="bold" /> Add
        </button>
      }
    >
      {adding && <AddReading state={state} picked={picked} onDone={() => setAdding(false)} />}
      <Paged items={rows} row={42} label="Readings" empty="No readings yet.">
        {(r) => <ReadingRow r={r} name={n.village(r.village_id)} now={state.now_h} />}
      </Paged>
    </Panel>
  );
}

function ReadingRow({ r, name, now }: { r: Reading; name: string; now: number }) {
  return (
    <div className="flex h-full items-center justify-between gap-2 text-[13px] leading-[17px]">
      <div className="min-w-0">
        <p className="font-semibold">
          {name} {!r.used && <span className="font-bold text-madder-600">set aside</span>}
        </p>
        <p className="text-[12px] text-ink-500">
          {SOURCE[r.source]}, {ago(now - r.at_h)}
        </p>
      </div>
      <div className="shrink-0 text-right">
        <p className="font-bold">{pct(r.share)} full</p>
        <p className="text-[12px] text-ink-500">
          {r.error >= 0 ? "+" : "-"}
          {Math.abs(Math.round(100 * r.error))} on the estimate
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
      className="mb-1 grid grid-cols-2 gap-1.5 rounded-md bg-cloth-50 p-2 text-[13px]"
      onSubmit={async (e) => {
        e.preventDefault();
        const after = (await act("observe", (s) => api.observe(s, { village_id: village, source, share: share / 100 }))) as ConsoleState | null;
        if (!after) return;
        const last = after.ops.readings[after.ops.readings.length - 1];
        say(last.used ? "Reading taken in. The forecast and the open trips follow it." : "This reading is far from the estimate. A second one is needed first.");
        onDone();
      }}
    >
      <select aria-label="Village" value={village} onChange={(e) => setVillage(e.target.value)} className="min-h-8 min-w-0 rounded-md border border-line bg-white px-1.5">
        {state.villages.map((v) => (
          <option key={v.id} value={v.id}>
            {v.name}
          </option>
        ))}
      </select>
      <select aria-label="Source" value={source} onChange={(e) => setSource(e.target.value as Source)} className="min-h-8 min-w-0 rounded-md border border-line bg-white px-1.5">
        {(Object.keys(SOURCE) as Source[]).map((k) => (
          <option key={k} value={k}>
            {SOURCE[k]}
          </option>
        ))}
      </select>
      <label className="flex items-center gap-2">
        <input type="range" min={0} max={100} step={5} value={share} onChange={(e) => setShare(Number(e.target.value))} aria-label="How full" className="min-w-0 flex-1 accent-indigo-600" />
        <b className="w-9 text-right">{share}%</b>
      </label>
      <button type="submit" className="btn btn-primary !min-h-8" disabled={busy !== null}>
        Save reading
      </button>
    </form>
  );
}

function Storm({ state }: { state: ConsoleState }) {
  const [ref, { w, h }] = useSize();
  const { over, tip } = useTip();
  const gusts = state.gust_by_hour;
  const first = Math.floor(state.now_h);
  const shut = runs(state.risk_by_hour.map((r) => r >= CLOSE_AT));
  const hours = shut.reduce((n, [a, b]) => n + b - a, 0);
  const top = Math.max(60, ...gusts);
  const bar = w / Math.max(1, gusts.length);
  return (
    <Panel
      name="Wind gusts, next 48 h, km/h (REAL)"
      title={hours ? `Unpaved roads close for ${plural(hours, "hour")}, first ${whenIn(state, first + shut[0][0])}` : "No hour is windy enough to close a road"}
    >
      <div ref={ref} className="min-h-0 flex-1">
        {w > 0 && (
          <svg width={w} height={h} role="img" aria-label={`Peak gust ${Math.round(Math.max(...gusts))} km an hour`} className="block text-[11.5px]">
            {gusts.map((g, i) => {
              const high = (g / top) * (h - 30);
              const shutNow = state.risk_by_hour[i] >= CLOSE_AT;
              return (
                <g key={i} {...over(`${when(state, first + i)}: gusts ${Math.round(g)} km/h${shutNow ? ", unpaved roads closed" : ""}`)}>
                  <rect x={i * bar} y={0} width={bar} height={h - 16} fill="transparent" />
                  <rect x={i * bar + 0.75} y={h - 16 - high} width={Math.max(1, bar - 1.5)} height={high} rx={1} fill={shutNow ? "#d9a441" : "#a4adc0"} />
                </g>
              );
            })}
            <text x={0} y={11} fill="#5a6478">
              Peak {Math.round(Math.max(...gusts))} km/h{state.storm ? `. Dust at the airport today: ${Math.round(100 * state.storm.chance)}% chance` : ""}
            </text>
            {[0, 24, 47].map((i) => (
              <text key={i} x={i === 47 ? w : i * bar} y={h - 3} textAnchor={i === 47 ? "end" : "start"} fill="#5a6478">
                {i === 0 ? "Now" : i === 24 ? "+24 h" : "+48 h"}
              </text>
            ))}
          </svg>
        )}
      </div>
      {tip}
    </Panel>
  );
}
