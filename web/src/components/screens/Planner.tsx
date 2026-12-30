"use client";

import { ArrowsClockwise, Check } from "@phosphor-icons/react";
import { useState } from "react";
import { useConsole } from "@/components/shell/Session";
import { useAnswer } from "@/components/shell/useAnswer";
import { Chip, Panel, Segments } from "@/components/ui/Panel";
import { Paged } from "@/components/ui/Paged";
import { useTip } from "@/components/ui/Tip";
import { api } from "@/lib/api";
import { kl, names, pct, plural, WELL_COLOUR, when, whenIn } from "@/lib/ops";
import { backAt } from "@/lib/status";
import { clock, isoAt } from "@/lib/time";
import type { ConsoleState, PlannedTrip } from "@/lib/types";
import { useSize } from "@/lib/useSize";
import { TankerChart } from "./TankerChart";
import { Loading } from "./Loading";

export function Planner() {
  const { state } = useConsole();
  if (!state) return <Loading kind="s-planner" />;
  return (
    <div className="screen s-planner">
      <div className="stack">
        <Board state={state} />
        <Timeline state={state} />
      </div>
      <div className="stack">
        <Matrix state={state} />
        <Limits state={state} />
      </div>
    </div>
  );
}

interface Card {
  key: string;
  title: string;
  line: string;
  trip?: string;
  rec?: string;
}

function byVillage(state: ConsoleState, trips: PlannedTrip[]): Card[] {
  const n = names(state);
  const groups = new Map<string, PlannedTrip[]>();
  for (const t of trips) groups.set(t.village_id, [...(groups.get(t.village_id) ?? []), t]);
  return [...groups].map(([v, list]) => ({
    key: v,
    title: `${n.village(v)}, ${kl(list.reduce((a, t) => a + t.litres, 0))}`,
    line: `${plural(list.length, "load")}, first ${whenIn(state, list[0].depart_h)}`,
    trip: list[0].id,
  }));
}

function Board({ state }: { state: ConsoleState }) {
  const { act, busy, say } = useConsole();
  const { ops } = state;
  const n = names(state);
  const sorted = [...state.planned].sort((a, b) => a.depart_h - b.depart_h);
  const of = (...s: string[]) => sorted.filter((t) => s.includes(ops.status[t.id]));
  const proposed = sorted.filter((t) => !t.approved);
  const recs: Card[] = ops.recs
    .filter((r) => r.kind === "dispatch")
    .map((r) => ({ key: r.id, rec: r.id, title: r.title.replace(/^Send /, "").replace(/^./, (c) => c.toUpperCase()), line: r.action.split(",")[0], trip: r.trip_ids[0] }));
  const columns: [string, number, Card[], string][] = [
    ["To approve", proposed.length, recs, proposed.length ? "The rest of the plan leaves later than a day and a half from now." : "Every trip is approved."],
    ["Approved", of("approved").length, byVillage(state, of("approved")), "Approve a trip and it appears here."],
    [
      "On the road",
      of("filling", "on the way", "delivered").length,
      of("filling", "on the way", "delivered").map((t) => ({
        key: t.id,
        title: `${t.tanker_id} to ${n.village(t.village_id)}`,
        line: `${ops.status[t.id][0].toUpperCase()}${ops.status[t.id].slice(1)}, due ${clock(isoAt(state.day0, t.arrive_h))}`,
        trip: t.id,
      })),
      "No tanker is out right now. Move the clock.",
    ],
    [
      "Done",
      ops.outcomes.trips.done,
      [...ops.outcomes.trips.rows].reverse().map((d) => ({
        key: d.id,
        title: `${d.tanker_id} to ${n.village(d.village_id)}`,
        line: `Back ${whenIn(state, d.back_h)}${d.late_min > 15 ? `, ${d.late_min} min late` : ""}`,
      })),
      "Nothing finished yet.",
    ],
  ];
  return (
    <Panel
      name={`Decision board, plan ${ops.plan.version}`}
      title={
        proposed.length
          ? `${plural(proposed.length, "trip")} wait for approval. Approving all cuts unmet water from ${kl(ops.unmet_72h_l.approved)} to ${kl(ops.unmet_72h_l.planned)}`
          : `All ${of("approved", "filling", "on the way", "delivered").length} open trips are approved, ${kl(ops.unmet_72h_l.approved)} stay unmet`
      }
      aside={
        <>
          <button
            type="button"
            className="btn btn-quiet !min-h-8 !px-3"
            disabled={busy !== null}
            onClick={async () => {
              if (await act("plan", api.replanAll)) say("Every open trip was planned again. Approved trips were left alone.");
            }}
          >
            <ArrowsClockwise aria-hidden="true" weight="bold" /> Plan again
          </button>
          <button
            type="button"
            className="btn btn-primary !min-h-8 !px-3"
            disabled={busy !== null || !proposed.length}
            onClick={async () => {
              if (await act("approve-plan", (s) => api.approvePlan(s, ops.plan.version))) say(`Plan ${ops.plan.version} approved.`);
            }}
          >
            <Check aria-hidden="true" weight="bold" /> Approve all
          </button>
        </>
      }
    >
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-2 lg:grid-cols-4">
        {columns.map(([name, count, cards, empty]) => (
          <div key={name} className="flex min-h-0 min-w-0 flex-col rounded-md bg-cloth-50 px-2 pt-1">
            <h3 className="flex justify-between pb-0.5 text-[13px] font-bold">
              {name}
              <span className="text-ink-500">{count}</span>
            </h3>
            <Paged items={cards} row={45} label={name} empty={empty}>
              {(c) => <BoardCard c={c} />}
            </Paged>
          </div>
        ))}
      </div>
    </Panel>
  );
}

