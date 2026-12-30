"use client";

import { CheckCircle, WarningCircle } from "@phosphor-icons/react";
import { useState } from "react";
import { ChangeTable } from "@/components/screens/ChangeTable";
import { Chip } from "@/components/ui/Panel";
import { Drawer } from "@/components/ui/Drawer";
import { KIND, kl, LEVEL, pct, when } from "@/lib/ops";
import { useAnswer } from "./useAnswer";
import { useConsole } from "./Session";

/** One recommendation in full: why now, what changes, what was checked, how sure, and what else could be done. */
export function RecDrawer() {
  const { state, rec: id, openRec, busy } = useConsole();
  const answer = useAnswer();
  const [note, setNote] = useState("");
  const rec = state?.ops.recs.find((r) => r.id === id);
  if (!state || !id) return null;
  if (!rec) {
    return (
      <Drawer label="Recommendation" onClose={() => openRec(null)}>
        <p className="p-4 pr-16 text-base">This one has been settled or has changed. The list holds what is open now.</p>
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
      <div className="border-b border-line bg-indigo-50 px-4 pb-3 pr-16 pt-3">
        <p className="flex items-center gap-2 text-[13px] font-semibold text-ink-500">
          {KIND[rec.kind]} <Chip tone="blue" title={LEVEL[rec.level]}>{rec.level}</Chip>
        </p>
        <h2 className="text-xl font-bold leading-6">{rec.title}</h2>
        <p className="mt-1 text-sm">{rec.trigger}</p>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3 text-sm" tabIndex={0} role="group" aria-label="Details">
        <div>
          <h3 className="font-bold">What it does</h3>
          <p>{rec.action}.</p>
          <p className="text-ink-500">
            {rec.owner}
            {rec.by_h !== null && `, start by ${when(state, rec.by_h)}`}
            {rec.litres > 0 && `, ${kl(rec.litres)}`}
          </p>
        </div>
        {facts.length > 0 && (
          <table className="w-full">
            <thead>
              <tr className="border-b border-line text-left text-ink-500">
                <th className="py-1 font-semibold">Effect (MODEL)</th>
                <th className="py-1 text-right font-semibold">Without</th>
                <th className="py-1 text-right font-semibold">With</th>
              </tr>
            </thead>
            <tbody>
              {facts.map(([name, a, b]) => (
                <tr key={name} className="border-b border-line">
                  <th scope="row" className="py-1 text-left font-normal">
                    {name}
                  </th>
                  <td className="py-1 text-right font-bold text-madder-600">{a}</td>
                  <td className="py-1 text-right font-bold text-water-700">{b}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {proposal && (
          <div>
            <h3 className="mb-1 font-bold">Trips that change</h3>
            <div className="flex h-52 flex-col">
              <ChangeTable changes={proposal.changes} state={state} />
            </div>
          </div>
        )}
        <div>
          <h3 className="font-bold">What was checked</h3>
          <ul>
            {rec.constraints.map((c, n) => (
              <li key={n} className="flex gap-2 py-0.5">
                {c.ok ? (
                  <CheckCircle aria-label="Holds" weight="fill" size={17} className="mt-0.5 shrink-0 text-water-600" />
                ) : (
                  <WarningCircle aria-label="Does not hold" weight="fill" size={17} className="mt-0.5 shrink-0 text-madder-600" />
                )}
                <span>
                  <b className="font-semibold">{c.name}.</b> {c.detail}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="font-bold">How sure</h3>
          <p>{rec.uncertainty}</p>
        </div>
        <div>
          <h3 className="font-bold">Other ways</h3>
          <ul>
            {rec.alternatives.map((a) => (
              <li key={a.option} className="flex justify-between gap-3 border-b border-line py-1 last:border-0">
                <span className="font-semibold">{a.option}</span>
                <span className="text-right text-ink-500">{a.effect}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="space-y-2 border-t border-line bg-cloth-50 px-4 py-3">
        {rec.bill_id ? (
          <button type="button" className="btn btn-primary w-full" onClick={() => answer(rec, "approve")}>
            {rec.kind === "ask" ? "Open the bill and call" : "Open the bill"}
          </button>
        ) : (
          <>
            <input
              aria-label="Engineer's note"
              placeholder="Note, saved with your decision"
              value={note}
              maxLength={200}
              onChange={(e) => setNote(e.target.value)}
              className="min-h-9 w-full rounded-md border border-line bg-white px-3 text-sm placeholder:text-ink-500"
            />
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="btn btn-primary" disabled={busy !== null} onClick={() => answer(rec, "approve", note)}>
                {rec.kind === "check" ? "Trust the reading" : "Approve"}
              </button>
              <button type="button" className="btn btn-quiet" disabled={busy !== null} onClick={() => answer(rec, "reject", note)}>
                {rec.kind === "replan" ? "Keep the current plan" : "Not now"}
              </button>
            </div>
          </>
        )}
      </div>
    </Drawer>
  );
}
