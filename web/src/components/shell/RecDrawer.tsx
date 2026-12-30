"use client";

import { Check, CheckCircle, WarningCircle } from "@phosphor-icons/react";
import { useState } from "react";
import { ChangeTable } from "@/components/screens/ChangeTable";
import { TankChart } from "@/components/screens/TankChart";
import { Chip, Tag } from "@/components/ui/Panel";
import { Shift } from "@/components/ui/Shift";
import { Drawer } from "@/components/ui/Drawer";
import { KIND, kl, LEVEL, pct, whenIn } from "@/lib/ops";
import { useForecast } from "@/lib/useForecast";
import { useAnswer } from "./useAnswer";
import { useConsole } from "./Session";

/** One recommendation in full: why now, what changes, what was checked, how sure, and what else could be done. */
export function RecDrawer() {
  const { sid, state, rec: id, openRec, busy } = useConsole();
  const answer = useAnswer();
  const [note, setNote] = useState("");
  const rec = state?.ops.recs.find((r) => r.id === id);
  const { data } = useForecast(sid, rec?.kind === "dispatch" ? rec.village_id : null, state?.version);
  if (!state || !id) return null;
  if (!rec) {
    return (
      <Drawer label="Recommendation" onClose={() => openRec(null)}>
        <p className="p-5 pr-16 text-title">This one has been settled or has changed. The list holds what is open now.</p>
      </Drawer>
    );
  }
  const i = rec.impact;
  const facts: [string, string, string][] = [];
  if (i.before !== null && i.after !== null) facts.push(["Chance of a dry tank in 48 h", pct(i.before), pct(i.after)]);
  if (i.unmet_before_l !== undefined) facts.push(["Unmet water in 72 h", kl(i.unmet_before_l), kl(i.unmet_after_l ?? 0)]);
  if (i.below_before !== undefined) facts.push(["Villages below reserve", String(i.below_before), String(i.below_after)]);
  const proposal = rec.kind === "replan" ? state.ops.proposal : null;

  return (
    <Drawer label={rec.title} onClose={() => openRec(null)}>
      <div className="border-b border-line px-5 pb-3.5 pr-14 pt-4">
        <p className="flex items-center gap-2 text-note text-ink-500">
          {KIND[rec.kind]}
          <Chip tone="blue">{LEVEL[rec.level]}</Chip>
        </p>
        <h2 className="mt-1 text-[20px] font-semibold leading-6 tracking-[-0.01em]">{rec.title}</h2>
        <p className="mt-0.5 text-body text-ink-500">{rec.trigger}</p>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-5 py-3.5 text-body" tabIndex={0} role="group" aria-label="Details">
        {facts.length > 0 && (
          <dl className="flex shrink-0 flex-wrap gap-x-7 gap-y-2">
            {facts.map(([name, a, b]) => (
              <div key={name}>
                <dt className="text-note text-ink-500">
                  {name} <Tag kind="MODEL" />
                </dt>
                <dd>
                  <Shift size="figure" from={a} to={b} />
                </dd>
              </div>
            ))}
          </dl>
        )}
        {data && rec.kind === "dispatch" && (
          <div className="flex h-[150px] shrink-0 flex-col">
            <TankChart state={state} data={data} />
          </div>
        )}
        {proposal && (
          <div className="flex h-52 shrink-0 flex-col">
            <ChangeTable changes={proposal.changes} state={state} />
          </div>
        )}
        <div>
          <h3 className="font-semibold">What it does</h3>
          <p>
            {rec.action}.{" "}
            <span className="text-ink-500">
              {rec.owner}
              {rec.by_h !== null && `, first start ${whenIn(state, rec.by_h)}`}
              {rec.litres > 0 && `, ${kl(rec.litres)}`}.
            </span>
          </p>
        </div>
        <div>
          <h3 className="font-semibold">What was checked</h3>
          <ul className="mt-1">
            {rec.constraints.map((c, n) => (
              <li key={n} className="flex gap-2 border-t border-line py-1.5 text-note">
                {c.ok ? (
                  <CheckCircle aria-label="Holds" weight="fill" size={15} className="mt-px shrink-0 text-water-600" />
                ) : (
                  <WarningCircle aria-label="Does not hold" weight="fill" size={15} className="mt-px shrink-0 text-madder-600" />
                )}
                <span>
                  <b className="font-medium">{c.name}.</b> <span className="text-ink-500">{c.detail[0].toUpperCase() + c.detail.slice(1)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        {rec.alternatives.length > 0 && (
          <div>
            <h3 className="font-semibold">Other ways, and what they cost</h3>
            <ul className="mt-1">
              {rec.alternatives.map((a) => (
                <li key={a.option} className="flex justify-between gap-3 border-t border-line py-1.5 text-note">
                  <span className="font-medium">{a.option}</span>
                  <span className="text-right text-ink-500">{a.effect}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className="text-note text-ink-500">
          <b className="font-medium text-indigo-900">How sure.</b> {rec.uncertainty}
        </p>
      </div>
      <div className="border-t border-line px-5 py-3.5">
        {rec.bill_id ? (
          <button type="button" className="btn btn-primary btn-full" onClick={() => answer(rec, "approve")}>
            {rec.kind === "ask" ? "Open the bill and call" : "Open the bill"}
          </button>
        ) : (
          <>
            <input aria-label="Engineer's note" placeholder="Note, saved with your decision" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} className="field w-full" />
            <div className="mt-2 flex gap-2">
              <button type="button" className="btn btn-primary btn-full flex-1" disabled={busy !== null} onClick={() => answer(rec, "approve", note)}>
                <Check aria-hidden="true" weight="bold" /> {rec.kind === "check" ? "Trust the reading" : "Approve"}
              </button>
              <button type="button" className="btn btn-quiet min-h-[38px]" disabled={busy !== null} onClick={() => answer(rec, "reject", note)}>
                {rec.kind === "replan" ? "Keep the current plan" : "Not now"}
              </button>
            </div>
          </>
        )}
      </div>
    </Drawer>
  );
}
