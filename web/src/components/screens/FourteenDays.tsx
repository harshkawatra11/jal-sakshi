"use client";

import { Pause, Play } from "@phosphor-icons/react";
import { useCallback, useEffect, useState } from "react";
import { Empty, Key, Panel } from "@/components/ui/Panel";
import { useSize } from "@/lib/useSize";
import { DistrictMap } from "@/components/pages/DistrictMap";
import { api } from "@/lib/api";
import { kl } from "@/lib/ops";
import { rupees } from "@/lib/status";
import type { LabResult, LabSettings, Method, Metrics } from "@/lib/types";
import { useLoad } from "@/lib/useLoad";
import { Presets, Slider } from "./Disruption";
import { LabTabs } from "./LabTabs";
import type { LabView } from "./LabScreen";

const DEFAULTS: LabSettings = { heat: 0, tankers: 8, storm_days: 2, false_rate: 0.1, seed: 1 };

const PRESETS: [string, LabSettings][] = [
  ["Usual settings", DEFAULTS],
  ["3 °C hotter", { ...DEFAULTS, heat: 3 }],
  ["Only 6 tankers", { ...DEFAULTS, tankers: 6 }],
  ["Five storm days", { ...DEFAULTS, storm_days: 5 }],
];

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
  const { data, error, retry } = useLoad(`lab:${JSON.stringify(run)}`, load);
  const method = useLoad("method", api.method);
  const running = !error && (!data || !same(data.settings, run));
  return (
    <div className="screen s-weeks">
      <Panel className="is-auto" name="Same weather and luck for both" title="Rota against JAL SAKSHI">
        <LabTabs value="weeks" onChange={onView} />
        <form
          className="flex flex-1 flex-col gap-4 pt-4 text-body"
          onSubmit={(e) => {
            e.preventDefault();
            if (error) retry();
            setRun({ ...draft });
          }}
        >
          {SLIDERS.map(([key, name, min, max, step, show]) => (
            <Slider key={key} name={name} show={show(draft[key])} min={min} max={max} step={step} value={draft[key]} onChange={(v) => setDraft({ ...draft, [key]: v })} />
          ))}
          <label className="font-medium">
            Seed
            <input
              type="number"
              min={1}
              max={9999}
              required
              value={draft.seed}
              onChange={(e) => setDraft({ ...draft, seed: Math.round(Number(e.target.value)) })}
              className="field mt-1 block w-full font-normal"
            />
          </label>
          <div className="border-t border-line pt-3">
          <button type="submit" className="btn btn-primary btn-full" disabled={running}>
            <Play aria-hidden="true" weight="fill" /> {running ? "Running" : "Run"}
          </button>
          <p role="status" className="mt-1.5 min-h-8 text-note text-ink-500">
            {error ?? (running ? "Planning 14 mornings, a few seconds." : !same(draft, run) ? "The results are for the last run." : "One run. The mean of 20 is on the right.")}
          </p>
          </div>
          <Presets
            items={PRESETS}
            off={running}
            same={(s) => same(s, draft)}
            onPick={(s) => {
              setDraft(s);
              setRun(s);
            }}
          />
        </form>
      </Panel>
      {data && !error ? (
        <Weeks key={JSON.stringify(data.settings)} data={data} />
      ) : (
        <Panel name="Day by day" title={error ? "The run did not finish" : "Running 14 days"}>
          {error ? <Empty>{error}</Empty> : <span aria-hidden="true" className="bone min-h-0 flex-1 opacity-60" />}
        </Panel>
      )}
      <Scores data={data} method={method.data} />
    </div>
  );
}

const ARMS = [
  ["rota", "Fixed rota"],
  ["jal_sakshi", "JAL SAKSHI"],
] as const;
const ARM_COLOUR = { rota: "#b9811f", jal_sakshi: "#2c4a9e" };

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
    <Panel
      name="Day by day"
      kind="SIMULATED"
      title={`Villages ran dry on ${dry("rota")} village-days with the rota and ${dry("jal_sakshi")} with JAL SAKSHI in this run`}
      aside={
        <button
          type="button"
          className="btn btn-quiet w-[84px]"
          onClick={() => {
            if (!playing && day + 1 >= days) setDay(0);
            setPlaying(!playing);
          }}
        >
          {playing ? <Pause aria-hidden="true" weight="fill" /> : <Play aria-hidden="true" weight="fill" />}
          {playing ? "Pause" : "Play"}
        </button>
      }
    >
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-3">
        {ARMS.map(([arm, name]) => (
          <figure key={arm} className="flex min-h-0 min-w-0 flex-col">
            <figcaption className="flex items-baseline justify-between">
              <Key colour={ARM_COLOUR[arm]} name={name} />
              <span className="text-note text-ink-500">
                <b className="text-figure font-medium text-madder-600">{dry(arm, day + 1)}</b> dry so far
              </span>
            </figcaption>
            <div className="min-h-0 flex-1 rounded-md bg-cloth-25 [&>svg]:h-full">
              <DistrictMap day={data.arms[arm].days[day]} label={name} />
            </div>
          </figure>
        ))}
      </div>
      <p className="py-1.5 text-note text-ink-500">Circles fill with the water left. A red cross is a village that ran dry that day. Roads © OpenStreetMap contributors.</p>
      <Days data={data} day={day} />
      <label className="flex items-center gap-3 text-note">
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
          className="min-w-20 flex-1"
        />
        <b className="w-32 text-right font-medium">
          Day {day + 1} of {days}
          {data.arms.rota.days[day].storm ? ", storm" : ""}
        </b>
      </label>
    </Panel>
  );
}

