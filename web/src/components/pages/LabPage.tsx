"use client";

import { Pause, Play } from "@phosphor-icons/react";
import { useCallback, useEffect, useState } from "react";
import { DocPage, Tag, Title, Waiting } from "@/components/DocPage";
import { api } from "@/lib/api";
import { rupees } from "@/lib/status";
import type { LabResult, LabSettings, Method, Metrics } from "@/lib/types";
import { useLoad } from "@/lib/useLoad";
import { useWords } from "@/lib/useWords";
import { DistrictMap } from "./DistrictMap";
import { Finding } from "./Finding";

const DEFAULTS: LabSettings = { heat: 0, tankers: 8, storm_days: 2, false_rate: 0.1, seed: 1 };

export function LabPage() {
  const { w } = useWords();
  const [draft, setDraft] = useState(DEFAULTS);
  const [run, setRun] = useState(DEFAULTS);
  const load = useCallback(() => api.lab(run), [run]);
  const { data, error, retry } = useLoad(load);
  const method = useLoad(api.method);
  const running = !error && (!data || JSON.stringify(pick(data.settings)) !== JSON.stringify(run));
  const changed = JSON.stringify(draft) !== JSON.stringify(run);

  const sliders = [
    ["heat", "Extra heat", 0, 5, 0.5, (v: number) => `+${v} °C each day`],
    ["tankers", `${w("tankers", true)}`, 4, 12, 1, (v: number) => `${v} ${w("tankers")}`],
    ["storm_days", `${w("storm", true)} days`, 0, 5, 1, (v: number) => `${v} of 14`],
    ["false_rate", "False trips", 0, 0.3, 0.05, (v: number) => `${Math.round(v * 100)} percent`],
  ] as const;

  return (
    <DocPage>
      <Title sub="The same villages, weather, storms and false trips, run for 14 days with a fixed rota and with JAL SAKSHI. Move a slider and run it again.">
        Fourteen days, two ways of sending {w("tankers")}
      </Title>
      <form
        className="grid gap-4 rounded-md border border-line bg-white p-4 sm:grid-cols-2 lg:grid-cols-[repeat(4,1fr)_auto_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          setRun(draft);
        }}
      >
        {sliders.map(([key, name, min, max, step, show]) => (
          <label key={key} className="block text-sm">
            <span className="flex justify-between gap-2">
              <span className="font-semibold">{name}</span>
              <span className="text-ink-500">{show(draft[key])}</span>
            </span>
            <input
              type="range"
              min={min}
              max={max}
              step={step}
              value={draft[key]}
              onChange={(e) => setDraft({ ...draft, [key]: Number(e.target.value) })}
              className="mt-2 w-full accent-indigo-600"
            />
          </label>
        ))}
        <label className="block text-sm">
          <span className="font-semibold">Seed</span>
          <input
            type="number"
            min={1}
            max={9999}
            required
            value={draft.seed}
            onChange={(e) => setDraft({ ...draft, seed: Math.round(Number(e.target.value)) })}
            className="mt-1 block min-h-9 w-24 rounded-md border border-line px-2"
          />
        </label>
        <button type="submit" className="btn btn-primary self-end" disabled={running}>
          {running ? "Running" : "Run"}
        </button>
      </form>
      <p role="status" className="mt-2 min-h-5 text-sm text-ink-500">
        {running ? "Running 14 days" : changed ? "The results below are for the last run." : ""}
      </p>
      {data && !error ? (
        <Run key={JSON.stringify(data.settings)} data={data} method={method.data} />
      ) : (
        <Waiting error={error} onRetry={retry} what="run" />
      )}
      {method.data && (
        <div className="mt-6">
          <Finding results={method.data.results} />
        </div>
      )}
    </DocPage>
  );
}

const pick = (s: LabSettings): LabSettings => ({
  heat: s.heat,
  tankers: s.tankers,
  storm_days: s.storm_days,
  false_rate: s.false_rate,
  seed: s.seed,
});

