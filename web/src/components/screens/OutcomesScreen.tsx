"use client";

import { CaretRight, Check, Lock, LockOpen, X } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { useConsole } from "@/components/shell/Session";
import { Chip, Empty, Key, Panel, Segments, type Tone } from "@/components/ui/Panel";
import { Paged } from "@/components/ui/Paged";
import { useTip } from "@/components/ui/Tip";
import { api } from "@/lib/api";
import { recall, remember } from "@/lib/keep";
import { describe } from "@/lib/ledger";
import { names, pct, plural, SOURCE, when } from "@/lib/ops";
import { backAt, rupees, STATUS } from "@/lib/status";
import type { ConsoleState, Ledger, Source } from "@/lib/types";
import { useSize } from "@/lib/useSize";
import { Loading } from "./Loading";

export function OutcomesScreen() {
  const { state } = useConsole();
  if (!state) return <Loading kind="s-outcomes" areas={["flow", "", "", ""]} />;
  return (
    <div className="screen s-outcomes">
      <Flow state={state} />
      <Bills state={state} />
      <div className="stack">
        <Errors state={state} />
        <Tankers state={state} />
      </div>
      <Audit state={state} />
    </div>
  );
}

const PAY = [
  ["cleared", "Cleared", "#0f7c86"],
  ["waiting", "Waiting for a village", "#d9a441"],
  ["held", "Held for a check", "#a62b32"],
] as const;

