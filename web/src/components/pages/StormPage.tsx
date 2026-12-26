"use client";

import { DocPage, Tag, Title, Waiting } from "@/components/DocPage";
import { api } from "@/lib/api";
import type { DustDirection } from "@/lib/types";
import { useLoad } from "@/lib/useLoad";
import { useWords } from "@/lib/useWords";

const METHODS = [
  ["gust", "Gust rule, in use", "bg-stone-800"],
  ["model", "Small trained model", "bg-indigo-600"],
  ["month", "Month of the year only", "bg-ink-500"],
] as const;

const pct = (v: number) => `${Math.round(v * 100)} percent`;

export function StormPage() {
  const { data, error, retry } = useLoad(api.method);
  const { w } = useWords();
  const dust = data?.results.dust;
  if (!dust) {
    return (
      <DocPage>
        <Waiting error={error} onRetry={retry} what={`${w("storm")} test`} />
      </DocPage>
    );
  }
  // Each direction trains on one year and tests on the other, so its test days are that year's.
  const years = Object.entries(dust.directions)
    .map(([name, d]) => ({ year: name.slice(-4), d }))
    .sort((a, b) => a.year.localeCompare(b.year));
  const total = years.reduce((n, y) => n + y.d.test_dust_days, 0);
  const split = years.map((y) => `${y.d.test_dust_days} in ${y.year}`).join(", ");
  return (
    <DocPage>
      <Title
        sub={`The airport at Jaisalmer reported dust on ${total} days of those we tested (${split}). That is a small sample, so look at the ranges as well as the dots.`}
      >
        The gust rule ships: across {total} airport dust days the small model did not beat it
      </Title>
      <section aria-labelledby="scores" className="rounded-md border border-line bg-white p-4">
        <h2 id="scores" className="flex flex-wrap items-center gap-2 text-lg font-bold">
          How well each score picks out the dust days <Tag kind="MODEL" />
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-ink-500">
          Average precision, from 0 to 1. A perfect score would put every dust day at the top of the list. The line shows
          the range we can be fairly sure of.
        </p>
        <div className="mt-4 grid gap-8 lg:grid-cols-2">
          {years.map(({ year, d }) => (
            <Chart key={year} year={year} d={d} />
          ))}
        </div>
        <p className="mt-4 rounded-md bg-stone-50 px-3 py-2 text-base text-stone-800">
          The model won in one of the two years and lost in the other. A rule anyone can read is the safer choice until
          there are more dust days to learn from.
        </p>
      </section>
      <section aria-labelledby="rule" className="mt-6">
        <h2 id="rule" className="mb-2 text-xl font-bold">
          What the rule gets right and wrong
        </h2>
        <ul className="grid gap-4 md:grid-cols-2">
          {years.map(({ year, d }) => (
            <li key={year} className="rounded-md border border-line bg-white p-4 text-base">
              <p className="font-bold">Tested on {year}</p>
              <p className="mt-1">
                It warns when the forecast peak gust reaches {Math.round(d.gust_threshold_kmh)} km an hour. Of the days
                it warned, {pct(d.gust_rule_precision)} had dust. It caught {pct(d.gust_rule_recall)} of the dust days.
              </p>
              <p className="mt-1 text-sm text-ink-500">
                {d.test_days} days tested, {d.test_dust_days} with dust.
              </p>
            </li>
          ))}
        </ul>
        <p className="mt-3 max-w-3xl text-base">
          A daily score cannot say when in the day a {w("storm")} will come. That is why the engineer can mark a warning
          window in the control room, and every hour in it counts as closed for unpaved roads.
        </p>
      </section>
    </DocPage>
  );
}

function Chart({ year, d }: { year: string; d: DustDirection }) {
  return (
    <figure>
      <figcaption className="mb-2 text-base font-bold">Tested on {year}</figcaption>
      <ul className="space-y-3">
        {METHODS.map(([key, name, colour]) => {
          const s = d[key];
          return (
            <li key={key}>
              <div className="flex justify-between gap-3 text-sm">
                <span>{name}</span>
                <span className="font-bold">
                  {s.ap.toFixed(2)}{" "}
                  <span className="font-normal text-ink-500">
                    ({s.ap_ci[0].toFixed(2)} to {s.ap_ci[1].toFixed(2)})
                  </span>
                </span>
              </div>
              <div aria-hidden="true" className="relative mt-1 h-4">
                <span className="absolute inset-x-0 top-[7px] h-0.5 bg-cloth-50" />
                <span
                  className={`absolute top-[7px] h-0.5 ${colour} opacity-50`}
                  style={{ left: `${s.ap_ci[0] * 100}%`, width: `${(s.ap_ci[1] - s.ap_ci[0]) * 100}%` }}
                />
                <span
                  className={`absolute top-0.5 size-3 -translate-x-1/2 rounded-full ${colour}`}
                  style={{ left: `${s.ap * 100}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
      <div aria-hidden="true" className="mt-1 flex justify-between border-t border-line text-xs text-ink-500">
        <span>0</span>
        <span>0.5</span>
        <span>1</span>
      </div>
    </figure>
  );
}