/** Dry villages each day, one pair of columns a day. The storm days are shaded. */
function Days({ data, day }: { data: LabResult; day: number }) {
  const [ref, { w, h }] = useSize();
  const count = (arm: "rota" | "jal_sakshi") => data.arms[arm].days.map((d) => d.villages.filter((v) => v.dry).length);
  const bars = ARMS.map(([arm]) => [arm, count(arm)] as const);
  const top = Math.max(4, ...bars.flatMap(([, v]) => v));
  const n = bars[0][1].length;
  const cw = w / n;
  const y = (v: number) => h - 18 - (v / top) * (h - 48);
  return (
    <div ref={ref} className="h-[27%] min-h-[96px]">
      {w > 0 && h > 0 && (
        <svg width={w} height={h} role="img" aria-label={`Villages dry each day. Rota: ${bars[0][1].join(", ")}. JAL SAKSHI: ${bars[1][1].join(", ")}.`} className="block text-micro">
          {data.arms.rota.days.map((d, i) => (
            <g key={i}>
              {d.storm && <rect x={i * cw} y={0} width={cw} height={h - 18} fill="#f3e0b8" opacity={0.7} />}
              {d.storm && cw > 34 && (
                <text x={(i + 0.5) * cw} y={11} textAnchor="middle" fill="#75500e">
                  storm
                </text>
              )}
              {i === day && <rect x={i * cw + 1} y={0.75} width={cw - 2} height={h - 1.5} rx={6} fill="none" stroke="#2c4a9e" strokeWidth={1.5} />}
              {bars.map(([arm, v], k) => {
                const bw = Math.min(16, cw / 3);
                const x = (i + 0.5) * cw + (k ? 1 : -bw - 1);
                return (
                  <g key={arm} opacity={i <= day ? 1 : 0.28}>
                    <rect x={x} y={v[i] ? y(v[i]) : h - 19.5} width={bw} height={v[i] ? h - 18 - y(v[i]) : 1.5} rx={v[i] ? 2 : 0} fill={ARM_COLOUR[arm]} />
                    {v[i] > 0 && (
                      <text x={x + bw / 2} y={y(v[i]) - 3} textAnchor="middle" fill="#182036">
                        {v[i]}
                      </text>
                    )}
                  </g>
                );
              })}
              <text x={(i + 0.5) * cw} y={h - 5} textAnchor="middle" fill="#596378">
                {i + 1}
              </text>
            </g>
          ))}
        </svg>
      )}
    </div>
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
      name="Mean of 20 runs. Grey: this run"
      kind="SIMULATED"
      title={head ? `Dry village-days fall from ${Math.round(head.rota.mean)} to ${Math.round(head.jal_sakshi.mean)}, and honest bills wait longer` : "Reading the evaluation"}
    >
      {mean && head && (
        <div className="flex min-h-0 flex-1 flex-col justify-between text-note">
          {METRICS.map(([key, name, show]) => {
            const top = Math.max(1, mean.rota[key].p95, mean.jal_sakshi[key].p95);
            return (
              <div key={key} className="border-t border-line pt-2.5">
                <h3 className="text-body font-medium">{name}</h3>
                {ARMS.map(([arm, label]) => {
                  const m = mean[arm][key];
                  return (
                    <div key={arm} className="grid grid-cols-[72px_minmax(0,1fr)_70px_70px] items-center gap-2 leading-6 min-[1200px]:[@media(min-height:850px)]:leading-[30px]">
                      <span className="text-ink-500">{label}</span>
                      <span aria-hidden="true" className="relative h-2.5 rounded-full bg-cloth-50">
                        <span className="absolute h-full min-w-[2px] rounded-full" style={{ width: `${(100 * m.mean) / top}%`, background: ARM_COLOUR[arm] }} />
                        <span className="absolute top-1/2 h-px bg-indigo-900" style={{ left: `${(100 * m.p5) / top}%`, width: `${(100 * (m.p95 - m.p5)) / top}%` }} />
                      </span>
                      <b className="text-right text-title font-semibold">{show(m.mean)}</b>
                      <span className="text-right text-ink-500">{data ? show(data.arms[arm].metrics[key]) : ""}</span>
                    </div>
                  );
                })}
              </div>
            );
          })}
          <p className="rounded-md bg-indigo-50 px-3 py-2">
            <b className="font-medium">The calls matter.</b> The planner alone, with no village calls, still leaves {Math.round(head.planner_no_calls.mean)} dry village-days. Thin lines hold 9 runs in 10.
          </p>
        </div>
      )}
    </Panel>
  );
}