/** From bill to payment: what each step lets through, and where the money stands. */
function Flow({ state }: { state: ConsoleState }) {
  const { funnel, rupees: money } = state.ops.outcomes;
  const top = Math.max(1, funnel[0].n);
  const all = Math.max(1, money.cleared + money.waiting + money.held);
  return (
    <section aria-label="Delivery proof, from bill to payment" className="flow panel is-auto overflow-hidden min-[1200px]:!flex-row">
      <ol className="grid min-w-0 flex-[1.5] grid-cols-2 divide-line min-[1200px]:grid-cols-4 min-[1200px]:divide-x">
        {funnel.map((f, i) => {
          const lost = i ? funnel[i - 1].n - f.n : 0;
          return (
            <li key={f.step} className="relative flex flex-col justify-center overflow-hidden px-4 py-2.5">
              {/* The tank of this step: how much of what was billed is still in it. */}
              <span aria-hidden="true" className="absolute inset-x-0 bottom-0 bg-water-50 transition-[height] duration-200" style={{ height: `${(100 * f.n) / top}%` }} />
              <span className="relative text-note text-ink-500">{f.step.replace("Possible on", "Passed")}</span>
              <span className="relative flex items-baseline gap-2">
                <b className="text-figure font-medium tracking-[-0.02em]">{f.n}</b>
                {lost > 0 && <span className={`text-note font-medium ${i === 2 ? "text-stone-800" : "text-madder-600"}`}>{lost} {i === 2 ? "waiting" : "stopped here"}</span>}
              </span>
              <span className="relative text-note text-ink-500">{i ? `${pct(f.n / top)} of billed` : "since the replay began"}</span>
              {i < funnel.length - 1 && <CaretRight aria-hidden="true" size={12} weight="bold" className="absolute right-1.5 top-1/2 -mt-1.5 hidden text-ink-500 min-[1200px]:block" />}
            </li>
          );
        })}
      </ol>
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5 border-line px-4 py-2.5 max-[1199px]:border-t min-[1200px]:border-l">
        <h2 className="text-title font-semibold">
          {rupees(money.cleared)} is proved, {rupees(money.held + money.waiting)} is not paid yet
        </h2>
        <span aria-hidden="true" className="flex h-2.5 gap-0.5 overflow-hidden rounded-full">
          {PAY.map(([k, , colour]) => (
            <span key={k} style={{ width: `${(100 * money[k]) / all}%`, background: colour }} />
          ))}
        </span>
        <span className="flex flex-wrap gap-x-3">
          {PAY.map(([k, name, colour]) => (
            <Key key={k} colour={colour} name={`${name} ${rupees(money[k])}`} />
          ))}
        </span>
      </div>
    </section>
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
  const L = 96;
  const span = 0.4;
  const x = (e: number) => L + ((Math.max(-span, Math.min(span, e)) + span) / (2 * span)) * (w - L - 44);
  const lane = (h - 18) / Math.max(1, shown.length);
  const off = (s: Source) => `${(100 * errors.by_source[s]!.mean_abs).toFixed(1).replace(".0", "")}%`;
  const best = [...shown].sort((a, b) => errors.by_source[a]!.mean_abs - errors.by_source[b]!.mean_abs)[0];
  return (
    <Panel
      name="Forecast error, share of a tank"
      kind="SIMULATED"
      title={best ? `${SOURCE[best]}s come closest, ${off(best)} off` : "No readings yet"}
    >
      <div ref={ref} className="min-h-0 flex-1">
        {w > 0 && (
          <svg width={w} height={h} role="group" aria-label={`${errors.rows.length} readings by source`} className="block text-note">
            {[-0.4, -0.2, 0, 0.2, 0.4].map((e) => (
              <g key={e}>
                <line x1={x(e)} x2={x(e)} y1={0} y2={h - 16} stroke={e === 0 ? "#182036" : "#e2e6ed"} />
                <text x={x(e)} y={h - 3} textAnchor="middle" fill="#596378" fontSize={11}>
                  {e === 0 ? "0" : `${e > 0 ? "+" : ""}${Math.round(100 * e)}%`}
                </text>
              </g>
            ))}
            {shown.map((s, i) => {
              const y = i * lane + lane / 2;
              return (
                <g key={s}>
                  <text x={0} y={y + 4} fontWeight={500} fill="#182036">
                    {SOURCE[s]}
                  </text>
                  {errors.rows
                    .filter((r) => r.source === s)
                    .map((r, k) => (
                      <circle
                        key={k}
                        cx={x(r.error)}
                        cy={y + ((k % 3) - 1) * Math.min(7, lane / 5)}
                        r={4}
                        fill={r.simulated ? "#9fb0dc" : "#2c4a9e"}
                        stroke="#fff"
                        {...over(`${n.village(r.village_id)}, ${when(state, r.at_h)}: ${r.error >= 0 ? "+" : "-"}${pct(Math.abs(r.error))} of the tank`)}
                      />
                    ))}
                  <text x={w} y={y + 4} textAnchor="end" fontWeight={600} fill="#182036">
                    {off(s)}
                  </text>
                </g>
              );
            })}
          </svg>
        )}
      </div>
      <p className="pt-1 text-note text-ink-500">
        {learned.length
          ? `Fed back: ${learned.slice(0, 2).map((l) => `${n.village(l.village_id)} uses ${l.factor >= 1 ? "+" : "-"}${Math.abs(Math.round(100 * (l.factor - 1)))}%`).join(", ")}`
          : "Each new reading corrects that village's daily use."}
      </p>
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
  if (r === "pass")
    return (
      <span className="mx-auto grid size-5 place-items-center rounded-[5px] bg-water-50 text-water-600">
        <Check aria-label="passes" weight="bold" size={11} />
      </span>
    );
  if (r !== "fail") return <span role="img" aria-label="not known" className="mx-auto block size-5 rounded-[5px] border border-dashed border-line-strong" />;
  return code === "C5" ? (
    <span title="A note only, this never holds a bill" className="mx-auto grid h-5 place-items-center rounded-[5px] bg-stone-50 px-0.5 text-[10.5px] font-medium text-stone-800">
      note
    </span>
  ) : (
    <span className="mx-auto grid size-5 place-items-center rounded-[5px] bg-madder-600 text-white">
      <X aria-label="fails" weight="bold" size={11} />
    </span>
  );
}

const PAID: Record<"waiting" | "held" | "cleared", Tone> = { waiting: "warn", held: "bad", cleared: "good" };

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
  const cols = "grid-cols-[minmax(0,1fr)_repeat(8,minmax(0,20px))_66px] sm:grid-cols-[minmax(0,1fr)_repeat(8,minmax(0,27px))_76px]";
  return (
    <Panel
      name="Bills against eight checks"
      kind="SIMULATED"
      title={`${status.cleared} cleared, ${status.waiting} waiting, ${status.held} held`}
      aside={<Segments label="Bills" value={filter} options={FILTERS} onChange={setFilter} />}
    >
      <div className={`grid ${cols} items-end gap-x-0.5 border-b border-line pb-1.5 text-micro text-ink-500`}>
        <span>Bill</span>
        {CHECKS.map(([c, name]) => (
          <span key={c} className="flex h-[58px] items-end justify-center">
            <span className="rotate-180 whitespace-nowrap [writing-mode:vertical-rl]">{name}</span>
          </span>
        ))}
        <span className="text-right">Payment</span>
      </div>
      <Paged items={bills} row={40} label="Trip bills" empty="No bill is in this state.">
        {(b) => (
          <button id={`bill-${b.id}`} type="button" onClick={() => openBill(b.id)} className={`grid h-full w-full ${cols} items-center gap-x-0.5 rounded-md text-left text-body transition-colors duration-150 hover:bg-cloth-25`}>
            <span className="min-w-0">
              <span className="block truncate font-medium">
                {b.village_name}, {rupees(b.rupees)}
              </span>
              <span className="block truncate text-note text-ink-500">
                {b.id}, {b.reg.replace("RJ99 ", "")}
              </span>
            </span>
            {CHECKS.map(([c]) => (
              <Mark key={c} code={c} r={checks[b.id]?.[c] ?? "unknown"} />
            ))}
            <span className="justify-self-end">
              <Chip tone={PAID[b.status]} dot>
                {b.status === "held" ? "Held" : STATUS[b.status].label}
              </Chip>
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
      name={trips.done ? "Hours used since this session opened" : "Hours booked by the plan, none used yet"}
      title={trips.done ? `${pct(used)} of open tanker hours were on a trip` : `The plan books ${pct(state.ops.plan.tanker_minutes / Math.max(1, state.ops.plan.tanker_minutes_open))} of open tanker hours`}
    >
      <ul className="flex flex-1 flex-col justify-between text-note">
        {rows.map((t) => (
          <li key={t.id} className="grid grid-cols-[1.6rem_1fr_7.6rem] items-center gap-2">
            <b className="font-medium">{t.id}</b>
            <span aria-hidden="true" className="h-2 rounded-full bg-cloth-50">
              <span className={`block h-full rounded-full ${trips.done ? "bg-indigo-600" : "bg-indigo-100"}`} style={{ width: `${Math.min(100, (100 * t.hours) / Math.max(0.1, t.of))}%` }} />
            </span>
            <span className="text-right">
              {t.hours.toFixed(1)} of {t.of.toFixed(0)} h <span className="text-ink-500">{plural(t.trips, "trip")}</span>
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
  const [read, setReal] = useState<Ledger | null>(null);
  const [copy, setCopy] = useState<{ ledger: Ledger; index: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = `ledger:${sid}:${state.version}`;
  const real = recall<Ledger>(key) ?? read;
  useEffect(() => {
    if (!sid) return;
    let live = true;
    remember(key, () => api.ledger(sid)).then(
      (l) => live && (setReal(l), setError(null)),
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [sid, key]);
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
    <Panel name="Each entry seals the one before it" title={<span role="status">{title}</span>}>
      <div className="pb-1.5">
        <Segments wide label="Show" value={tab} options={TABS} onChange={setTab} />
      </div>
      {tab === "decisions" ? (
        <Paged items={[...decisions.log].reverse()} row={46} label="Decisions" empty="Every approval, refusal and automatic move is kept here.">
          {(d) => (
            <div className="flex h-full items-center gap-2.5 text-body">
              <Chip tone="blue">{d.level}</Chip>
              <div className="min-w-0">
                <p className="truncate font-medium" title={d.what}>
                  {d.what}
                </p>
                <p className="truncate text-note text-ink-500" title={d.note}>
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
          row={58}
          label="Ledger entries"
          empty="Nothing has been written down yet."
          foot={
            copy ? (
              <button type="button" className="link" onClick={() => setCopy(null)}>
                Show the real ledger
              </button>
            ) : (
              "Change one to test the seal"
            )
          }
        >
          {({ e, i }) => {
            const bad = broken !== null && i >= broken;
            return (
              <div className={`relative flex h-full items-center gap-2.5 text-body ${broken === i ? "wash -mx-2 rounded-md bg-madder-50 px-2" : ""}`}>
                {/* The chain itself. After a break nothing below it can be trusted, so the line stops being whole. */}
                <span aria-hidden="true" className={`absolute inset-y-0 w-0 border-l-[1.5px] ${broken === i ? "left-[18px]" : "left-[10px]"} ${bad ? "border-dashed border-madder-600/50" : "border-water-600/40"}`} />
                <span className={`relative grid size-[21px] shrink-0 place-items-center rounded-full border-2 border-white ${bad ? "bg-madder-600 text-white" : "bg-water-100 text-water-700"}`}>
                  {bad ? <LockOpen aria-label="Seal broken" weight="fill" size={11} /> : <Lock aria-label="Sealed" weight="fill" size={11} />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-note" title={describe(e, state)}>
                    {describe(e, state)}
                  </p>
                  <p className="font-mono text-micro text-ink-500">
                    {i + 1}. {i ? e.prev.slice(0, 8) : "start"} to {e.hash.slice(0, 8)}
                  </p>
                </div>
                {!copy && (
                  <button
                    type="button"
                    className="btn btn-quiet !min-h-7 !px-2 !text-note"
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
