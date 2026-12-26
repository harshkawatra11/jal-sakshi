import { Tag } from "@/components/DocPage";
import { rupees } from "@/lib/status";
import type { Method } from "@/lib/types";

/** What the comparison does and does not show. Every number is read from the evaluation file. */
export function Finding({ results }: { results: Method["results"] }) {
  const h = results.headline;
  // Our planner's figures are the whole-number planner the live service runs; the rota needs no planner.
  const exact = results.lab?.cases.exact_allocator?.jal_sakshi;
  const rota = results.lab?.cases.realistic.rota;
  if (!h || !exact || !rota) return null;
  const dry = h.village_days_dry;
  const figures = [
    ["Fixed rota", rota.village_days_dry.mean],
    ["Our planner, without calls", dry.planner_no_calls.mean],
    ["JAL SAKSHI, with calls", exact.village_days_dry.mean],
  ] as const;
  return (
    <section aria-labelledby="finding" className="rounded-md border border-line bg-white p-4">
      <h2 id="finding" className="flex flex-wrap items-center gap-2 text-lg font-bold">
        The village calls make the difference <Tag kind="MODEL" />
      </h2>
      <p className="mt-1 text-sm text-ink-500">
        Days a village went dry, out of {h.village_days_out_of} village-days. Average of {h.seeds.length} runs on a
        simulated district.
      </p>
      <dl className="mt-3 grid gap-3 sm:grid-cols-3">
        {figures.map(([name, value], i) => (
          <div key={name} className={`rounded-md px-3 py-2 ${i === 2 ? "bg-water-50" : "bg-cloth-50"}`}>
            <dt className="text-sm">{name}</dt>
            <dd className="text-3xl font-extrabold">{Math.round(value)}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-base">
        The planner without calls does only a little better than the rota. The call tells it which loads never arrived.
      </p>
      <p className="mt-2 rounded-md bg-stone-50 px-3 py-2 text-base text-stone-800">
        This has a real cost. {Math.round(h.honest_held.lab_share.mean * 100)} percent of honest bills wait for a person.
        The money held on honest trips, about {rupees(exact.rupees_held_honest.mean)}, is about what the rota
        pays for nothing, {rupees(rota.rupees_paid_undelivered.mean)}. Held bills must be settled quickly: about{" "}
        {Math.round(h.engineer_bills_per_day.mean)} a day need the engineer.
      </p>
    </section>
  );
}