function Run({ data, method }: { data: LabResult; method: Method | null }) {
  const { w } = useWords();
  const days = data.arms.rota.days.length;
  const [day, setDay] = useState(0);
  const [playing, setPlaying] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      if (day + 1 >= days) setPlaying(false);
      else setDay(day + 1);
    }, 700);
    return () => clearTimeout(timer);
  }, [playing, day, days]);

  const toggle = () => {
    if (!playing && day + 1 >= days) setDay(0);
    setPlaying(!playing);
  };
  const storm = data.arms.rota.days[day].storm;

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-quiet" onClick={toggle}>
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
          className="min-w-32 flex-1 accent-indigo-600"
        />
        <p className="text-base font-semibold">
          Day {day + 1} of {days}
          <span className={`ml-2 rounded-md px-2 py-0.5 text-sm ${storm ? "bg-stone-400 text-indigo-900" : "invisible"}`}>
            {w("storm", true)}
          </span>
        </p>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {(
          [
            ["rota", "Fixed rota"],
            ["jal_sakshi", "JAL SAKSHI"],
          ] as const
        ).map(([arm, name]) => {
          const soFar = data.arms[arm].days.slice(0, day + 1).reduce((n, d) => n + d.villages.filter((v) => v.dry).length, 0);
          return (
            <figure key={arm}>
              <figcaption className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="text-lg font-bold">{name}</span>
                <span className="text-sm text-ink-500">
                  <b className="text-xl text-madder-600">{soFar}</b> dry village-days so far
                </span>
              </figcaption>
              <DistrictMap day={data.arms[arm].days[day]} label={name} />
            </figure>
          );
        })}
      </div>
      <p className="mt-2 text-sm text-ink-500">
        Circles fill with the water left. A red cross is a {w("village")} that ran dry that day. Squares are{" "}
        {w("wells")}. Road data © OpenStreetMap contributors. <Tag kind="SIMULATED" />
      </p>
      <p className="mt-4 text-sm text-ink-500">
        This page runs a quicker, simplified planner. The live service and the figures at the foot of the page use the
        whole-number one.
      </p>
      <Bars data={data} method={method} />
    </>
  );
}

const GROUPS: { title: string; metrics: [keyof Metrics, string, (v: number) => string][] }[] = [
  {
    title: "Water",
    metrics: [
      ["village_days_dry", "Village-days dry (fewer is better)", (v) => v.toFixed(0)],
      ["litres_per_tanker_hour", "Litres poured per tanker hour (more is better)", (v) => Math.round(v).toLocaleString("en-IN")],
      ["litres_over_limit", "Litres pumped above a well's limit", (v) => Math.round(v).toLocaleString("en-IN")],
    ],
  },
  {
    title: "Money: the saving and its cost",
    metrics: [
      ["rupees_paid_undelivered", "Paid for water that never came", rupees],
      ["rupees_held_honest", "Honest bills held, waiting for an engineer", rupees],
    ],
  },
];

function Bars({ data, method }: { data: LabResult; method: Method | null }) {
  // The ranges are for the same quick planner this page runs.
  const ranges = method?.results.lab?.cases.realistic;
  return (
    <div className="mt-6 grid gap-4 lg:grid-cols-2">
      {GROUPS.map((group) => (
        <section key={group.title} className="rounded-md border border-line bg-white p-4">
          <h2 className="text-lg font-bold">{group.title}</h2>
          {group.metrics.map(([key, name, show]) => {
            const top = Math.max(1, data.arms.rota.metrics[key], data.arms.jal_sakshi.metrics[key]);
            return (
              <div key={key} className="mt-4">
                <h3 className="text-sm font-semibold">{name}</h3>
                {(
                  [
                    ["rota", "Rota", "bg-ink-500"],
                    ["jal_sakshi", "JAL SAKSHI", "bg-indigo-600"],
                  ] as const
                ).map(([arm, label, colour]) => (
                  <div key={arm} className="mt-1 grid grid-cols-[6.5rem_1fr_5.5rem] items-center gap-2 text-sm">
                    <span>{label}</span>
                    <span aria-hidden="true" className="h-3">
                      <span
                        className={`block h-3 rounded-r-sm ${colour}`}
                        style={{ width: `${(data.arms[arm].metrics[key] / top) * 100}%` }}
                      />
                    </span>
                    <span className="text-right font-bold">{show(data.arms[arm].metrics[key])}</span>
                  </div>
                ))}
                <p className="mt-1 text-xs text-ink-500">
                  Rota that waits out storms: {show(data.arms.storm_rota.metrics[key])}.
                  {ranges &&
                    ` Over 20 seeds at the usual settings, nine runs in ten fall between: rota ${show(ranges.rota[key].p5)} to ${show(ranges.rota[key].p95)}, JAL SAKSHI ${show(ranges.jal_sakshi[key].p5)} to ${show(ranges.jal_sakshi[key].p95)}.`}
                </p>
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
