"use client";

import { Drop, Play, RoadHorizon, Truck, UsersThree, type Icon } from "@phosphor-icons/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useConsole } from "@/components/shell/Session";
import { Empty, Key, Panel } from "@/components/ui/Panel";
import { api } from "@/lib/api";
import { kl, plural, when } from "@/lib/ops";
import { localX } from "@/lib/pointer";
import type { ConsoleState, PlanName, Scenario, SimMetric, SimRun } from "@/lib/types";
import { useSize } from "@/lib/useSize";
import { LabTabs } from "./LabTabs";
import type { LabView } from "./LabScreen";
import { Loading } from "./Loading";

const PLANS: [PlanName, string, string, string | undefined][] = [
  ["current", "Carry on", "#6b7488", undefined],
  ["replanned", "Replanned", "#2c4a9e", undefined],
  ["rota", "Fixed rota", "#b9811f", undefined],
  ["harsh", "Replanned, bad luck", "#a62b32", "4 3"],
];

const METRICS: [SimMetric, string, (v: number) => string, "low" | "high"][] = [
  ["unmet_l", "Water people went without", kl, "low"],
  ["below_reserve", "Villages that dip below reserve", (v) => v.toFixed(1), "low"],
  ["restore_h", "Hours until reserves hold", (v) => `${Math.round(v)} h`, "low"],
  ["utilisation", "Tanker hours used", (v) => `${Math.round(v)}%`, "high"],
  ["travel_h", "Hours on the road", (v) => `${Math.round(v)} h`, "low"],
  ["limit_breaks", "Well limits broken, well-days", (v) => v.toFixed(1).replace(".0", ""), "low"],
  ["rupees_per_l", "Tanker cost a litre", (v) => `₹${v.toFixed(2)}`, "low"],
];

const START: Scenario = { well_id: "biramsar", well_left: 0.4, tankers_out: 0, closed_village: null, surge: 0 };

const PRESETS: [string, Scenario][] = [
  ["Well at 40%", START],
  ["3 tankers out", { ...START, well_id: null, tankers_out: 3 }],
  ["Using 30% more", { ...START, well_id: null, surge: 0.3 }],
  ["All three at once", { ...START, tankers_out: 3, surge: 0.3 }],
];

export function Disruption({ onView }: { onView: (v: LabView) => void }) {
  const { sid, state } = useConsole();
  const [draft, setDraft] = useState<Scenario>(START);
  const [run, setRun] = useState<SimRun | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const started = useRef<string | null>(null);

  const go = async (scenario: Scenario) => {
    if (!sid) return;
    setWorking(true);
    setError(null);
    try {
      const { runId } = await api.simulate(sid, scenario);
      let now = await api.simulation(sid, runId);
      while (now.status === "queued" || now.status === "running") {
        await new Promise((r) => setTimeout(r, 350));
        now = await api.simulation(sid, runId);
      }
      if (now.status === "failed") setError("The simulation stopped. Try again.");
      else setRun(now);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setWorking(false);
    }
  };

  // The screen opens with a finished example, so there is something to read at once.
  useEffect(() => {
    if (!sid || !state || started.current === sid) return;
    started.current = sid;
    queueMicrotask(() => go(START));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sid, state]);

  if (!state) return <Loading kind="s-lab" areas={["", "", ""]} />;
  const stale = run !== null && run.state_version !== state.version;
  return (
    <div className="screen s-lab">
      <Controls state={state} draft={draft} setDraft={setDraft} working={working} stale={stale} error={error} onRun={() => go(draft)}
        onPick={(s) => {
          setDraft(s);
          go(s);
        }}
        onView={onView} />
      <div className="stack">
        <Curves state={state} run={run} failed={error} />
        <Seeds run={run} />
      </div>
      <Measures run={run} />
    </div>
  );
}

