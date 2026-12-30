"use client";

import { useState } from "react";
import { Chip, Empty, Panel, Segments } from "@/components/ui/Panel";
import { Paged } from "@/components/ui/Paged";
import { api } from "@/lib/api";
import { pct } from "@/lib/ops";
import { REAL, SIMULATED } from "@/lib/status-real";
import { rupees } from "@/lib/status";
import type { Method } from "@/lib/types";
import { useLoad } from "@/lib/useLoad";

const STAGES = [
  ["paper", "Paper checks"],
  ["road_and_time", "plus road and clock"],
  ["well_meter", "plus well total"],
  ["village_call", "plus village call"],
] as const;

const LIMITS = [
  "Checking by phone worked with human callers. Whether an automated voice does as well is what a pilot must test.",
  "In rural Rajasthan 43.6 percent of women aged 15 and over own a mobile phone, against 78.6 percent of men. Contact lists must include women on purpose.",
  "That dust storms close unpaved roads is our assumption. The engineer can mark the hours of a warning.",
  "A small trained model for dust days did not beat a plain wind gust rule, so the rule is what runs.",
  "The well total covers many trips at once, so it never holds a bill by itself.",
  "The level check needs a load of at least 40 percent of the tank. Most tanks are bigger, so it often says nothing.",
  "One village in the district has no mapped road and is left out of the plan.",
  "Tanker positions follow the plan. No vehicle tracker is connected.",
  "The forecast has no seasonal term, because we have no yearly record of village use.",
  "Whoever can rewrite the whole ledger can also recompute it. A real rollout must publish each day's last fingerprint elsewhere.",
  "This demo keeps its data in a temporary file. A restart of the service clears it.",
];

const show = (value: unknown): string =>
  Array.isArray(value)
    ? value.map(show).join(", ")
    : typeof value === "object" && value
      ? Object.entries(value)
          .map(([k, v]) => `${k} ${v}`)
          .join(", ")
      : typeof value === "number"
        ? value.toLocaleString("en-IN")
        : String(value);

export function MethodPage() {
  const { data, error, retry } = useLoad(api.method);
  if (!data) {
    return (
      <div className="grid flex-1 place-items-center p-4">
        {error ? (
          <div role="alert" className="rounded-md border border-line bg-white p-4 text-center">
            <p className="font-semibold">{error}</p>
            <button type="button" className="btn btn-primary mt-3" onClick={retry}>
              Try again
            </button>
          </div>
        ) : (
          <p role="status" className="text-sm text-ink-500">
            Reading the test results
          </p>
        )}
      </div>
    );
  }
  return (
    <div className="screen s-method">
      <Finding results={data.results} />
      <Stages results={data.results} />
      <Forecast results={data.results} />
      <Voice />
      <Real />
      <Lists method={data} />
    </div>
  );
}

function Finding({ results }: { results: Method["results"] }) {
  const h = results.headline;
  const lab = results.lab?.cases.realistic;
  if (!h || !lab) return null;
  const dry = h.village_days_dry;
  const rows = [
    ["Fixed rota", dry.rota, "bg-[#b9811f]"],
    ["Planner, no calls", dry.planner_no_calls, "bg-indigo-600/50"],
    ["JAL SAKSHI", dry.jal_sakshi, "bg-indigo-600"],
  ] as const;
  const top = Math.max(...rows.map(([, s]) => s.p95));
  return (
    <Panel
      name={`Village-days without water, of ${h.village_days_out_of} (SIMULATED)`}
      title={`Planning cuts dry days from ${Math.round(dry.rota.mean)} to ${Math.round(dry.planner_no_calls.mean)}. The calls cut them to ${Math.round(dry.jal_sakshi.mean)}`}
    >
      <ul className="flex flex-1 flex-col justify-evenly">
        {rows.map(([name, s, tone]) => (
          <li key={name} className="grid grid-cols-[7.5rem_1fr_2.2rem] items-center gap-2 text-[13px]">
            <span>{name}</span>
            <span aria-hidden="true" className="relative h-4">
              <span className={`absolute h-full rounded-r-sm ${tone}`} style={{ width: `${(100 * s.mean) / top}%` }} />
              <span className="absolute top-1/2 h-0.5 bg-indigo-900" style={{ left: `${(100 * s.p5) / top}%`, width: `${(100 * (s.p95 - s.p5)) / top}%` }} />
            </span>
            <b className="text-right text-lg">{Math.round(s.mean)}</b>
          </li>
        ))}
      </ul>
      <p className="rounded bg-stone-50 px-2 py-1 text-[12.5px] leading-4 text-stone-800">
        The cost: {pct(h.honest_held.lab_share.mean)} of honest bills wait for a person, about {rupees(lab.jal_sakshi.rupees_held_honest.mean)} in two weeks. About{" "}
        {Math.round(h.engineer_bills_per_day.mean)} bills a day need the engineer. Thin lines: 9 runs in 10.
      </p>
    </Panel>
  );
}

