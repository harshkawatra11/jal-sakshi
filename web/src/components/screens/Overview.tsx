"use client";

import { CaretRight, Check, PhoneCall, Receipt, ShuffleAngular, WarningCircle } from "@phosphor-icons/react";
import { useState, type ReactNode } from "react";
import { Strip } from "@/components/control/Strip";
import { useConsole } from "@/components/shell/Session";
import { useAnswer } from "@/components/shell/useAnswer";
import { Chip, Panel, Segments } from "@/components/ui/Panel";
import { Paged } from "@/components/ui/Paged";
import { Shift } from "@/components/ui/Shift";
import { Spark } from "@/components/ui/Spark";
import { Tank } from "@/components/ui/Tank";
import { api } from "@/lib/api";
import { planApproved } from "@/lib/approve";
import { KIND, kl, names, pct, plural, WELL_COLOUR } from "@/lib/ops";
import { rupees, soonestDry } from "@/lib/status";
import type { ConsoleState, Recommendation } from "@/lib/types";
import { DistrictMapView } from "./DistrictMapView";
import { Loading } from "./Loading";
import { TankShelf } from "./TankShelf";

export function Overview() {
  const { state, busy, act, say, trip } = useConsole();
  const [hour, setHour] = useState<number | null>(null);
  if (!state) return <Loading kind="s-overview" areas={["g-kpi", "g-map", "g-list", "g-strip"]} />;
  const proposed = state.planned.filter((t) => !t.approved).length;

  const roads = async (run: (sid: string) => Promise<unknown>) => {
    const after = (await act("warn", run as (sid: string) => ReturnType<typeof api.clearWarnings>)) as ConsoleState | null;
    if (!after) return;
    const p = after.ops.proposal;
    say(p ? `${plural(p.changes.length, "trip")} must change. The new plan waits for you.` : "The plan still holds. No trip had to move.");
  };

  return (
    <div className="screen s-overview">
      <Tiles state={state} />
      <Panel
        className="g-map"
        name="Where the water is, on what the tanks hold now"
        kind="SIMULATED"
        flush
        title={mapTitle(state)}
        aside={
          proposed > 0 ? (
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy !== null}
              onClick={async () => {
                if (await act("approve-plan", (s) => api.approvePlan(s, state.ops.plan.version), planApproved)) say(`Plan ${state.ops.plan.version} approved, ${plural(proposed, "trip")}.`);
              }}
            >
              <Check aria-hidden="true" weight="bold" /> Approve plan {state.ops.plan.version}, {plural(proposed, "trip")}
            </button>
          ) : (
            <Chip tone="good" dot>
              Plan {state.ops.plan.version} approved
            </Chip>
          )
        }
      >
        <DistrictMapView hour={hour} />
        <TankShelf state={state} />
      </Panel>
      <Attention state={state} />
      <Strip
        className="g-strip"
        state={state}
        hover={hour}
        busy={busy}
        selectedTrip={trip}
        onHover={setHour}
        onWarn={(w) => roads((s) => api.warn(s, w))}
        onClear={() => roads((s) => api.clearWarnings(s))}
      />
    </div>
  );
}

function mapTitle(state: ConsoleState) {
  const day = state.villages.filter((v) => v.hours_left < 24).length;
  const likely = state.villages.filter((v) => state.ops.villages[v.id].p_dry_48h >= 0.5).length;
  const under = `${plural(day, "village")} ${day === 1 ? "holds" : "hold"} under a day of water`;
  if (likely) return `${day ? `${under}, ` : ""}${likely} ${day ? "are" : "villages are"} likely dry in 48 h`;
  return day ? `${under}, none likely dry in 48 h` : "No village is likely to run dry in 48 h";
}

function Cell({ name, value, note, children }: { name: string; value: ReactNode; note: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col justify-between border-line px-3.5 py-1.5 max-xl:border-b max-xl:odd:border-r xl:border-r xl:last:border-r-0">
      <p className="text-note text-ink-500">{name}</p>
      <div className="flex h-[30px] items-center justify-between gap-2">
        <p className="whitespace-nowrap text-figure font-medium tracking-[-0.02em]">{value}</p>
        {children}
      </div>
      <p className="text-note">{note}</p>
    </div>
  );
}

