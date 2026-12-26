"use client";

import { useWords } from "@/lib/useWords";
import { Check, CaretRight, Path, Warning } from "@phosphor-icons/react";
import { useRef } from "react";
import { byDay, callSummary, litres, rupees, STATUS } from "@/lib/status";
import { at, clock, day, isoAt } from "@/lib/time";
import type { BillStatus, State } from "@/lib/types";

export type Tab = "plan" | "bills" | "wells";

interface Props {
  state: State | null;
  tab: Tab;
  busy: string | null;
  selectedTrip: string | null;
  onTab: (t: Tab) => void;
  onPlan: () => void;
  onApprove: (tripId: string) => void;
  onApproveMany: (tripIds: string[]) => void;
  onTrip: (tripId: string | null) => void;
  onBill: (billId: string) => void;
  onPower: (wellId: string, on: boolean) => void;
}

export function SidePanel(props: Props) {
  const { w } = useWords();
  const { state, tab, onTab } = props;
  const tabs = useRef<HTMLDivElement>(null);
  const open = state?.bills.filter((b) => b.status !== "cleared").length ?? 0;
  const list: { id: Tab; label: string; count: number }[] = [
    { id: "plan", label: "Plan", count: state?.planned.length ?? 0 },
    { id: "bills", label: "Bills", count: open },
    { id: "wells", label: w("wells", true), count: state?.wells.length ?? 0 },
  ];

  const onKey = (e: React.KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = list[(list.findIndex((t) => t.id === tab) + step + list.length) % list.length];
    onTab(next.id);
    tabs.current?.querySelector<HTMLButtonElement>(`#tab-${next.id}`)?.focus();
  };

  return (
    <section aria-label="Plan, bills and wells" className="flex h-full min-h-0 flex-col bg-white">
      <div ref={tabs} role="tablist" className="flex border-b border-line" onKeyDown={onKey}>
        {list.map((t) => (
          <button
            key={t.id}
            id={`tab-${t.id}`}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            aria-controls="side-panel"
            tabIndex={tab === t.id ? 0 : -1}
            onClick={() => onTab(t.id)}
            className={`-mb-px flex min-h-11 flex-1 items-center justify-center gap-2 border-b-2 text-base font-semibold ${tab === t.id ? "border-indigo-600 text-indigo-900" : "border-transparent text-ink-500 hover:text-indigo-900"}`}
          >
            {t.label}
            <span
              className={`min-w-6 rounded-md px-1.5 text-sm ${tab === t.id ? "bg-indigo-600 text-white" : "bg-cloth-50"}`}
            >
              {t.count}
            </span>
          </button>
        ))}
      </div>
      <div id="side-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="min-h-0 flex-1 overflow-y-auto">
        {!state ? (
          <div aria-label="Loading" className="space-y-3 p-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-md bg-cloth-50" />
            ))}
          </div>
        ) : tab === "plan" ? (
          <PlanTab {...props} state={state} />
        ) : tab === "bills" ? (
          <BillsTab state={state} onBill={props.onBill} />
        ) : (
          <WellsTab state={state} busy={props.busy} onPower={props.onPower} />
        )}
      </div>
    </section>
  );
}

const nameOf = (list: { id: string; name: string }[], id: string) => list.find((x) => x.id === id)?.name ?? id;

