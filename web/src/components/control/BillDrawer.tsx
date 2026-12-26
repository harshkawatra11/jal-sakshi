"use client";

import { CheckCircle, Info, PhoneCall, Question, X, XCircle } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { byTrouble, callSummary, litres, MAX_CALLS, needsEngineer, rupees, shownAs, STATUS, tally } from "@/lib/status";
import { at, clock, isoAt } from "@/lib/time";
import type { Answer, BillDetail, State } from "@/lib/types";

const ICON: Record<ReturnType<typeof shownAs>, [typeof CheckCircle, string, string]> = {
  pass: [CheckCircle, "text-water-600", "Passes"],
  fail: [XCircle, "text-madder-600", "Fails"],
  note: [Info, "text-stone-800", "Worth a look, but it does not hold the bill"],
  unknown: [Question, "text-stone-800", "Not known"],
};

const SAID: Record<Answer["arrived"], [string, string]> = {
  yes: ["Water came", "bg-water-50 text-water-700"],
  no: ["Did not come", "bg-madder-50 text-madder-600"],
  unsure: ["Not sure", "bg-stone-50 text-stone-800"],
};
const FILL: Record<Answer["fill"], string> = {
  full: "tank full",
  half: "tank half",
  little: "tank has a little",
  unknown: "tank level not said",
};

interface Props {
  billId: string;
  detail: BillDetail | null;
  error: string | null;
  state: State;
  busy: string | null;
  onClose: () => void;
  onRetry: () => void;
  onDecide: (action: "clear" | "hold", note: string) => Promise<boolean>;
  onCall: () => void;
}