function Tiles({ state }: { state: ConsoleState }) {
  const { ops } = state;
  const { approved, planned } = ops.curve;
  const first = soonestDry(state.villages)[0];
  const day = Math.max(...approved.slice(0, 24 / ops.curve.step_h + 1));
  const mine = state.planned.filter((t) => t.approved).length;
  const today = Math.floor(state.now_h / 24);
  const booked = ops.plan.wells.filter((w) => w.day === today);
  const share = (rows: typeof booked) => rows.reduce((n, w) => n + w.used_l, 0) / Math.max(1, rows.reduce((n, w) => n + w.limit_l, 0));
  const { rupees: money, status } = ops.outcomes;
  const [left, open] = [ops.unmet_72h_l.approved, ops.unmet_72h_l.planned];
  return (
    <section aria-label="The district in six numbers" className="g-kpi panel is-auto !grid grid-cols-2 xl:grid-cols-[1.12fr_repeat(5,minmax(0,1fr))]">
      <Cell name="Unmet water, next 72 h" value={left - open > 500 ? <Shift size="figure" from={Math.round(left / 1000)} to={kl(open)} /> : kl(left)} note={left - open > 500 ? "now, and if every trip goes" : "with the trips you approved"} />
      <Cell name="Below a day of reserve" value={approved[0]} note={day > approved[0] ? `${day} within 24 h as approved` : "and no more within 24 h"}>
        <Spark values={approved} against={planned} colour="#a62b32" />
      </Cell>
      <Cell name="First to run dry" value={`${Math.floor(first.hours_left)} h`} note={`${first.name}, ${first.people.toLocaleString("en-IN")} people`}>
        <Tank level={first.level_l / first.capacity_l} hours={first.hours_left} />
      </Cell>
      <Cell name="Trips approved" value={mine} note={`of ${state.planned.length}, ${kl(state.planned.reduce((n, t) => n + t.litres, 0))} in three days`}>
        <span aria-hidden="true" className="h-1.5 w-16 overflow-hidden rounded-full bg-line">
          <span className="block h-full rounded-full bg-indigo-600" style={{ width: `${(100 * mine) / Math.max(1, state.planned.length)}%` }} />
        </span>
      </Cell>
      <Cell name="Well water booked today" value={pct(share(booked))} note="of the safe daily limit">
        <span className="flex h-7 items-end gap-1" aria-hidden="true">
          {booked.map((w) => (
            <span key={w.well_id} className="flex h-full w-2.5 items-end rounded-[3px] bg-line">
              <span className="w-full rounded-[3px]" style={{ height: `${Math.min(100, (100 * w.used_l) / Math.max(1, w.limit_l))}%`, background: WELL_COLOUR[w.well_id] }} />
            </span>
          ))}
        </span>
      </Cell>
      <Cell name="Bills without proof yet" value={rupees(money.waiting + money.held)} note={`${status.waiting} wait for a village, ${status.held} held`} />
    </section>
  );
}

const FILTERS = [
  ["all", "All"],
  ["water", "Water"],
  ["proof", "Proof"],
] as const;

function Attention({ state }: { state: ConsoleState }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("all");
  const recs = state.ops.recs.filter((r) => filter === "all" || (filter === "proof") === Boolean(r.bill_id));
  const urgent = state.ops.recs.filter((r) => r.kind === "dispatch" && (r.impact.before ?? 0) >= 0.5).length;
  return (
    <Panel
      className="g-list"
      name="Chance of a dry tank in 48 h, now and after"
      title={
        state.ops.proposal
          ? `Plan ${state.ops.proposal.version} waits for your decision`
          : urgent
            ? `${plural(urgent, "village")} likely to run dry in 48 h`
            : state.ops.recs.length
              ? "No village is likely to run dry in 48 h"
              : "Nothing waits for you"
      }
      aside={<Segments label="Show" value={filter} options={FILTERS} onChange={setFilter} />}
    >
      <Paged items={recs} row={52} label="Recommendations" empty="Nothing here needs you now.">
        {(r) => <Row r={r} state={state} />}
      </Paged>
    </Panel>
  );
}

const ICON = { replan: ShuffleAngular, ask: PhoneCall, payment: Receipt, check: WarningCircle, dispatch: Check } as const;

function Row({ r, state }: { r: Recommendation; state: ConsoleState }) {
  const { openRec, pickVillage, busy } = useConsole();
  const answer = useAnswer();
  const v = r.village_id ? state.villages.find((x) => x.id === r.village_id) : null;
  const n = names(state);
  const first = state.planned.find((t) => t.id === r.trip_ids[0]);
  const Icon = ICON[r.kind];
  const line =
    r.kind === "dispatch" && v && first
      ? `${Math.floor(v.hours_left)} h left. ${first.tanker_id} from ${n.well(first.well_id)}`
      : r.kind === "replan"
        ? `${r.trigger}. ${r.action}.`
        : r.kind === "ask"
          ? `${rupees(r.impact.rupees ?? 0)} and ${kl(r.litres)} wait for an answer`
          : r.kind === "payment"
            ? r.trigger
            : r.action;
  return (
    <div className="flex h-full items-center gap-2.5">
      <button
        type="button"
        onClick={() => {
          if (r.village_id) pickVillage(r.village_id);
          openRec(r.id);
        }}
        className="group flex h-full min-w-0 flex-1 items-center gap-3 text-left"
      >
        <span className="grid w-[22px] shrink-0 place-items-center">
          {r.kind === "dispatch" && v ? <Tank level={v.level_l / v.capacity_l} hours={v.hours_left} /> : <Icon aria-hidden="true" size={19} className="text-ink-500" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-body font-medium group-hover:underline">{r.title}</span>
          <span className="block truncate text-note text-ink-500" title={line}>
            {line}
          </span>
        </span>
        {r.impact.before !== null && r.impact.after !== null && <Shift from={pct(r.impact.before)} to={pct(r.impact.after)} />}
      </button>
      {r.kind === "dispatch" || r.kind === "replan" ? (
        <button type="button" className="btn btn-quiet !min-h-[30px] !px-2.5" disabled={busy !== null} aria-label={`Approve: ${r.title}`} onClick={() => answer(r, "approve")}>
          Approve
        </button>
      ) : (
        <button type="button" className="btn !min-h-[30px] !px-1 text-indigo-600 hover:underline" aria-label={`Open: ${r.title}`} onClick={() => (r.bill_id ? answer(r, "approve") : openRec(r.id))}>
          {r.bill_id ? "Open bill" : KIND[r.kind]} <CaretRight aria-hidden="true" size={12} weight="bold" />
        </button>
      )}
    </div>
  );
}