function BoardCard({ c }: { c: Card }) {
  const { state, openRec, trip, pickTrip, busy } = useConsole();
  const answer = useAnswer();
  const rec = c.rec ? state?.ops.recs.find((r) => r.id === c.rec) : null;
  return (
    <div className="flex h-full items-center gap-1">
      <button
        type="button"
        onClick={() => (c.rec ? openRec(c.rec) : pickTrip(c.trip && c.trip !== trip ? c.trip : null))}
        className={`min-w-0 flex-1 rounded px-1 text-left hover:bg-white ${trip && c.trip === trip ? "bg-white ring-1 ring-indigo-600" : ""}`}
      >
        <span className="block truncate text-[13px] font-semibold leading-[17px]" title={c.title}>
          {c.title}
        </span>
        <span className="block truncate text-[12px] leading-4 text-ink-500" title={c.line}>
          {c.line}
        </span>
      </button>
      {rec && (
        <button
          type="button"
          aria-label={`Approve: ${rec.title}`}
          title="Approve"
          disabled={busy !== null}
          onClick={() => answer(rec, "approve")}
          className="grid size-7 shrink-0 place-items-center rounded border border-line bg-white text-indigo-600 hover:border-indigo-600"
        >
          <Check aria-hidden="true" weight="bold" size={14} />
        </button>
      )}
    </div>
  );
}

function Timeline({ state }: { state: ConsoleState }) {
  // Three working days of 15 hours for each tanker, against the hours its open trips take.
  const busy = state.planned.reduce((n, t) => n + Math.max(0, backAt(t) - Math.max(state.now_h, t.depart_h - 25 / 60)), 0);
  const used = busy / (state.tankers.length * 3 * 15);
  const down = Object.values(state.ops.down).filter((x) => x.length).length;
  return (
    <Panel
      name="Tanker timeline, next 72 hours"
      title={`${state.tankers.length - down} of ${state.tankers.length} tankers in service, ${pct(used)} of their open hours booked`}
      aside={
        <span className="flex gap-2.5 text-[12px] text-ink-500">
          {state.wells.map((w) => (
            <span key={w.id} className="flex items-center gap-1">
              <i className="size-2.5 rounded-sm" style={{ background: WELL_COLOUR[w.id] }} /> {w.name}
            </span>
          ))}
          <span className="flex items-center gap-1">
            <i className="size-2.5 rounded-sm border border-dashed border-ink-500" /> not approved
          </span>
        </span>
      }
    >
      <TankerChart state={state} from={Math.floor(state.now_h)} hours={72} />
    </Panel>
  );
}

function Matrix({ state }: { state: ConsoleState }) {
  const { village, pickVillage } = useConsole();
  const [ref, { h }] = useSize();
  const { over, tip } = useTip();
  const cell = new Map<string, number>();
  for (const t of state.planned) {
    const k = `${t.village_id}|${t.well_id}`;
    cell.set(k, (cell.get(k) ?? 0) + t.litres);
  }
  const total = (id: string, at: 0 | 1) => [...cell].reduce((n, [k, l]) => n + (k.split("|")[at] === id ? l : 0), 0);
  const all = state.planned.reduce((n, t) => n + t.litres, 0);
  const lead = [...state.wells].sort((a, b) => total(b.id, 1) - total(a.id, 1))[0];
  const rows = [...state.villages].sort((a, b) => total(b.id, 0) - total(a.id, 0));
  const top = Math.max(1, ...cell.values());
  const row = Math.max(15, Math.min(26, Math.floor((h - 40) / (rows.length + 1))));
  return (
    <Panel name="Allocation, village by well" title={all ? `${lead.name} carries ${pct(total(lead.id, 1) / all)} of ${kl(all)} in three days` : "No open trips"}>
      <div ref={ref} className="min-h-0 flex-1">
        <table className="w-full table-fixed text-[12px] leading-none">
          <thead>
            <tr className="h-[20px] text-left text-ink-500">
              <th className="w-[30%] font-semibold">Village</th>
              {state.wells.map((w) => (
                <th key={w.id} className="font-semibold">
                  <span className="flex items-center gap-1">
                    <i className="size-2 rounded-sm" style={{ background: WELL_COLOUR[w.id] }} />
                    {w.name}
                  </span>
                </th>
              ))}
              <th className="w-[9%] text-right font-semibold">kL</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((v) => (
              <tr key={v.id} style={{ height: row }} className={`cursor-pointer border-t border-line hover:bg-indigo-50 ${village === v.id ? "bg-indigo-50" : ""}`} onClick={() => pickVillage(v.id)}>
                <th scope="row" className="truncate pr-1 text-left font-semibold" title={v.name}>
                  {v.name}
                </th>
                {state.wells.map((w) => {
                  const l = cell.get(`${v.id}|${w.id}`) ?? 0;
                  return (
                    <td key={w.id} className="pr-2" {...(l ? over(`${v.name} gets ${kl(l)} from ${w.name}`) : {})}>
                      {l > 0 && (
                        <span className="flex items-center gap-1">
                          <span className="h-2 rounded-r-sm" style={{ width: `${(62 * l) / top}%`, background: WELL_COLOUR[w.id] }} />
                          {l / 1000}
                        </span>
                      )}
                    </td>
                  );
                })}
                <td className="text-right font-bold">{total(v.id, 0) / 1000 || ""}</td>
              </tr>
            ))}
            <tr style={{ height: row }} className="border-t border-indigo-900 font-bold">
              <th scope="row" className="text-left">
                All
              </th>
              {state.wells.map((w) => (
                <td key={w.id}>{total(w.id, 1) / 1000}</td>
              ))}
              <td className="text-right">{all / 1000}</td>
            </tr>
          </tbody>
        </table>
      </div>
      {tip}
    </Panel>
  );
}