export function BillDrawer({ billId, detail, error, state, busy, onClose, onRetry, onDecide, onCall }: Props) {
  const panel = useRef<HTMLDivElement>(null);
  const [note, setNote] = useState("");

  useEffect(() => {
    panel.current?.focus();
    // Focus returns to the row that opened the drawer.
    return () => document.getElementById(`bill-${billId}`)?.focus();
  }, [billId]);

  const bill = detail?.bill;
  const tone = detail ? STATUS[detail.status] : null;
  const count = detail ? tally(detail.checks) : null;
  const attempts = bill ? bill.answers.length + bill.missed_calls : 0;

  return (
    <div
      ref={panel}
      role="dialog"
      aria-modal="false"
      aria-labelledby="bill-title"
      tabIndex={-1}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
      className="slide-in absolute inset-0 z-20 flex min-h-0 flex-col bg-white shadow-lift outline-none"
    >
      <div className={`flex items-start gap-2 border-b border-line px-4 py-3 transition-colors duration-200 ${tone?.tint ?? ""}`}>
        <div className="min-w-0 flex-1" aria-live="polite">
          <h2 id="bill-title" className={`text-2xl font-bold leading-tight ${tone?.text ?? ""}`}>
            {bill && needsEngineer(bill) ? "Your decision" : (tone?.title ?? "Trip bill")}
          </h2>
          <p className="mt-0.5 text-sm leading-snug">{detail?.why ?? "Opening the bill"}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close the bill" className="btn btn-quiet w-9 !px-0">
          <X aria-hidden="true" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto" tabIndex={0} role="group" aria-label="Bill details">
        {error && !detail ? (
          <div className="p-4 text-sm">
            <p>{error}</p>
            <button type="button" className="btn btn-quiet mt-2" onClick={onRetry}>
              Try again
            </button>
          </div>
        ) : !detail || !bill || !count ? (
          <div className="space-y-2 p-4" aria-label="Loading">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-9 animate-pulse rounded-md bg-cloth-50" />
            ))}
          </div>
        ) : (
          <>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 border-b border-line px-4 py-2.5 text-sm">
              <dt className="text-ink-500">Bill</dt>
              <dd className="font-semibold">
                {bill.id}, {rupees(bill.rupees)}, {litres(bill.litres)}
              </dd>
              <dt className="text-ink-500">Vehicle</dt>
              <dd>
                {bill.reg}, {bill.vehicle_class}
              </dd>
              <dt className="text-ink-500">Claimed</dt>
              <dd>
                {bill.well_name} to {bill.village_name}, {clock(isoAt(state.day0, bill.start_h))} to {at(state.day0, bill.end_h)}
              </dd>
              {detail.route && (
                <>
                  <dt className="text-ink-500">Road</dt>
                  <dd>{detail.route.km.toFixed(1)} km, drawn on the map</dd>
                </>
              )}
            </dl>

            <h3 className="flex flex-wrap items-baseline justify-between px-4 pt-2.5 text-base font-bold">
              Eight checks
              <span className="text-sm font-normal text-ink-500">
                {count.pass} pass{count.fail ? `, ${count.fail} fail` : ""}
                {count.note ? `, ${count.note} note` : ""}
                {count.unknown ? `, ${count.unknown} not known` : ""}
              </span>
            </h3>
            <ul className="border-b border-line pb-1">
              {byTrouble(detail.checks).map((c) => {
                const shownResult = shownAs(c);
                const [Icon, colour, word] = ICON[shownResult];
                return (
                  <li
                    key={`${c.code}-${c.result}`}
                    className={`flex gap-2.5 px-4 py-1.5 ${shownResult === "fail" ? "bg-madder-50" : shownResult === "note" ? "bg-stone-50" : "settle"}`}
                  >
                    <Icon aria-hidden="true" weight="fill" size={18} className={`mt-0.5 shrink-0 ${colour}`} />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">
                        {c.label}
                        <span className="sr-only">: {word}</span>
                      </span>
                      <span className="block text-sm leading-snug text-ink-500">{c.detail}</span>
                      {shownResult === "note" && (
                        <span className="block text-sm font-semibold leading-snug text-stone-800">
                          A note only. This check never holds a bill by itself.
                        </span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>

            <div className="px-4 py-3">
              <h3 className="flex flex-wrap items-baseline justify-between text-base font-bold">
                Calls to the village
                <span className="text-sm font-normal text-ink-500">
                  {attempts} of {MAX_CALLS} tried
                </span>
              </h3>
              <ol className="mt-1 flex gap-1" aria-hidden="true">
                {Array.from({ length: MAX_CALLS }, (_, i) => (
                  <li
                    key={i}
                    className={`h-1.5 flex-1 rounded-sm ${i < bill.answers.length ? "bg-indigo-600" : i < attempts ? "bg-stone-400" : "bg-line"}`}
                  />
                ))}
              </ol>
              <p className="mt-1.5 text-sm">{callSummary(bill)}</p>
              {bill.missed_calls > 0 && <p className="text-sm text-ink-500">{bill.missed_calls} not answered</p>}

              {bill.answers.length > 0 && (
                <ul className={`mt-2 grid gap-2 ${bill.answers.length > 1 ? "grid-cols-2" : ""}`}>
                  {bill.answers.map((a, i) => (
                    <li key={i} className={`rounded-md px-2.5 py-1.5 text-sm ${SAID[a.arrived][1]}`}>
                      <span className="block font-bold">{SAID[a.arrived][0]}</span>
                      <span className="block text-indigo-900">{FILL[a.fill]}</span>
                      <span className="block text-xs text-ink-500">{a.contact}</span>
                    </li>
                  ))}
                </ul>
              )}

              {detail.calls.filter((c) => c.lines.length > 0).map((call) => (
                <details key={call.contact} className="mt-2 border-t border-line pt-1.5" open={detail.calls.length === 1}>
                  <summary className="cursor-pointer text-sm font-semibold">
                    What was said, {call.contact}, {at(state.day0, call.at_h)}
                  </summary>
                  <ol className="mt-1.5 space-y-1.5">
                    {call.lines.map((l, i) => (
                      <li
                        key={i}
                        className={`w-[90%] rounded-md px-3 py-1.5 text-sm ${l.who === "resident" ? "ml-auto bg-indigo-50" : "bg-cloth-50"}`}
                      >
                        <span className="block text-xs font-semibold text-ink-500">
                          {l.who === "resident" ? "Resident" : "JAL SAKSHI"}
                        </span>
                        <span lang="hi" className="block">
                          {l.hi}
                        </span>
                        <span className="block text-ink-500">{l.en}</span>
                      </li>
                    ))}
                  </ol>
                </details>
              ))}
            </div>
          </>
        )}
      </div>

      {detail && bill && (
        <div className="space-y-2 border-t border-line bg-cloth-50 px-4 py-3">
          {detail.another_call && (
            <button type="button" className="btn btn-primary w-full" onClick={onCall}>
              <PhoneCall aria-hidden="true" weight="fill" size={17} />
              {bill.answers.length ? "Ask a second resident" : "Call the village"}
            </button>
          )}
          <input
            aria-label="Engineer's note"
            placeholder="Note, saved with your decision"
            value={note}
            maxLength={200}
            onChange={(e) => setNote(e.target.value)}
            className="min-h-9 w-full rounded-md border border-line bg-white px-3 text-sm placeholder:text-ink-500"
          />
          <div className="grid grid-cols-2 gap-2">
            {(["clear", "hold"] as const).map((action) => (
              <button
                key={action}
                type="button"
                className="btn btn-quiet"
                disabled={busy !== null || bill.decision === action || (!bill.decision && detail.status === (action === "clear" ? "cleared" : "held"))}
                onClick={async () => {
                  if (await onDecide(action, note)) setNote("");
                }}
              >
                {action === "clear" ? "Clear for payment" : "Hold for a check"}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