function Controls({
  state,
  draft,
  setDraft,
  working,
  stale,
  error,
  onRun,
  onPick,
  onView,
}: {
  state: ConsoleState;
  draft: Scenario;
  setDraft: (s: Scenario) => void;
  working: boolean;
  stale: boolean;
  error: string | null;
  onRun: () => void;
  onPick: (s: Scenario) => void;
  onView: (v: LabView) => void;
}) {
  return (
    <Panel className="is-auto" name="A test on a copy of today" title="Break something and test the plan">
      <LabTabs value="disruption" onChange={onView} />
      <form
        className="mt-2 flex min-h-0 flex-1 flex-col text-body"
        onSubmit={(e) => {
          e.preventDefault();
          onRun();
        }}
      >
        <Part icon={Drop} on={Boolean(draft.well_id) && draft.well_left < 1}>
          <label className="block font-medium">
            Well that gives less
            <select className="field mt-1 block w-full font-normal" value={draft.well_id ?? ""} onChange={(e) => setDraft({ ...draft, well_id: e.target.value || null })}>
              <option value="">None</option>
              {state.wells.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </label>
          <Slider name="Can still give" show={`${Math.round(100 * draft.well_left)}%`} min={0} max={1} step={0.1} value={draft.well_left} off={!draft.well_id} onChange={(v) => setDraft({ ...draft, well_left: v })} />
        </Part>
        <Part icon={Truck} on={draft.tankers_out > 0}>
          <Slider name="Tankers off the road" show={`${draft.tankers_out} of ${state.tankers.length}`} min={0} max={6} step={1} value={draft.tankers_out} onChange={(v) => setDraft({ ...draft, tankers_out: v })} />
        </Part>
        <Part icon={RoadHorizon} on={Boolean(draft.closed_village)}>
          <label className="block font-medium">
            Road closed to
            <select className="field mt-1 block w-full font-normal" value={draft.closed_village ?? ""} onChange={(e) => setDraft({ ...draft, closed_village: e.target.value || null })}>
              <option value="">None</option>
              {state.villages.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>
        </Part>
        <Part icon={UsersThree} on={draft.surge > 0}>
          <Slider name="Extra demand" show={`+${Math.round(100 * draft.surge)}%`} min={0} max={0.5} step={0.05} value={draft.surge} onChange={(v) => setDraft({ ...draft, surge: v })} />
        </Part>
        <div className="border-t border-line pt-3">
          <button type="submit" className="btn btn-primary btn-full" disabled={working}>
            <Play aria-hidden="true" weight="fill" /> {working ? "Running" : "Run 20 times"}
          </button>
          <p role="status" className="mt-1.5 min-h-8 text-note text-ink-500">
            {error ?? (stale ? "The district has moved since this run. Run it again." : "It runs on a copy. The real plan does not change.")}
          </p>
        </div>
        <Presets items={PRESETS} off={working} same={(s) => JSON.stringify(s) === JSON.stringify(draft)} onPick={onPick} />
      </form>
    </Panel>
  );
}

/** Ready-made tests: one press sets the controls and runs. */
export function Presets<T>({ items, off, same, onPick }: { items: readonly (readonly [string, T])[]; off: boolean; same: (v: T) => boolean; onPick: (v: T) => void }) {
  return (
    <div className="mt-auto pt-2">
      <h3 className="pb-1 text-note text-ink-500">Or run one of these</h3>
      <div className="grid gap-1 min-[1200px]:[@media(max-height:820px)]:grid-cols-2">
        {items.map(([name, value]) => (
          <button
            key={name}
            type="button"
            disabled={off}
            aria-pressed={same(value)}
            onClick={() => onPick(value)}
            className={`min-h-[30px] rounded-md border px-2 text-left text-note transition-colors duration-150 disabled:opacity-60 ${same(value) ? "border-indigo-600 bg-indigo-50 font-medium text-indigo-600" : "border-line hover:border-line-strong hover:bg-cloth-25"}`}
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}

function Part({ icon: Glyph, on, children }: { icon: Icon; on: boolean; children: ReactNode }) {
  return (
    <div className="flex gap-2.5 border-t border-line py-2.5">
      <span aria-hidden="true" className={`grid size-7 shrink-0 place-items-center rounded-md transition-colors duration-150 ${on ? "bg-madder-50 text-madder-600" : "bg-cloth-50 text-ink-500"}`}>
        <Glyph size={16} weight={on ? "fill" : "regular"} />
      </span>
      <div className="min-w-0 flex-1 space-y-2.5">{children}</div>
    </div>
  );
}

export function Slider({ name, show, value, min, max, step, off = false, onChange }: { name: string; show: string; value: number; min: number; max: number; step: number; off?: boolean; onChange: (v: number) => void }) {
  return (
    <label className={`block ${off ? "opacity-50" : ""}`}>
      <span className="flex justify-between gap-2 font-medium">
        <span>{name}</span>
        <span className="text-indigo-600">{show}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} disabled={off} onChange={(e) => onChange(Number(e.target.value))} className="mt-1 block w-full" />
    </label>
  );
}

/** Seven measures, four plans each, on one bar length per measure. */
function Measures({ run }: { run: SimRun | null }) {
  const r = run?.result;
  const p = r?.plans;
  const title = !p
    ? "Running the example"
    : p.current.metrics.unmet_l.mean > p.replanned.metrics.unmet_l.mean + 50
      ? `People go without ${kl(p.replanned.metrics.unmet_l.mean)} if we replan and ${kl(p.current.metrics.unmet_l.mean)} if we carry on`
      : "Replanning does no better than carrying on here";
  return (
    <Panel className="is-auto" name={r ? r.said.join(", ") || "Nothing broken" : "Four plans side by side"} kind="SIMULATED" title={title}>
      {p ? (
        <ul className="flex min-h-0 flex-1 flex-col justify-between max-[1199px]:gap-2">
          {METRICS.map(([key, name, show, better]) => {
            const mean = (n: PlanName) => p[n].metrics[key].mean;
            const three = PLANS.slice(0, 3).map(([n]) => mean(n));
            const best = better === "low" ? Math.min(...three) : Math.max(...three);
            const top = Math.max(0.001, ...PLANS.map(([n]) => mean(n)));
            return (
              <li key={key} className="border-t border-line pt-1">
                <h3 className="text-note font-medium">
                  {name} <span className="font-normal text-ink-500">{better === "low" ? "less is better" : "more is better"}</span>
                </h3>
                <dl>
                  {PLANS.map(([n, plan, colour, dash]) => {
                    const m = p[n].metrics[key];
                    const won = n !== "harsh" && show(m.mean) === show(best);
                    return (
                      <div key={n} title={`${show(m.p10)} to ${show(m.p90)} in 8 runs of 10`} className="grid grid-cols-[116px_minmax(0,1fr)_64px] items-center gap-2 text-note leading-[15px] min-[1200px]:[@media(max-height:800px)]:leading-[14px]">
                        <dt className={won ? "font-medium" : "text-ink-500"}>{plan}</dt>
                        <dd aria-hidden="true" className="h-1.5 rounded-full bg-cloth-50">
                          <span
                            className="block h-full min-w-[2px] rounded-full transition-[width] duration-200"
                            style={{ width: `${(100 * m.mean) / top}%`, background: dash ? "#e6a9ab" : colour }}
                          />
                        </dd>
                        <dd className={`text-right ${won ? "font-semibold" : ""}`}>
                          {show(m.mean)}
                          {won && <span className="sr-only"> (best)</span>}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              </li>
            );
          })}
          {p.rota.metrics.limit_breaks.mean > 0 && (
            <li className="border-t border-line pt-1 text-note text-ink-500">The rota ignores well limits, so it can pump more.</li>
          )}
        </ul>
      ) : (
        <span aria-hidden="true" className="bone min-h-0 flex-1 opacity-60" />
      )}
    </Panel>
  );
}

function Seeds({ run }: { run: SimRun | null }) {
  const [ref, { w, h }] = useSize();
  const p = run?.result?.plans;
  const all = p ? PLANS.flatMap(([n]) => p[n].seeds) : [0];
  const most = Math.max(1000, ...all);
  const unit = [1000, 2000, 5000, 10_000, 20_000, 50_000, 100_000].find((u) => most / u <= 5) ?? 200_000;
  const top = Math.ceil(most / unit) * unit;
  const L = 124;
  const x = (v: number) => L + (v / top) * (w - L - 14);
  const lane = (h - 20) / PLANS.length;
  const wins = p ? p.replanned.seeds.filter((v, i) => v < p.current.seeds[i]).length : 0;
  const ties = p ? p.replanned.seeds.filter((v, i) => v === p.current.seeds[i]).length : 0;
  return (
    <Panel
      name="Each dot is one run. Water people went without, kL"
      kind="SIMULATED"
      title={p ? `Replanned beats carrying on in ${wins} of 20 runs${ties ? `, ${ties} level` : ""}` : "Waiting for the first run"}
    >
      <div ref={ref} className="min-h-0 flex-1">
        {p && w > 0 && (
          <svg width={w} height={h} role="img" aria-label="Spread of 20 runs for each plan" className="block text-note">
            {Array.from({ length: top / unit + 1 }, (_, i) => unit * i).map((v) => (
              <g key={v}>
                <line x1={x(v)} x2={x(v)} y1={0} y2={h - 18} stroke="#e2e6ed" />
                <text x={x(v)} y={h - 4} textAnchor="middle" fill="#596378" fontSize={11}>
                  {v / 1000}
                </text>
              </g>
            ))}
            {PLANS.map(([n, name, colour], r) => {
              const seen = new Map<number, number>();
              const mean = p[n].metrics.unmet_l.mean;
              const y = r * lane + lane / 2;
              return (
                <g key={n}>
                  <text x={0} y={y + 4} fontWeight={500} fill="#182036">
                    {name}
                  </text>
                  {p[n].seeds.map((v, i) => {
                    const slot = Math.round((x(v) - L) / 7);
                    const k = seen.get(slot) ?? 0;
                    seen.set(slot, k + 1);
                    // Near-equal runs sit side by side in a small stack.
                    const off = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.min(5.5, lane / 12);
                    return <circle key={i} cx={x(v)} cy={y + off} r={3.6} fill={colour} fillOpacity={0.55} stroke="#fff" strokeWidth={0.75} />;
                  })}
                  <line x1={x(mean)} x2={x(mean)} y1={y - lane * 0.4} y2={y + lane * 0.4} stroke="#182036" strokeWidth={1.8} />
                  <text x={x(mean) + 5} y={y - lane * 0.24} fontWeight={600} fill="#182036">
                    {kl(mean)}
                  </text>
                </g>
              );
            })}
          </svg>
        )}
      </div>
    </Panel>
  );
}

function Curves({ state, run, failed }: { state: ConsoleState; run: SimRun | null; failed: string | null }) {
  const r = run?.result;
  if (!r) {
    return (
      <Panel name="Villages below reserve over 72 hours" title="Waiting for the first run">
        {failed ? <Empty>{failed}</Empty> : <span aria-hidden="true" className="bone min-h-0 flex-1 opacity-60" />}
      </Panel>
    );
  }
  return <Lines state={state} r={r} />;
}

function Lines({ state, r }: { state: ConsoleState; r: NonNullable<SimRun["result"]> }) {
  const [ref, { w, h }] = useSize();
  const [at, setAt] = useState<number | null>(null);
  const n = r.plans.current.below_by_hour.length;
  const top = Math.max(4, Math.ceil(Math.max(...PLANS.flatMap(([k]) => r.plans[k].below_by_hour)) / 4) * 4);
  const [L, R, T, B] = [22, 34, 10, 20];
  const x = (i: number) => L + (i / (n - 1)) * (w - L - R);
  const y = (v: number) => T + (1 - v / top) * (h - T - B);
  const line = (v: number[]) => v.map((l, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(l).toFixed(1)}`).join("");
  const peak = Math.max(...r.plans.replanned.below_by_hour);
  const last = r.plans.current.below_by_hour[n - 1];
  return (
    <Panel
      name="Villages below reserve, mean of 20 runs"
      kind="SIMULATED"
      title={`${plural(r.stopped, "trip")} cannot run. By day three ${r.plans.replanned.below_by_hour[n - 1].toFixed(1)} villages are short if we replan, ${last.toFixed(1)} if not`}
      note={<span aria-live="polite">{at === null ? "After 72 hours" : when(state, state.now_h + at * r.step_h)}</span>}
    >
      <ul className="flex flex-wrap gap-x-4 pb-1">
        {PLANS.map(([k, name, colour, dash]) => (
          <li key={k} className="flex items-center gap-1.5 text-note">
            <Key colour={colour} name={name} line dashed={Boolean(dash)} />
            <b className="font-semibold">{r.plans[k].below_by_hour[at ?? n - 1].toFixed(1)}</b>
          </li>
        ))}
      </ul>
      <div ref={ref} className="min-h-0 flex-1">
        {w > 0 && (
          <svg
            width={w}
            height={h}
            role="img"
            tabIndex={0}
            aria-label={`Peak of ${peak.toFixed(1)} villages below reserve when replanned. Use the arrow keys to read an hour.`}
            className="block text-micro"
            onPointerMove={(e) => setAt(Math.max(0, Math.min(n - 1, Math.round(((localX(e) - L) / (w - L - R)) * (n - 1)))))}
            onPointerLeave={() => setAt(null)}
            onKeyDown={(e) => {
              const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
              if (!step) return;
              e.preventDefault();
              setAt(Math.max(0, Math.min(n - 1, (at ?? 0) + step)));
            }}
          >
            {Array.from({ length: 5 }, (_, i) => (top * i) / 4).map((v) => (
              <g key={v}>
                <line x1={L} x2={w - R} y1={y(v)} y2={y(v)} stroke="#e2e6ed" />
                <text x={L - 5} y={y(v) + 4} textAnchor="end" fill="#596378">
                  {v}
                </text>
              </g>
            ))}
            <path
              d={`${line(r.plans.current.below_by_hour)}${r.plans.replanned.below_by_hour.map((_, i) => `L${x(n - 1 - i).toFixed(1)},${y(r.plans.replanned.below_by_hour[n - 1 - i]).toFixed(1)}`).join("")}Z`}
              fill="#d3dcf2"
              opacity={0.55}
            />
            {PLANS.map(([k, , colour, dash]) => (
              <path
                key={k}
                d={line(r.plans[k].below_by_hour)}
                fill="none"
                stroke={colour}
                strokeWidth={k === "replanned" ? 3 : 2}
                strokeDasharray={dash}
                strokeLinejoin="round"
              />
            ))}
            {at !== null && <line x1={x(at)} x2={x(at)} y1={T - 6} y2={h - B} stroke="#182036" />}
            {[0, (n - 1) / 3, (2 * (n - 1)) / 3, n - 1].map((i) => (
              <text key={i} x={x(i)} y={h - 4} textAnchor={i === 0 ? "start" : "middle"} fill="#596378">
                {i === 0 ? "Now" : `+${Math.round(i * r.step_h)} h`}
              </text>
            ))}
          </svg>
        )}
      </div>
    </Panel>
  );
}
