"use client";

import { DocPage, Tag, Title, Waiting } from "@/components/DocPage";
import { api } from "@/lib/api";
import { rupees } from "@/lib/status";
import type { Method } from "@/lib/types";
import { useLoad } from "@/lib/useLoad";
import { Finding } from "./Finding";
import { RealTable } from "./RealTable";

const STAGES = [
  ["paper", "Paper checks only"],
  ["road_and_time", "Then the road and the clock"],
  ["well_meter", "Then the well total"],
  ["village_call", "Then the village call"],
] as const;

const LIMITS = [
  "Checking by phone worked with human callers. Whether an automated voice does as well is what our pilot must test.",
  "In rural Rajasthan 43.6 percent of women aged 15 and over own a mobile phone, against 78.6 percent of men. Contact lists must include women on purpose.",
  "That dust storms close unpaved roads is our assumption. The weather model gives a level for the day, so the engineer marks the hours of a warning.",
  "The well total covers many trips at once, so it never holds a bill by itself.",
  "The level check only applies when one load is at least 40 percent of the village tank. Most tanks are bigger, so it usually says nothing.",
  "One village in the district has no mapped road and is left out of the plan.",
  "Whoever can rewrite the whole ledger can also recompute it. A real rollout must publish each day's last fingerprint somewhere else.",
];

const show = (value: unknown): string =>
  Array.isArray(value)
    ? value.join(", ")
    : typeof value === "object" && value
      ? Object.entries(value)
          .map(([k, v]) => `${k} ${v}`)
          .join(", ")
      : typeof value === "number"
        ? value.toLocaleString("en-IN")
        : String(value);

export function MethodPage() {
  const { data, error, retry } = useLoad(api.method);
  return (
    <DocPage>
      <Title sub="What is real, what is simulated, what we assumed, and what our own tests found.">
        How JAL SAKSHI works, and where it is weak
      </Title>
      <h2 className="sr-only">Real and simulated</h2>
      <RealTable />
      <div className="mt-8 space-y-8">
        {data ? <Results method={data} /> : <Waiting error={error} onRetry={retry} what="test results" />}
        <section aria-labelledby="limits">
          <h2 id="limits" className="mb-2 text-xl font-bold">
            Limits
          </h2>
          <ul className="rounded-md border border-line bg-white">
            {LIMITS.map((l) => (
              <li key={l} className="border-b border-line px-4 py-2 text-base last:border-0">
                {l}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </DocPage>
  );
}

function Results({ method }: { method: Method }) {
  const h = method.results.headline;
  return (
    <>
      <Finding results={method.results} />
      {h && (
        <section aria-labelledby="checks">
          <h2 id="checks" className="mb-1 flex flex-wrap items-center gap-2 text-xl font-bold">
            What each step of checking catches <Tag kind="SIMULATED" />
          </h2>
          <p className="mb-2 text-sm text-ink-500">
            False trips that we planted among honest ones. Calls completed about half the time, as in a study with human
            callers.
          </p>
          <div className="overflow-x-auto rounded-md border border-line bg-white" tabIndex={0} role="group" aria-label="Checks table">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-ink-500">
                  <th className="px-4 py-2 font-semibold">Checks in use</th>
                  <th className="px-4 py-2 font-semibold">False trips flagged</th>
                  <th className="px-4 py-2 font-semibold">False trips held</th>
                  <th className="px-4 py-2 font-semibold">Honest trips not paid at once</th>
                </tr>
              </thead>
              <tbody>
                {STAGES.map(([key, name]) => {
                  const s = h.recall_by_stage[key];
                  return (
                    <tr key={key} className="border-b border-line last:border-0">
                      <th scope="row" className="px-4 py-2 text-left font-semibold">
                        {name}
                      </th>
                      {[s.recall, s.recall_held, s.false_hold_share].map((v, i) => (
                        <td key={i} className="px-4 py-2">
                          {Math.round(v * 100)} percent
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-sm text-ink-500">
            Flagged means marked for a look. The well total marks trips and holds none.
          </p>
        </section>
      )}
      {method.results.dust && (
        <p className="rounded-md border border-line bg-white p-4 text-base">
          Dust storms: the warning is a simple wind gust rule, because a small model did not beat it. The{" "}
          <a className="font-semibold text-indigo-600 underline" href="/storm">
            storm page
          </a>{" "}
          shows the test.
        </p>
      )}
      <section aria-labelledby="assumptions">
        <h2 id="assumptions" className="mb-2 text-xl font-bold">
          Assumptions, as the code uses them
        </h2>
        <ul className="rounded-md border border-line bg-white">
          {method.assumptions.map((a) => (
            <li key={a.name} className="grid gap-x-4 border-b border-line px-4 py-2 text-sm last:border-0 sm:grid-cols-[2fr_2fr_1fr]">
              <span className="font-semibold">{a.name}</span>
              <span>
                {a.unit === "litres" && typeof a.value === "number" ? a.value.toLocaleString("en-IN") : show(a.value)}{" "}
                <span className="text-ink-500">{a.unit}</span>
              </span>
              <span className="text-ink-500">{a.basis}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-sm text-ink-500">
          Tanker hire is taken as {rupees(1500)} to {rupees(2500)}, the price Jaisalmer households report paying. We found
          no department rate.
        </p>
      </section>
    </>
  );
}
