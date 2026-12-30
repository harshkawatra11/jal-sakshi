"use client";

import { Pause, Play } from "@phosphor-icons/react";
import { useCallback, useEffect, useState } from "react";
import { Empty, Panel } from "@/components/ui/Panel";
import { DistrictMap } from "@/components/pages/DistrictMap";
import { api } from "@/lib/api";
import { kl } from "@/lib/ops";
import { rupees } from "@/lib/status";
import type { LabResult, LabSettings, Method, Metrics } from "@/lib/types";
import { useLoad } from "@/lib/useLoad";
import { LabTabs } from "./LabTabs";
import type { LabView } from "./LabScreen";

const DEFAULTS: LabSettings = { heat: 0, tankers: 8, storm_days: 2, false_rate: 0.1, seed: 1 };

const SLIDERS = [
  ["heat", "Extra heat", 0, 5, 0.5, (v: number) => `+${v} °C`],
  ["tankers", "Tankers", 4, 12, 1, (v: number) => `${v}`],
  ["storm_days", "Storm days", 0, 5, 1, (v: number) => `${v} of 14`],
  ["false_rate", "False trips", 0, 0.3, 0.05, (v: number) => `${Math.round(v * 100)}%`],
] as const;

const same = (a: LabSettings, b: LabSettings) => SLIDERS.every(([k]) => a[k] === b[k]) && a.seed === b.seed;

export function FourteenDays({ onView }: { onView: (v: LabView) => void }) {
  const [draft, setDraft] = useState(DEFAULTS);
  const [run, setRun] = useState(DEFAULTS);
  const load = useCallback(() => api.lab(run), [run]);
  const { data, error, retry } = useLoad(load);
  const method = useLoad(api.method);
  const running = !error && (!data || !same(data.settings, run));
  return (
    <div className="screen s-weeks">
      <Panel name="14 days, rota against JAL SAKSHI" title="The same weather and the same luck for both">
        <form
          className="flex flex-1 flex-col gap-3 pt-1 text-[13px]"
          onSubmit={(e) => {
            e.preventDefault();
            if (error) retry();
            setRun({ ...draft });
          }}
        >
          <LabTabs value="weeks" onChange={onView} />
          {SLIDERS.map(([key, name, min, max, step, show]) => (
            <label key={key} className="block">
              <span className="flex justify-between gap-2">
                <span className="font-semibold">{name}</span>
                <span className="font-bold text-indigo-600">{show(draft[key])}</span>
              </span>
              <input type="range" min={min} max={max} step={step} value={draft[key]} onChange={(e) => setDraft({ ...draft, [key]: Number(e.target.value) })} className="mt-1 w-full accent-indigo-600" />
            </label>
          ))}
          <label className="font-semibold">
            Seed
            <input
              type="number"
              min={1}
              max={9999}
              required
              value={draft.seed}
              onChange={(e) => setDraft({ ...draft, seed: Math.round(Number(e.target.value)) })}
              className="mt-0.5 block min-h-8 w-24 rounded-md border border-line px-2 font-normal"
            />
          </label>
          <button type="submit" className="btn btn-primary" disabled={running}>
            <Play aria-hidden="true" weight="fill" /> {running ? "Running" : "Run"}
          </button>
          <p role="status" className="text-[12.5px] leading-4 text-ink-500">
            {error ?? (running ? "Planning 14 mornings, a few seconds." : !same(draft, run) ? "The results are for the last run." : "One run. The mean of 20 is on the right.")}
          </p>
        </form>
      </Panel>
      {data && !error ? <Weeks key={JSON.stringify(data.settings)} data={data} /> : <Panel name="Day by day" title={error ? "The run did not finish" : "Running 14 days"}><Empty>{error ?? "Both arms run on the same storms and false trips."}</Empty></Panel>}
      <Scores data={data} method={method.data} />
    </div>
  );
}

const ARMS = [
  ["rota", "Fixed rota"],
  ["jal_sakshi", "JAL SAKSHI"],
] as const;

