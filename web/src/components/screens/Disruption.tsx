"use client";

import { Play } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { useConsole } from "@/components/shell/Session";
import { Empty, Panel } from "@/components/ui/Panel";
import { api } from "@/lib/api";
import { kl, plural, when } from "@/lib/ops";
import type { ConsoleState, PlanName, Scenario, SimMetric, SimRun } from "@/lib/types";
import { useSize } from "@/lib/useSize";
import { LabTabs } from "./LabTabs";
import type { LabView } from "./LabScreen";
import { Loading } from "./Loading";

const PLANS: [PlanName, string, string, string | undefined][] = [
  ["current", "Carry on", "#5a6478", undefined],
  ["replanned", "Replanned", "#2b4a9b", undefined],
  ["rota", "Fixed rota", "#b9811f", undefined],
  ["harsh", "Replanned, bad luck", "#a62b32", "5 3"],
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

  if (!state) return <Loading kind="s-lab" />;
  const stale = run !== null && run.state_version !== state.version;
  return (
    <div className="screen s-lab">
      <Controls state={state} draft={draft} setDraft={setDraft} working={working} stale={stale} error={error} onRun={() => go(draft)} onView={onView} />
      <div className="stack">
        <Table run={run} />
        <Seeds run={run} />
      </div>
      <Curves state={state} run={run} />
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
  onView,
}: {
  state: ConsoleState;
  draft: Scenario;
  setDraft: (s: Scenario) => void;
  working: boolean;
  stale: boolean;
  error: string | null;
  onRun: () => void;
  onView: (v: LabView) => void;
}) {
  const field = "mt-0.5 block min-h-8 w-full rounded-md border border-line bg-white px-2 text-[13px]";
  return (
    <Panel name="What if" title="Break something and see what the plan does">
      <form
        className="flex flex-1 flex-col gap-3 pt-1 text-[13px]"
        onSubmit={(e) => {
          e.preventDefault();
          onRun();
        }}
      >
        <LabTabs value="disruption" onChange={onView} />
        <label className="font-semibold">
          Well that gives less
          <select className={field} value={draft.well_id ?? ""} onChange={(e) => setDraft({ ...draft, well_id: e.target.value || null })}>
            <option value="">None</option>
            {state.wells.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </label>
        <Slider name="Water it can still give" show={`${Math.round(100 * draft.well_left)}%`} min={0} max={1} step={0.1} value={draft.well_left} off={!draft.well_id} onChange={(v) => setDraft({ ...draft, well_left: v })} />
        <Slider name="Tankers off the road" show={`${draft.tankers_out} of ${state.tankers.length}`} min={0} max={6} step={1} value={draft.tankers_out} onChange={(v) => setDraft({ ...draft, tankers_out: v })} />
        <label className="font-semibold">
          Road closed to
          <select className={field} value={draft.closed_village ?? ""} onChange={(e) => setDraft({ ...draft, closed_village: e.target.value || null })}>
            <option value="">None</option>
            {state.villages.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
        <Slider name="Extra demand everywhere" show={`+${Math.round(100 * draft.surge)}%`} min={0} max={0.5} step={0.05} value={draft.surge} onChange={(v) => setDraft({ ...draft, surge: v })} />
        <button type="submit" className="btn btn-primary" disabled={working}>
          <Play aria-hidden="true" weight="fill" /> {working ? "Running" : "Run 20 times"}
        </button>
        <p role="status" className="text-[12.5px] leading-4 text-ink-500">
          {error ?? (stale ? "The district has moved since this run. Run it again." : "It runs on a copy. The real plan does not change.")}
        </p>
      </form>
    </Panel>
  );
}

function Slider({ name, show, value, min, max, step, off = false, onChange }: { name: string; show: string; value: number; min: number; max: number; step: number; off?: boolean; onChange: (v: number) => void }) {
  return (
    <label className={`block ${off ? "opacity-50" : ""}`}>
      <span className="flex justify-between gap-2">
        <span className="font-semibold">{name}</span>
        <span className="font-bold text-indigo-600">{show}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} disabled={off} onChange={(e) => onChange(Number(e.target.value))} className="mt-1 w-full accent-indigo-600" />
    </label>
  );
}

function Table({ run }: { run: SimRun | null }) {
  const r = run?.result;
  const p = r?.plans;
  const title = !p
    ? "Running the example"
    : p.current.metrics.unmet_l.mean > p.replanned.metrics.unmet_l.mean + 50
      ? `People go without ${kl(p.replanned.metrics.unmet_l.mean)} if we replan and ${kl(p.current.metrics.unmet_l.mean)} if we carry on`
      : "Replanning does no better than carrying on here";
  return (
    <Panel name={`Four plans, mean of 20 runs (SIMULATED)${r ? `. ${r.said.join(", ") || "Nothing broken"}` : ""}`} title={title}>
      {p && (
        <table className="my-auto w-full text-[13px] leading-[17px]">
          <thead>
            <tr className="border-b border-indigo-900 text-right">
              <th className="py-1 text-left font-semibold text-ink-500">Best in bold on blue</th>
              {PLANS.map(([key, name, colour]) => (
                <th key={key} className="w-[15%] py-1 pl-2 align-bottom font-bold">
                  <i aria-hidden="true" className="mr-1 inline-block size-2 rounded-sm" style={{ background: colour }} />
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {METRICS.map(([key, name, show, better]) => {
              const three = PLANS.slice(0, 3).map(([n]) => p[n].metrics[key].mean);
              const best = better === "low" ? Math.min(...three) : Math.max(...three);
              return (
                <tr key={key} className="border-b border-line last:border-0">
                  <th scope="row" className="py-1 text-left font-normal">
                    {name}
                  </th>
                  {PLANS.map(([n]) => {
                    const m = p[n].metrics[key];
                    const top = n !== "harsh" && show(m.mean) === show(best);
                    return (
                      <td key={n} title={`${show(m.p10)} to ${show(m.p90)} in 8 runs of 10`} className={`py-1 pl-2 text-right ${top ? "bg-indigo-50 pr-1 font-extrabold text-indigo-600" : "pr-1"}`}>
                        {show(m.mean)}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {p && p.rota.metrics.limit_breaks.mean > 0 && (
        <p className="text-[12.5px] leading-4 text-ink-500">The rota ignores well limits, so it can fill more tanks by pumping more than is safe.</p>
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
  const L = 132;
  const x = (v: number) => L + (v / top) * (w - L - 14);
  const lane = (h - 20) / PLANS.length;
  const wins = p ? p.replanned.seeds.filter((v, i) => v < p.current.seeds[i]).length : 0;
  const ties = p ? p.replanned.seeds.filter((v, i) => v === p.current.seeds[i]).length : 0;
  return (
    <Panel
      name="Every run as a dot: water people went without, kL"
      title={p ? `Replanned beats carrying on in ${wins} of 20 runs${ties ? `, ${ties} level` : ""}` : "Waiting for the first run"}
    >
      <div ref={ref} className="min-h-0 flex-1">
        {p && w > 0 && (
          <svg width={w} height={h} role="img" aria-label="Spread of 20 runs for each plan" className="block text-[12.5px]">
            {Array.from({ length: top / unit + 1 }, (_, i) => unit * i).map((v) => (
              <g key={v}>
                <line x1={x(v)} x2={x(v)} y1={0} y2={h - 18} stroke="#dde1e8" />
                <text x={x(v)} y={h - 4} textAnchor="middle" fill="#5a6478" fontSize={11.5}>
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
                  <text x={0} y={y + 4} fontWeight={600} fill="#141e3c">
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
                  <line x1={x(mean)} x2={x(mean)} y1={y - lane * 0.4} y2={y + lane * 0.4} stroke="#141e3c" strokeWidth={2} />
                  <text x={x(mean) + 5} y={y - lane * 0.24} fontWeight={800} fill="#141e3c">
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

function Curves({ state, run }: { state: ConsoleState; run: SimRun | null }) {
  const r = run?.result;
  if (!r) {
    return (
      <Panel name="Villages below reserve over 72 hours" title="Waiting for the first run">
        <Empty>Twenty runs take a few seconds.</Empty>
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
  const [L, R, T, B] = [26, 12, 26, 20];
  const x = (i: number) => L + (i / (n - 1)) * (w - L - R);
  const y = (v: number) => T + (1 - v / top) * (h - T - B);
  const peak = Math.max(...r.plans.replanned.below_by_hour);
  const last = r.plans.current.below_by_hour[n - 1];
  return (
    <Panel
      name="Villages below reserve over 72 hours, mean of 20 runs (SIMULATED)"
      title={`${plural(r.stopped, "planned trip")} cannot run. After three days ${r.plans.replanned.below_by_hour[n - 1].toFixed(1)} villages are short if we replan, ${last.toFixed(1)} if we carry on`}
    >
      <ul className="grid grid-cols-2 gap-x-3 text-[12.5px]">
        {PLANS.map(([k, name, colour, dash]) => (
          <li key={k} className="flex items-center gap-1.5 leading-[18px]">
            <svg width={20} height={6} aria-hidden="true">
              <line x1={0} x2={20} y1={3} y2={3} stroke={colour} strokeWidth={2.5} strokeDasharray={dash} />
            </svg>
            {name}
            <b className="ml-auto">{r.plans[k].below_by_hour[at ?? n - 1].toFixed(1)}</b>
          </li>
        ))}
      </ul>
      <p className="text-[12px] text-ink-500">{at === null ? "Numbers above: after 72 hours. Move over the chart for any other hour." : `Numbers above: ${when(state, state.now_h + at * r.step_h)}`}</p>
      <div ref={ref} className="min-h-0 flex-1">
        {w > 0 && (
          <svg
            width={w}
            height={h}
            role="img"
            tabIndex={0}
            aria-label={`Peak of ${peak.toFixed(1)} villages below reserve when replanned. Use the arrow keys to read an hour.`}
            className="block text-[11.5px]"
            onPointerMove={(e) => {
              const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
              setAt(Math.max(0, Math.min(n - 1, Math.round(((px - L) / (w - L - R)) * (n - 1)))));
            }}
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
                <line x1={L} x2={w - R} y1={y(v)} y2={y(v)} stroke="#dde1e8" />
                <text x={L - 5} y={y(v) + 4} textAnchor="end" fill="#5a6478">
                  {v}
                </text>
              </g>
            ))}
            {PLANS.map(([k, , colour, dash]) => (
              <path
                key={k}
                d={r.plans[k].below_by_hour.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("")}
                fill="none"
                stroke={colour}
                strokeWidth={k === "replanned" ? 3 : 2}
                strokeDasharray={dash}
                strokeLinejoin="round"
              />
            ))}
            {at !== null && <line x1={x(at)} x2={x(at)} y1={T - 6} y2={h - B} stroke="#141e3c" />}
            {[0, (n - 1) / 3, (2 * (n - 1)) / 3, n - 1].map((i) => (
              <text key={i} x={x(i)} y={h - 4} textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"} fill="#5a6478">
                {i === 0 ? "Now" : `+${Math.round(i * r.step_h)} h`}
              </text>
            ))}
          </svg>
        )}
      </div>
    </Panel>
  );
}
