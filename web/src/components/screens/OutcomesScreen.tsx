"use client";

import { CheckCircle, Lock, LockOpen, Minus, XCircle } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { useConsole } from "@/components/shell/Session";
import { Chip, Empty, Panel, Segments } from "@/components/ui/Panel";
import { Paged } from "@/components/ui/Paged";
import { useTip } from "@/components/ui/Tip";
import { api } from "@/lib/api";
import { describe } from "@/lib/ledger";
import { names, pct, plural, SOURCE, when } from "@/lib/ops";
import { backAt, rupees, STATUS } from "@/lib/status";
import type { ConsoleState, Ledger, Source } from "@/lib/types";
import { useSize } from "@/lib/useSize";
import { Loading } from "./Loading";

export function OutcomesScreen() {
  const { state } = useConsole();
  if (!state) return <Loading kind="s-outcomes" />;
  return (
    <div className="screen s-outcomes">
      <div className="stack">
        <Funnel state={state} />
        <Errors state={state} />
      </div>
      <Bills state={state} />
      <div className="stack">
        <Tankers state={state} />
        <Audit state={state} />
      </div>
    </div>
  );
}

function Funnel({ state }: { state: ConsoleState }) {
  const { funnel, rupees: money } = state.ops.outcomes;
  const top = Math.max(1, funnel[0].n);
  const share = funnel[funnel.length - 1].n / top;
  return (
    <Panel name="Delivery proof, from bill to payment" title={`${pct(share)} of billed trips are proved and cleared, ${rupees(money.held + money.waiting)} is not paid yet`}>
      <ol className="flex flex-1 flex-col justify-evenly">
        {funnel.map((f, i) => (
          <li key={f.step} className="grid grid-cols-[8.6rem_1fr] items-center gap-2 text-[13px] leading-4">
            <span>{f.step}</span>
            <span className="flex items-center gap-1.5">
              <span aria-hidden="true" className="h-5 rounded-r-sm" style={{ width: `${(78 * f.n) / top}%`, background: ["#141e3c", "#2b4a9b", "#5f79bd", "#0f7c86"][i] }} />
              <b className="text-[15px]">{f.n}</b>
              {i > 0 && funnel[i - 1].n > f.n && <span className="text-[12px] text-madder-600">-{funnel[i - 1].n - f.n}</span>}
            </span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

const ORDER: Source[] = ["sensor", "field", "resident", "delivery"];

function Errors({ state }: { state: ConsoleState }) {
  const [ref, { w, h }] = useSize();
  const { over, tip } = useTip();
  const { errors } = state.ops.outcomes;
  const learned = state.ops.outcomes.learned.filter((l) => Math.abs(l.factor - 1) >= 0.01);
  const n = names(state);
  const shown = ORDER.filter((s) => errors.by_source[s]);
  const L = 104;
  const span = 0.4;
  const x = (e: number) => L + ((Math.max(-span, Math.min(span, e)) + span) / (2 * span)) * (w - L - 44);
  const lane = (h - 34) / Math.max(1, shown.length);
  const best = [...shown].sort((a, b) => errors.by_source[a]!.mean_abs - errors.by_source[b]!.mean_abs)[0];
  return (
    <Panel
      name="Forecast error, share of the tank"
      title={best ? `${SOURCE[best]}s come closest, ${pct(errors.by_source[best]!.mean_abs)} off` : "No readings yet"}
      aside={<Chip tone="warn">SIMULATED</Chip>}
    >
      <div ref={ref} className="min-h-0 flex-1">
        {w > 0 && (
          <svg width={w} height={h} role="group" aria-label={`${errors.rows.length} readings by source`} className="block text-[12px]">
            {[-0.4, -0.2, 0, 0.2, 0.4].map((e) => (
              <g key={e}>
                <line x1={x(e)} x2={x(e)} y1={0} y2={h - 32} stroke={e === 0 ? "#141e3c" : "#dde1e8"} />
                <text x={x(e)} y={h - 19} textAnchor="middle" fill="#5a6478" fontSize={11.5}>
                  {e === 0 ? "0" : `${e > 0 ? "+" : ""}${Math.round(100 * e)}%`}
                </text>
              </g>
            ))}
            {shown.map((s, i) => {
              const y = i * lane + lane / 2;
              return (
                <g key={s}>
                  <text x={0} y={y + 4} fontWeight={600} fill="#141e3c">
                    {SOURCE[s]}
                  </text>
                  {errors.rows
                    .filter((r) => r.source === s)
                    .map((r, k) => (
                      <circle
                        key={k}
                        cx={x(r.error)}
                        cy={y + ((k % 3) - 1) * Math.min(7, lane / 5)}
                        r={4.2}
                        fill={r.simulated ? "#a4adc0" : "#2b4a9b"}
                        stroke="#fff"
                        {...over(`${n.village(r.village_id)}, ${when(state, r.at_h)}: ${r.error >= 0 ? "+" : "-"}${pct(Math.abs(r.error))} of the tank`)}
                      />
                    ))}
                  <text x={w} y={y + 4} textAnchor="end" fontWeight={800} fill="#141e3c">
                    {pct(errors.by_source[s]!.mean_abs)}
                  </text>
                </g>
              );
            })}
            <text x={0} y={h - 3} fill="#5a6478">
              {learned.length
                ? `Fed back: ${learned.slice(0, 2).map((l) => `${n.village(l.village_id)} uses ${l.factor >= 1 ? "+" : "-"}${Math.abs(Math.round(100 * (l.factor - 1)))}%`).join(", ")}`
                : "New readings correct each village's daily use from here on."}
            </text>
          </svg>
        )}
      </div>
      {tip}
    </Panel>
  );
}

const CHECKS: [string, string][] = [
  ["C1", "Vehicle"],
  ["C2", "Road"],
  ["C3", "Speed"],
  ["C4", "Overlap"],
  ["C5", "Well total"],
  ["C6", "Tank room"],
  ["C7", "Village"],
  ["C8", "Level"],
];

function Mark({ r, code }: { r: string; code: string }) {
  if (r === "pass") return <CheckCircle aria-label="passes" weight="fill" size={16} className="mx-auto text-water-600" />;
  if (r === "fail")
    return code === "C5" ? (
      <span title="A note only, this never holds a bill" className="mx-auto block w-fit rounded bg-stone-50 px-1 text-[11.5px] font-bold text-stone-800">
        note
      </span>
    ) : (
      <XCircle aria-label="fails" weight="fill" size={16} className="mx-auto text-madder-600" />
    );
  return <Minus aria-label="not known" size={13} className="mx-auto text-ink-500" />;
}

const FILTERS = [
  ["all", "All"],
  ["waiting", "Waiting"],
  ["held", "Held"],
  ["cleared", "Cleared"],
] as const;

function Bills({ state }: { state: ConsoleState }) {
  const { openBill } = useConsole();
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("all");
  const { checks, status } = state.ops.outcomes;
  const rank = { waiting: 0, held: 1, cleared: 2 };
  const bills = state.bills.filter((b) => filter === "all" || b.status === filter).sort((a, b) => rank[a.status] - rank[b.status] || b.end_h - a.end_h);
  const cols = "grid-cols-[minmax(0,1fr)_repeat(8,minmax(0,26px))_72px]";
  return (
    <Panel
      name="Trip bills against eight checks"
      title={`${status.cleared} cleared, ${status.waiting} wait for a village, ${status.held} held for a check`}
      aside={<Segments label="Bills" value={filter} options={FILTERS} onChange={setFilter} />}
    >
      <div className={`grid ${cols} items-end gap-x-0.5 border-b border-indigo-900 pb-1 text-[11.5px] font-semibold text-ink-500`}>
        <span>Bill</span>
        {CHECKS.map(([c, name]) => (
          <span key={c} className="flex h-[62px] items-end justify-center">
            <span className="rotate-180 whitespace-nowrap [writing-mode:vertical-rl]">{name}</span>
          </span>
        ))}
        <span className="text-right">Payment</span>
      </div>
      <Paged items={bills} row={40} label="Trip bills" empty="No bill is in this state.">
        {(b) => (
          <button id={`bill-${b.id}`} type="button" onClick={() => openBill(b.id)} className={`grid h-full w-full ${cols} items-center gap-x-0.5 text-left text-[13px] leading-4 hover:bg-indigo-50`}>
            <span className="min-w-0">
              <span className="block truncate font-semibold">
                {b.village_name}, {rupees(b.rupees)}
              </span>
              <span className="block truncate text-[12px] text-ink-500">
                {b.id}, {b.reg.replace("RJ99 ", "")}
              </span>
            </span>
            {CHECKS.map(([c]) => (
              <Mark key={c} code={c} r={checks[b.id]?.[c] ?? "unknown"} />
            ))}
            <span className={`justify-self-end rounded px-1.5 text-[12px] font-bold leading-5 ${STATUS[b.status].tint} ${STATUS[b.status].text}`}>
              {b.status === "held" ? "Held" : STATUS[b.status].label}
            </span>
          </button>
        )}
      </Paged>
    </Panel>
  );
}

function Tankers({ state }: { state: ConsoleState }) {
  const { tankers, trips } = state.ops.outcomes;
  const mine = (id: string) => state.planned.filter((t) => t.tanker_id === id);
  // Until a trip is finished there is nothing to count, so the plan's own hours are shown and named as such.
  const rows = trips.done
    ? tankers.map((t) => ({ id: t.id, hours: t.hours, of: t.open_h, trips: t.trips }))
    : tankers.map((t) => ({
        id: t.id,
        hours: mine(t.id).reduce((n, p) => n + backAt(p) - p.depart_h + 25 / 60, 0),
        of: state.ops.plan.tanker_minutes_open / 60 / tankers.length,
        trips: mine(t.id).length,
      }));
  const used = rows.reduce((n, t) => n + t.hours, 0) / Math.max(0.1, rows.reduce((n, t) => n + t.of, 0));
  return (
    <Panel
      name={trips.done ? "Tanker hours used since this session opened" : "Tanker hours booked by the plan, none used yet"}
      title={trips.done ? `${pct(used)} of open tanker hours were on a trip` : `The plan books ${pct(used)} of open hours. Used hours show here once trips finish`}
    >
      <ul className="flex flex-1 flex-col justify-evenly text-[12.5px]">
        {rows.map((t) => (
          <li key={t.id} className="grid grid-cols-[2rem_1fr_8.5rem] items-center gap-2 leading-4">
            <b>{t.id}</b>
            <span aria-hidden="true" className="h-2.5 rounded-sm bg-cloth-50 ring-1 ring-line">
              <span className={`block h-full rounded-sm ${trips.done ? "bg-indigo-600" : "bg-indigo-600/40"}`} style={{ width: `${Math.min(100, (100 * t.hours) / Math.max(0.1, t.of))}%` }} />
            </span>
            <span className="text-right">
              {t.hours.toFixed(1)} of {t.of.toFixed(0)} h, {plural(t.trips, "trip")}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

const TABS = [
  ["ledger", "Sealed ledger"],
  ["decisions", "Decisions"],
] as const;

function Audit({ state }: { state: ConsoleState }) {
  const { sid } = useConsole();
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("ledger");
  const [real, setReal] = useState<Ledger | null>(null);
  const [copy, setCopy] = useState<{ ledger: Ledger; index: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const version = state.version;
  useEffect(() => {
    if (!sid) return;
    let live = true;
    api.ledger(sid).then(
      (l) => live && (setReal(l), setError(null)),
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [sid, version]);
  const { decisions } = state.ops.outcomes;
  const shown = copy?.ledger ?? real;
  const broken = shown?.first_break ?? null;
  const title =
    tab === "decisions"
      ? `${decisions.approved} approved, ${decisions.rejected} refused, ${decisions.automatic} moved without asking`
      : copy
        ? `Entry ${copy.index + 1} was changed in a copy. The chain breaks at entry ${(broken ?? 0) + 1}`
        : shown
          ? broken === null
            ? `${shown.entries.length} entries. The chain is whole`
            : `The chain is broken at entry ${broken + 1}`
          : "Reading the chain";
  const rows = shown ? shown.entries.map((e, i) => ({ e, i })).reverse() : [];
  return (
    <Panel name="Audit trail" title={<span role="status">{title}</span>} aside={<Segments label="Show" value={tab} options={TABS} onChange={setTab} />}>
      {tab === "decisions" ? (
        <Paged items={[...decisions.log].reverse()} row={42} label="Decisions" empty="Every approval, refusal and automatic move is kept here.">
          {(d) => (
            <div className="flex h-full items-center gap-2 text-[13px] leading-[17px]">
              <Chip tone="blue">{d.level}</Chip>
              <div className="min-w-0">
                <p className="truncate font-semibold" title={d.what}>
                  {d.what}
                </p>
                <p className="truncate text-[12px] text-ink-500" title={d.note}>
                  {when(state, d.at_h)}, {d.action} by the {d.by}
                  {d.note && `. ${d.note}`}
                </p>
              </div>
            </div>
          )}
        </Paged>
      ) : error && !shown ? (
        <Empty>{error}</Empty>
      ) : (
        <Paged
          key={copy ? "copy" : "real"}
          items={copy ? [...rows].reverse().slice(Math.max(0, copy.index - 1)) : rows}
          row={42}
          label="Ledger entries"
          empty="Nothing has been written down yet."
          foot={
            copy ? (
              <button type="button" className="font-semibold text-indigo-600 underline" onClick={() => setCopy(null)}>
                Show the real ledger
              </button>
            ) : (
              "Change an entry in a copy to test the seal"
            )
          }
        >
          {({ e, i }) => {
            const bad = broken !== null && i >= broken;
            return (
              <div className={`flex h-full items-center gap-2 text-[13px] leading-[17px] ${broken === i ? "bg-madder-50" : bad ? "bg-stone-50" : ""}`}>
                {bad ? <LockOpen aria-label="Seal broken" weight="fill" size={16} className="shrink-0 text-madder-600" /> : <Lock aria-label="Sealed" weight="fill" size={16} className="shrink-0 text-water-600" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate" title={describe(e, state)}>
                    {describe(e, state)}
                  </p>
                  <p className="font-mono text-[11.5px] text-ink-500">
                    {i + 1}. {i ? e.prev.slice(0, 8) : "start"} to {e.hash.slice(0, 8)}
                  </p>
                </div>
                {!copy && (
                  <button
                    type="button"
                    className="btn btn-quiet !min-h-7 !px-2 !text-[12.5px]"
                    aria-label={`Change in a copy, entry ${i + 1}`}
                    onClick={() => sid && api.tamper(sid, i).then((ledger) => setCopy({ ledger, index: i }), (x: Error) => setError(x.message))}
                  >
                    Change
                  </button>
                )}
              </div>
            );
          }}
        </Paged>
      )}
    </Panel>
  );
}