function Weeks({ data }: { data: LabResult }) {
  const days = data.arms.rota.days.length;
  const [day, setDay] = useState(0);
  const [playing, setPlaying] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => (day + 1 >= days ? setPlaying(false) : setDay(day + 1)), 700);
    return () => clearTimeout(timer);
  }, [playing, day, days]);
  const dry = (arm: "rota" | "jal_sakshi", to = days) => data.arms[arm].days.slice(0, to).reduce((n, d) => n + d.villages.filter((v) => v.dry).length, 0);
  return (
    <Panel name="Day by day (SIMULATED)" title={`Villages ran dry on ${dry("rota")} village-days with the rota and ${dry("jal_sakshi")} with JAL SAKSHI in this run`}>
      <div className="flex items-center gap-2 text-[13px]">
        <button
          type="button"
          className="btn btn-quiet !min-h-8 !px-3"
          onClick={() => {
            if (!playing && day + 1 >= days) setDay(0);
            setPlaying(!playing);
          }}
        >
          {playing ? <Pause aria-hidden="true" weight="fill" /> : <Play aria-hidden="true" weight="fill" />}
          {playing ? "Pause" : "Play"}
        </button>
        <input
          type="range"
          min={0}
          max={days - 1}
          value={day}
          aria-label="Day"
          aria-valuetext={`Day ${day + 1} of ${days}`}
          onChange={(e) => {
            setPlaying(false);
            setDay(Number(e.target.value));
          }}
          className="min-w-20 flex-1 accent-indigo-600"
        />
        <b className="w-40 text-right">
          Day {day + 1} of {days}
          {data.arms.rota.days[day].storm ? ", storm" : ""}
        </b>
      </div>
      <div className="mt-1 grid min-h-0 flex-1 grid-cols-2 gap-2">
        {ARMS.map(([arm, name]) => (
          <figure key={arm} className="flex min-h-0 min-w-0 flex-col">
            <figcaption className="flex items-baseline justify-between text-[13px]">
              <b>{name}</b>
              <span className="text-ink-500">
                <b className="text-base text-madder-600">{dry(arm, day + 1)}</b> dry so far
              </span>
            </figcaption>
            <div className="min-h-0 flex-1 [&>svg]:h-full">
              <DistrictMap day={data.arms[arm].days[day]} label={name} />
            </div>
          </figure>
        ))}
      </div>
      <p className="pt-1 text-[12px] text-ink-500">Circles fill with the water left. A red cross is a village that ran dry that day. Roads © OpenStreetMap contributors.</p>
    </Panel>
  );
}

const METRICS: [keyof Metrics, string, (v: number) => string][] = [
  ["village_days_dry", "Dry village-days, of 308", (v) => v.toFixed(0)],
  ["litres_over_limit", "Pumped over a well's limit", kl],
  ["litres_per_tanker_hour", "Litres for each tanker hour", (v) => Math.round(v).toLocaleString("en-IN")],
  ["rupees_paid_undelivered", "Paid for water that never came", rupees],
  ["rupees_held_honest", "Honest bills held for a check", rupees],
];

function Scores({ data, method }: { data: LabResult | null; method: Method | null }) {
  const lab = method?.results.lab?.cases;
  const head = method?.results.headline?.village_days_dry;
  const mean = lab?.realistic;
  return (
    <Panel
      name="Mean of 20 runs at the usual settings, with this run beside it"
      title={head ? `Dry village-days fall from ${Math.round(head.rota.mean)} to ${Math.round(head.jal_sakshi.mean)}, and honest bills wait longer` : "Reading the evaluation"}
    >
      {mean && head && (
        <div className="flex min-h-0 flex-1 flex-col justify-evenly text-[13px]">
          {METRICS.map(([key, name, show]) => {
            const top = Math.max(1, mean.rota[key].p95, mean.jal_sakshi[key].p95);
            return (
              <div key={key}>
                <h3 className="font-semibold leading-[18px]">{name}</h3>
                {ARMS.map(([arm, label]) => {
                  const m = mean[arm][key];
                  return (
                    <div key={arm} className="grid grid-cols-[5.4rem_1fr_4.6rem_4.6rem] items-center gap-2 leading-[18px]">
                      <span className="text-ink-500">{label}</span>
                      <span aria-hidden="true" className="relative h-2.5">
                        <span className={`absolute h-full rounded-r-sm ${arm === "rota" ? "bg-[#b9811f]" : "bg-indigo-600"}`} style={{ width: `${(100 * m.mean) / top}%` }} />
                        <span className="absolute top-1/2 h-px bg-indigo-900" style={{ left: `${(100 * m.p5) / top}%`, width: `${(100 * (m.p95 - m.p5)) / top}%` }} />
                      </span>
                      <b className="text-right">{show(m.mean)}</b>
                      <span className="text-right text-ink-500">{data ? show(data.arms[arm].metrics[key]) : ""}</span>
                    </div>
                  );
                })}
              </div>
            );
          })}
          <p className="rounded bg-stone-50 px-2 py-1 text-[12.5px] leading-4 text-stone-800">
            The planner alone, with no village calls, still leaves {Math.round(head.planner_no_calls.mean)} dry village-days. Thin lines: 9 runs in 10.
          </p>
        </div>
      )}
    </Panel>
  );
}