function PlanTab({
  state,
  busy,
  selectedTrip,
  onPlan,
  onApprove,
  onApproveMany,
  onTrip,
}: Props & { state: State }) {
  const { w } = useWords();
  const waiting = state.waiting.length > 0 && (
    <div className="border-b border-line">
      <h3 className="flex justify-between bg-stone-50 px-4 py-1 text-sm font-semibold text-stone-800">
        No trip for now
        <span>{state.waiting.length}</span>
      </h3>
      <ul>
        {state.waiting.map((w) => (
          <li key={`${w.village_id}-${w.litres}`} className="border-t border-line px-4 py-2 text-sm leading-snug">
            <b className="font-semibold">{nameOf(state.villages, w.village_id)}</b>
            <span className="text-ink-500">, {litres(w.litres)}</span>
            <span className="block">{w.reason}</span>
          </li>
        ))}
      </ul>
    </div>
  );
  if (state.planned.length === 0) {
    return (
      <>
        {waiting}
        <div className="p-4">
          <p className="text-base font-semibold">No {w("tanker")} trips planned yet</p>
          <p className="mt-1 text-sm text-ink-500">
            The plan picks a well, a tanker, a road and an hour for each village, keeps every well under its safe limit
            and stays off unpaved roads during the storm. Nothing moves until you approve it.
          </p>
          <button type="button" className="btn btn-primary mt-3" disabled={busy !== null} onClick={onPlan}>
            <Path aria-hidden="true" size={18} weight="bold" />
            {busy === "plan" ? "Planning" : `Plan ${w("tanker")} trips`}
          </button>
        </div>
      </>
    );
  }
  const approved = state.planned.filter((t) => t.approved).length;
  return (
    <>
      <div className="flex items-center justify-between gap-2 border-b border-line bg-cloth-50 px-4 py-2">
        <p className="text-sm text-ink-500">
          {litres(state.totals.litres_planned)} planned, {approved} of {state.planned.length} trips approved
        </p>
        <button type="button" className="btn btn-quiet !min-h-8 shrink-0" disabled={busy !== null} onClick={onPlan}>
          Plan again
        </button>
      </div>
      {waiting}
      {byDay(state.planned).map(({ day: d, trips }) => {
        const date = day(isoAt(state.day0, d * 24));
        const open = trips.filter((t) => !t.approved).map((t) => t.id);
        return (
          <div key={d}>
            <h3 className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-line bg-indigo-50 px-4 py-1 text-sm font-semibold">
              Leaving {date}, {trips.length} trips
              {open.length > 1 && (
                <button
                  type="button"
                  className="btn btn-quiet !min-h-7"
                  disabled={busy !== null}
                  onClick={() => onApproveMany(open)}
                >
                  Approve all {open.length}
                </button>
              )}
            </h3>
            <ul>
              {trips.map((t) => {
                const reg = state.tankers.find((k) => k.id === t.tanker_id)?.reg ?? t.tanker_id;
                const gone = t.arrive_h <= state.now_h;
                const on = selectedTrip === t.id;
                return (
                  <li key={t.id} className={`border-b border-line px-4 py-2.5 ${on ? "bg-indigo-50" : ""}`}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => onTrip(on ? null : t.id)}
                      className="block w-full text-left"
                    >
                      <span className="flex items-baseline gap-2.5">
                        <span className="text-lg font-bold leading-tight text-indigo-600">
                          {clock(isoAt(state.day0, t.depart_h))}
                        </span>
                        <span className="text-base font-semibold">
                          {nameOf(state.wells, t.well_id)} to {nameOf(state.villages, t.village_id)}
                        </span>
                      </span>
                      <span className="mt-1 block text-sm leading-snug">{t.reason}</span>
                    </button>
                    {t.flag && (
                      <p className="mt-1.5 flex gap-1.5 rounded-md bg-madder-50 px-2 py-1 text-sm text-madder-600">
                        <Warning aria-hidden="true" weight="fill" className="mt-0.5 shrink-0" />
                        {t.flag}
                      </p>
                    )}
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <span className="text-xs text-ink-500">
                        {reg}, {t.route.km.toFixed(1)} km, {Math.round(t.route.minutes)} min each way
                      </span>
                      {t.approved ? (
                        <span className="flex shrink-0 items-center gap-1 rounded-md bg-water-50 px-2 py-1 text-sm font-semibold text-water-700">
                          <Check aria-hidden="true" weight="bold" /> {gone ? "Approved, due by now" : "Approved"}
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-primary !min-h-8 shrink-0"
                          disabled={busy !== null}
                          onClick={() => onApprove(t.id)}
                        >
                          Approve
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </>
  );
}

const ORDER: BillStatus[] = ["waiting", "held", "cleared"];

function BillsTab({ state, onBill }: { state: State; onBill: (id: string) => void }) {
  if (state.bills.length === 0) return <p className="p-4 text-sm text-ink-500">No trip bills yet.</p>;
  return (
    <>
      {state.totals.bills_held > 0 && (
        <p className="border-b border-line bg-cloth-50 px-4 py-2 text-sm text-ink-500">
          {rupees(state.totals.rupees_held)} on {state.totals.bills_held} held bills waits for a check
        </p>
      )}
      {ORDER.map((status) => {
        const rows = state.bills.filter((b) => b.status === status).sort((a, b) => b.end_h - a.end_h);
        if (!rows.length) return null;
        const tone = STATUS[status];
        return (
          <div key={status}>
            <h3
              className={`sticky top-0 flex justify-between border-b border-line px-4 py-1 text-sm font-semibold ${tone.tint} ${tone.text}`}
            >
              {tone.label}
              <span>{rows.length}</span>
            </h3>
            <ul>
              {rows.map((b) => (
                <li key={`${b.id}-${b.status}`} className="settle border-b border-line">
                  <button
                    type="button"
                    id={`bill-${b.id}`}
                    onClick={() => onBill(b.id)}
                    className="flex w-full items-center gap-2 px-4 py-2.5 text-left hover:bg-cloth-50"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex justify-between gap-2">
                        <span className="text-base font-semibold">{b.village_name}</span>
                        <span className="text-base font-semibold">{rupees(b.rupees)}</span>
                      </span>
                      <span className="block text-sm text-ink-500">
                        {b.reg}, {at(state.day0, b.end_h)}
                      </span>
                      {status === "held" && <span className="mt-0.5 block text-sm leading-snug">{b.why}</span>}
                      {status === "waiting" && <span className="mt-0.5 block text-sm leading-snug">{callSummary(b)}</span>}
                    </span>
                    <CaretRight aria-hidden="true" className="shrink-0 text-ink-500" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </>
  );
}

function WellsTab({
  state,
  busy,
  onPower,
}: {
  state: State;
  busy: string | null;
  onPower: (wellId: string, on: boolean) => void;
}) {
  return (
    <ul>
      {state.wells.map((w) => {
        // The limit is a daily one, so only trips leaving on the replay's current day count against it.
        const today = Math.floor(state.now_h / 24);
        const booked = state.planned.filter((t) => t.well_id === w.id && Math.floor(t.depart_h / 24) === today);
        const planned = booked.reduce((sum, t) => sum + t.litres, 0);
        const share = (n: number) => Math.min(100, (n / w.safe_l_day) * 100);
        return (
          <li key={w.id} className="border-b border-line px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold">{w.name}</h3>
              <button
                type="button"
                role="switch"
                aria-checked={w.power}
                aria-label={`Power at ${w.name}`}
                disabled={busy !== null}
                onClick={() => onPower(w.id, !w.power)}
                className="flex min-h-9 items-center gap-2 text-sm font-semibold"
              >
                {w.power ? "Power on" : "Power off"}
                <span
                  className={`flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${w.power ? "bg-water-600" : "bg-ink-500"}`}
                >
                  <span className={`size-4 rounded-full bg-white transition-transform ${w.power ? "translate-x-4" : ""}`} />
                </span>
              </button>
            </div>
            <p className="text-sm text-ink-500">
              <span className="text-2xl font-bold text-indigo-900">{litres(w.pumped_l)}</span> pumped of{" "}
              {litres(w.safe_l_day)} safe today
            </p>
            <div
              className={`relative mt-2 h-3 overflow-hidden rounded-sm bg-water-100 ${w.power ? "" : "opacity-40"}`}
              role="img"
              aria-label={`Pumped ${Math.round(share(w.pumped_l))} percent of the safe daily limit`}
            >
              <span className="absolute inset-y-0 left-0 bg-water-600" style={{ width: `${share(w.pumped_l)}%` }} />
              <span
                className="absolute inset-y-0 border-l-2 border-white"
                style={{
                  left: `${share(w.pumped_l)}%`,
                  width: `${share(planned)}%`,
                  background: "repeating-linear-gradient(135deg, #0f7c86 0 3px, #cbe6e8 3px 6px)",
                }}
              />
            </div>
            <p className={`mt-1.5 text-sm ${w.power ? "text-ink-500" : "font-semibold text-madder-600"}`}>
              {!w.power
                ? "No power, not used in the plan"
                : w.planned_l
                  ? `${litres(w.planned_l)} in planned trips, ${litres(planned)} of it today (hatched)`
                  : "No planned trips from this well"}
            </p>
          </li>
        );
      })}
      <li className="px-4 py-3 text-sm text-ink-500">Safe limits and meter readings are SIMULATED.</li>
    </ul>
  );
}