function Stages({ results }: { results: Method["results"] }) {
  const h = results.headline;
  if (!h) return null;
  const s = h.recall_by_stage;
  return (
    <Panel name="False trips flagged at each step of checking (SIMULATED)" title={`Paper finds ${pct(s.paper.recall)} of planted false trips, all eight checks find ${pct(s.village_call.recall)}`}>
      <table className="my-auto w-full text-[13px]">
        <thead>
          <tr className="text-left text-ink-500">
            <th className="font-semibold">Checks in use</th>
            <th className="w-[42%] font-semibold">Flagged</th>
            <th className="text-right font-semibold">Honest, not paid at once</th>
          </tr>
        </thead>
        <tbody>
          {STAGES.map(([key, name]) => (
            <tr key={key} className="border-t border-line">
              <th scope="row" className="py-1 text-left font-normal">
                {name}
              </th>
              <td>
                <span className="flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-3 rounded-r-sm bg-indigo-600" style={{ width: `${72 * s[key].recall}%` }} />
                  <b>{pct(s[key].recall)}</b>
                </span>
              </td>
              <td className="text-right">{pct(s[key].false_hold_share)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

function Forecast({ results }: { results: Method["results"] }) {
  const f = results.forecast;
  const t = results.timing;
  if (!f) return null;
  const top = 0.08;
  return (
    <Panel name="Forecast against the simulator's true levels (SIMULATED)" title={`The forecast is ${(100 * f.by_hour[f.by_hour.length - 1].mean_error_share).toFixed(1)}% of a tank off, two days ahead`}>
      <ul className="flex min-h-0 flex-1 items-end gap-3 px-1 pt-1 text-center text-[12.5px]">
        {f.by_hour.map((b) => (
          <li key={b.hour} className="flex h-full flex-1 flex-col justify-end">
            <b>{(100 * b.mean_error_share).toFixed(1)}%</b>
            <span aria-hidden="true" className="rounded-t-sm bg-indigo-600" style={{ height: `${(62 * b.mean_error_share) / top}%` }} />
            <span className="border-t border-line text-ink-500">{b.hour} h</span>
          </li>
        ))}
      </ul>
      <p className="pt-1 text-[12.5px] leading-4 text-ink-500">
        {(100 * f.inside_band).toFixed(1)}% of true levels fall inside the {pct(f.band)} band, so the band is wider than it needs to be.
        {t && ` A three-day plan takes ${t.plan_p50_s.toFixed(2)} s, a replan ${t.replan_p50_s.toFixed(2)} s, 20 simulated runs ${t.simulate_p50_s.toFixed(1)} s.`}
      </p>
    </Panel>
  );
}

const VOICE = [
  ["The console", 18, 0, 2],
  ["Word list alone", 17, 1, 2],
] as const;

function Voice() {
  return (
    <Panel name="Spoken answers, 20 recordings, 30 December 2026 (REAL)" title="The console read 18 of 20 replies right, none wrong, and asked again on 2">
      <div className="flex flex-1 flex-col justify-evenly text-[13px]">
        {VOICE.map(([name, right, wrong, again]) => (
          <div key={name} className="grid grid-cols-[7.5rem_1fr] items-center gap-2">
            <span>{name}</span>
            <span className="flex h-6 gap-0.5 text-[12.5px] font-bold">
              <span className="grid place-items-center rounded-sm bg-water-600 text-white" style={{ width: `${right * 5}%` }}>
                {right} right
              </span>
              {wrong > 0 && (
                <span className="grid place-items-center rounded-sm bg-madder-600 text-white" style={{ width: `${wrong * 5}%` }}>
                  {wrong}
                </span>
              )}
              <span className="grid place-items-center rounded-sm bg-stone-400 text-indigo-900" style={{ width: `${again * 5}%` }}>
                {again}
              </span>
            </span>
          </div>
        ))}
        <p className="text-[12.5px] leading-4 text-ink-500">
          Red: wrong. Gold: asked again. One speaker, a team member, on a phone and not on a telephone line. This is not an accuracy rate for villagers. The word
          list has since learned the phrase it got wrong. Marwari is untested.
        </p>
      </div>
    </Panel>
  );
}

function Real() {
  return (
    <Panel name="What is real and what is not" title="Places, roads, weather and voice are real. The fleet and bills are not">
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-3 text-[12.5px] leading-[15px]">
        {(
          [
            ["REAL", "good", REAL],
            ["SIMULATED", "warn", SIMULATED],
          ] as const
        ).map(([kind, tone, rows]) => (
          <div key={kind}>
            <Chip tone={tone}>{kind}</Chip>
            <ul className="mt-1">
              {rows.map((r) => (
                <li key={r} className="border-t border-line py-1">
                  {r}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Panel>
  );
}

const TABS = [
  ["limits", "Limits"],
  ["assumptions", "Assumptions"],
] as const;

function Lists({ method }: { method: Method }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("limits");
  return (
    <Panel
      name="Limits and assumptions"
      title={tab === "limits" ? `${LIMITS.length} limits before a pilot` : `${method.assumptions.length} assumptions, as the code uses them`}
      aside={<Segments label="Show" value={tab} options={TABS} onChange={setTab} />}
    >
      {tab === "limits" ? (
        <Paged key="limits" items={LIMITS} row={50} label="Limits" empty="">
          {(l) => <p className="flex h-full items-center text-[12.5px] leading-4">{l}</p>}
        </Paged>
      ) : method.assumptions.length ? (
        <Paged key="assumptions" items={method.assumptions} row={42} label="Assumptions" empty="">
          {(a) => (
            <div className="flex h-full items-center justify-between gap-2 text-[12.5px] leading-4">
              <span>
                <b className="font-semibold">{a.name}</b>
                <span className="block text-ink-500">{a.basis}</span>
              </span>
              <span className="line-clamp-2 max-w-[55%] text-right">
                {show(a.value)} <span className="text-ink-500">{a.unit}</span>
              </span>
            </div>
          )}
        </Paged>
      ) : (
        <Empty>No assumptions were sent.</Empty>
      )}
    </Panel>
  );
}
