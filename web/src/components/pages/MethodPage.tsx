"use client";

import { useState } from "react";
import { Loading } from "@/components/screens/Loading";
import { Empty, Key, Panel, Segments, Tag } from "@/components/ui/Panel";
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
  const { data, error, retry } = useLoad("method", api.method);
  if (!data) {
    return error ? (
      <div className="grid flex-1 place-items-center p-4">
        <div role="alert" className="panel max-w-sm items-center gap-3 p-6 text-center">
          <h2 className="text-title font-semibold">The test results could not be read</h2>
          <p className="text-body text-ink-500">{error}</p>
          <button type="button" className="btn btn-primary" onClick={retry}>
            Try again
          </button>
        </div>
      </div>
    ) : (
      <Loading kind="s-method" areas={["", "", "", "", "", ""]} />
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
    ["Planner, no calls", dry.planner_no_calls, "bg-indigo-100"],
    ["JAL SAKSHI", dry.jal_sakshi, "bg-indigo-600"],
  ] as const;
  const top = Math.max(...rows.map(([, s]) => s.p95));
  return (
    <Panel
      name={`Village-days without water, of ${h.village_days_out_of}`}
      kind="SIMULATED"
      title={`Planning cuts dry days from ${Math.round(dry.rota.mean)} to ${Math.round(dry.planner_no_calls.mean)}. The calls cut them to ${Math.round(dry.jal_sakshi.mean)}`}
    >
      <ul className="flex flex-1 flex-col justify-evenly">
        {rows.map(([name, s, tone]) => (
          <li key={name} className="grid grid-cols-[7.2rem_1fr_2.4rem] items-center gap-2 text-body">
            <span>{name}</span>
            <span aria-hidden="true" className="relative h-5">
              <span className={`absolute h-full rounded-[4px] ${tone}`} style={{ width: `${(100 * s.mean) / top}%` }} />
              <span className="absolute top-1/2 h-px bg-indigo-900" style={{ left: `${(100 * s.p5) / top}%`, width: `${(100 * (s.p95 - s.p5)) / top}%` }} />
            </span>
            <b className="text-right text-figure font-medium tracking-[-0.02em]">{Math.round(s.mean)}</b>
          </li>
        ))}
      </ul>
      <p className="rounded-md bg-stone-50 px-3 py-2 text-note text-stone-800">
        <b className="font-medium">The cost.</b> {pct(h.honest_held.lab_share.mean)} of honest bills wait for a person, about {rupees(lab.jal_sakshi.rupees_held_honest.mean)} in two weeks. About{" "}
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
    <Panel name="Each step of checking" kind="SIMULATED" title={`Paper finds ${pct(s.paper.recall)} of planted false trips, all eight checks find ${pct(s.village_call.recall)}`}>
      <ol className="flex flex-1 flex-col justify-evenly">
        {STAGES.map(([key, name]) => (
          <li key={key} className="grid grid-cols-[8.2rem_1fr_2.8rem] items-center gap-x-2 text-body">
            <span>{name}</span>
            <span aria-hidden="true">
              <span className="block h-3 rounded-full bg-cloth-50">
                <span className="block h-full rounded-full bg-indigo-600" style={{ width: `${100 * s[key].recall}%` }} />
              </span>
              <span className="mt-1 block h-1.5 rounded-full bg-cloth-50">
                <span className="block h-full min-w-[2px] rounded-full bg-stone-400" style={{ width: `${100 * s[key].false_hold_share}%` }} />
              </span>
            </span>
            <span className="text-right">
              <b className="block text-title font-semibold leading-4">
                <span className="sr-only">Flagged </span>
                {pct(s[key].recall)}
              </b>
              <span className="block text-micro text-ink-500">
                <span className="sr-only">Honest bills not paid at once </span>
                {pct(s[key].false_hold_share)}
              </span>
            </span>
          </li>
        ))}
      </ol>
      <p className="flex flex-wrap gap-x-4 pt-1">
        <Key colour="#2c4a9e" name="False trips flagged" />
        <Key colour="#d9a441" name="Honest bills not paid at once" />
      </p>
    </Panel>
  );
}

function Forecast({ results }: { results: Method["results"] }) {
  const f = results.forecast;
  const t = results.timing;
  if (!f) return null;
  const top = 0.08;
  return (
    <Panel name="Mean error by hours ahead, against the simulator" kind="SIMULATED" title={`The forecast is ${(100 * f.by_hour[f.by_hour.length - 1].mean_error_share).toFixed(1)}% of a tank off, two days ahead`}>
      <ul className="flex min-h-0 flex-1 items-end gap-4 px-2 pt-1 text-center text-note">
        {f.by_hour.map((b) => (
          <li key={b.hour} className="flex h-full flex-1 flex-col justify-end">
            <b className="text-title font-semibold">{(100 * b.mean_error_share).toFixed(1)}%</b>
            <span aria-hidden="true" className="rounded-t-[4px] bg-indigo-600" style={{ height: `${(70 * b.mean_error_share) / top}%` }} />
            <span className="border-t border-line-strong pt-0.5 text-ink-500">{b.hour} h</span>
          </li>
        ))}
      </ul>
      <p className="pt-2 text-note text-ink-500">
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
    <Panel name="20 recordings, 28 December 2026" kind="REAL" title="The console read 18 of 20 replies right, none wrong, and asked again on 2">
      <div className="flex flex-1 flex-col justify-evenly text-body">
        {VOICE.map(([name, right, wrong, again]) => (
          <div key={name}>
            <p className="flex justify-between">
              <span className={name === "The console" ? "font-medium" : ""}>{name}</span>
              <span className="text-note text-ink-500">
                {right} right, {wrong} wrong, {again} asked again
              </span>
            </p>
            {/* One mark for each recording. */}
            <span aria-hidden="true" className="mt-1 grid grid-cols-[repeat(20,minmax(0,1fr))] gap-1">
              {Array.from({ length: 20 }, (_, i) => (
                <span key={i} className={`h-4 rounded-[3px] ${i < right ? "bg-water-600" : i < right + wrong ? "bg-madder-600" : "bg-stone-400"}`} />
              ))}
            </span>
          </div>
        ))}
        <p className="text-note text-ink-500">
          One speaker, a team member, on a phone and not on a telephone line. This is not an accuracy rate for villagers. The word
          list has since learned the phrase it got wrong. Marwari is untested.
        </p>
      </div>
    </Panel>
  );
}

function Real() {
  return (
    <Panel name="What is real and what is not" title="Places, roads, weather and voice are real. The fleet and bills are not">
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-5 text-note">
        {(
          [
            ["REAL", REAL],
            ["SIMULATED", SIMULATED],
          ] as const
        ).map(([kind, rows]) => (
          <div key={kind}>
            <Tag kind={kind} />
            <ul className="mt-1">
              {rows.map((r) => (
                <li key={r} className="border-t border-line py-1.5">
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
          {(l) => <p className="flex h-full items-center text-note">{l}</p>}
        </Paged>
      ) : method.assumptions.length ? (
        <Paged key="assumptions" items={method.assumptions} row={42} label="Assumptions" empty="">
          {(a) => (
            <div className="flex h-full items-center justify-between gap-2 text-note">
              <span>
                <b className="font-medium">{a.name}</b>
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