const TABS = [
  ["wells", "Wells"],
  ["short", "Unmet"],
  ["versions", "Versions"],
] as const;

function Limits({ state }: { state: ConsoleState }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("wells");
  const { plan } = state.ops;
  const n = names(state);
  const days = [...new Set(plan.wells.map((w) => w.day))];
  const tight = [...plan.wells].sort((a, b) => b.used_l / b.limit_l - a.used_l / a.limit_l)[0];
  const day = (d: number) => when(state, d * 24).replace(" 00:00", "");
  const title =
    tab === "wells"
      ? tight.used_l > tight.limit_l
        ? `${n.well(tight.well_id)} can no longer give what is booked. The new plan fixes it`
        : `No well passes its limit. ${n.well(tight.well_id)} is tightest, at ${pct(tight.used_l / Math.max(1, tight.limit_l))}`
      : tab === "short"
        ? plan.short.length
          ? `${plural(plan.short.length, "village")} short of a full reserve, each with its reason`
          : "The plan keeps every village above its reserve"
        : `${plural(plan.history.length, "version")} of the plan so far`;
  return (
    <Panel name="What limits the plan" title={title} aside={<Segments label="Show" value={tab} options={TABS} onChange={setTab} />}>
      {tab === "wells" ? (
        <table className="m-auto w-full text-[12.5px]">
          <thead>
            <tr className="text-left text-ink-500">
              <th className="font-semibold">kL booked of safe limit</th>
              {days.map((d) => (
                <th key={d} className="pb-1 font-semibold">
                  {day(d)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {state.wells.map((w) => (
              <tr key={w.id} className="border-t border-line">
                <th scope="row" className="py-1.5 text-left font-semibold">
                  {w.name}
                  {w.power ? "" : ", no power"}
                </th>
                {days.map((d) => {
                  const x = plan.wells.find((r) => r.well_id === w.id && r.day === d)!;
                  return (
                    <td key={d} className="py-1.5 pr-3">
                      <span className="block leading-4">
                        <b>{Math.round(x.used_l / 1000)}</b> of {Math.round(x.limit_l / 1000)}
                      </span>
                      <span aria-hidden="true" className="mt-0.5 block h-1.5 rounded-sm bg-cloth-50 ring-1 ring-line">
                        <span className="block h-full rounded-sm" style={{ width: `${Math.min(100, (100 * x.used_l) / Math.max(1, x.limit_l))}%`, background: x.used_l > x.limit_l ? "#a62b32" : WELL_COLOUR[w.id] }} />
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      ) : tab === "short" ? (
        <Paged items={plan.short} row={42} label="Unmet demand" empty="Nothing is left unmet in this plan.">
          {(s) => (
            <div className="flex h-full flex-col justify-center text-[13px] leading-[17px]">
              <p className="font-semibold">
                {s.village}, {s.litres.toLocaleString("en-IN")} L short {day(s.by_day).replace(/^T/, "t")}
              </p>
              <p className="truncate text-[12px] text-ink-500" title={s.reason}>
                Because {s.reason}.
              </p>
            </div>
          )}
        </Paged>
      ) : (
        <Paged items={[...plan.history].reverse()} row={42} label="Plan versions" empty="No plan yet.">
          {(p) => (
            <div className="flex h-full items-center gap-2 text-[13px] leading-[17px]">
              <Chip tone={p.version === plan.version ? "blue" : "plain"}>v{p.version}</Chip>
              <div className="min-w-0">
                <p className="truncate font-semibold" title={p.why}>
                  {p.why}
                </p>
                <p className="text-[12px] text-ink-500">
                  {when(state, p.at_h)}, {plural(p.trips, "trip")}, {p.changed ? `${p.changed} changed` : "opening plan"}
                </p>
              </div>
            </div>
          )}
        </Paged>
      )}
    </Panel>
  );
}
