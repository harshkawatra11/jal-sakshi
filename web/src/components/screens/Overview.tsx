"use client";

import { CaretRight, Check } from "@phosphor-icons/react";
import { useState, type ReactNode } from "react";
import { Strip } from "@/components/control/Strip";
import { useConsole } from "@/components/shell/Session";
import { useAnswer } from "@/components/shell/useAnswer";
import { Chip, Panel, Segments } from "@/components/ui/Panel";
import { Paged } from "@/components/ui/Paged";
import { Spark } from "@/components/ui/Spark";
import { api } from "@/lib/api";
import { KIND, kl, LEVEL, names, pct, plural, WELL_COLOUR } from "@/lib/ops";
import { rupees, soonestDry } from "@/lib/status";
import type { ConsoleState, Recommendation } from "@/lib/types";
import { DistrictMapView } from "./DistrictMapView";
import { Loading } from "./Loading";

export function Overview() {
  const { state, busy, act, say, trip } = useConsole();
  const [hour, setHour] = useState<number | null>(null);
  if (!state) return <Loading kind="s-overview" blocks={4} />;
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
        name="Where the water is"
        flush
        title={mapTitle(state)}
        aside={
          proposed > 0 ? (
            <button
              type="button"
              className="btn btn-primary !min-h-8 !px-3"
              disabled={busy !== null}
              onClick={async () => {
                if (await act("approve-plan", (s) => api.approvePlan(s, state.ops.plan.version))) say(`Plan ${state.ops.plan.version} approved, ${plural(proposed, "trip")}.`);
              }}
            >
              <Check aria-hidden="true" weight="bold" /> Approve plan {state.ops.plan.version}, {plural(proposed, "trip")}
            </button>
          ) : (
            <Chip tone="good">Plan {state.ops.plan.version} approved</Chip>
          )
        }
      >
        <DistrictMapView hour={hour} />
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
  const three = state.villages.filter((v) => v.hours_left < 72).length;
  if (!three) return "Every village holds more than three days of water";
  return `On the water held now, ${three} of ${state.villages.length} villages last under three days${day ? `, ${day} under one` : ""}`;
}

function Tile({ name, value, note, tone = "", children }: { name: string; value: ReactNode; note: ReactNode; tone?: string; children?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col justify-between rounded-md border border-line bg-white px-3 py-1.5">
      <p className="text-[12px] font-semibold leading-4 text-ink-500">{name}</p>
      <div className="flex items-center justify-between gap-2">
        <p className={`whitespace-nowrap text-[25px] font-extrabold leading-7 ${tone}`}>{value}</p>
        {children}
      </div>
      <p className="text-[12px] leading-4 text-ink-500">{note}</p>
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
  return (
    <div className="g-kpi grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
      <Tile name="Below a day of reserve" value={`${approved[0]} now`} tone={approved[0] ? "text-madder-600" : "text-water-700"} note={`up to ${day} in 24 h as approved`}>
        <Spark values={approved} against={planned} colour="#a62b32" w={64} />
      </Tile>
      <Tile
        name="Runs dry first"
        value={`${Math.floor(first.hours_left)} h`}
        tone={first.hours_left < 24 ? "text-madder-600" : first.hours_left < 72 ? "text-stone-800" : "text-water-700"}
        note={`${first.name}, ${first.people.toLocaleString("en-IN")} people`}
      >
        <Cisterns level={first.level_l / first.capacity_l} />
      </Tile>
      <Tile
        name="Unmet water, next 72 h"
        value={kl(ops.unmet_72h_l.approved)}
        tone={ops.unmet_72h_l.approved > 1000 ? "text-madder-600" : "text-water-700"}
        note={`${kl(ops.unmet_72h_l.planned)} if every trip is approved`}
      />
      <Tile name="Trips approved" value={`${mine} of ${state.planned.length}`} note={`${kl(state.planned.reduce((n, t) => n + t.litres, 0))} over three days`}>
        <span aria-hidden="true" className="h-2 w-14 overflow-hidden rounded-sm bg-cloth-50 ring-1 ring-line">
          <span className="block h-full bg-indigo-600" style={{ width: `${(100 * mine) / Math.max(1, state.planned.length)}%` }} />
        </span>
      </Tile>
      <Tile name="Well water booked today" value={pct(share(booked))} note="of the safe daily limit">
        <span className="flex h-8 items-end gap-1" aria-hidden="true">
          {booked.map((w) => (
            <span key={w.well_id} className="flex h-full w-3.5 items-end rounded-sm bg-cloth-50 ring-1 ring-line">
              <span className="w-full rounded-sm" style={{ height: `${Math.min(100, (100 * w.used_l) / Math.max(1, w.limit_l))}%`, background: WELL_COLOUR[w.well_id] }} />
            </span>
          ))}
        </span>
      </Tile>
      <Tile name="Bills without proof yet" value={rupees(money.waiting + money.held)} note={`${status.waiting} waiting for a village, ${status.held} held`} />
    </div>
  );
}

function Cisterns({ level }: { level: number }) {
  return (
    <svg width={30} height={30} viewBox="0 0 30 30" aria-hidden="true" className="shrink-0">
      <rect x={4} y={3} width={22} height={24} rx={3} fill="#fff" stroke="#141e3c" strokeWidth={1.5} />
      <rect x={5.5} y={25.5 - 21 * level} width={19} height={21 * level} fill="#0f7c86" />
    </svg>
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
      name="Needs attention now, highest risk first"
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
      <Paged items={recs} row={70} label="Recommendations" empty="Nothing here needs you now.">
        {(r) => <Row r={r} state={state} />}
      </Paged>
    </Panel>
  );
}

function Row({ r, state }: { r: Recommendation; state: ConsoleState }) {
  const { openRec, pickVillage, busy } = useConsole();
  const answer = useAnswer();
  const v = r.village_id ? state.villages.find((x) => x.id === r.village_id) : null;
  const n = names(state);
  const first = state.planned.find((t) => t.id === r.trip_ids[0]);
  const line =
    r.kind === "dispatch" && v && first
      ? `${Math.floor(v.hours_left)} h of water left. ${first.tanker_id} from ${n.well(first.well_id)}.`
      : r.kind === "replan"
        ? `${r.trigger}. ${r.action}.`
        : r.kind === "ask"
          ? `${rupees(r.impact.rupees ?? 0)} and ${kl(r.litres)} wait for an answer.`
          : r.kind === "payment"
            ? r.trigger
            : r.action;
  return (
    <div className="flex h-full items-center gap-2">
      <button
        type="button"
        onClick={() => {
          if (r.village_id) pickVillage(r.village_id);
          openRec(r.id);
        }}
        className="group flex h-full min-w-0 flex-1 items-center gap-2.5 text-left"
      >
        <span
          aria-hidden="true"
          className={`h-11 w-1 shrink-0 rounded-sm ${r.score >= 35 ? "bg-madder-600" : r.score >= 15 ? "bg-stone-400" : "bg-water-600"}`}
        />
        <span className="min-w-0">
          <span className="flex items-center gap-1.5">
            <span className="text-[14px] font-bold leading-[18px] group-hover:underline">{r.title}</span>
            <Chip tone="blue" title={LEVEL[r.level]}>{r.level}</Chip>
          </span>
          <span className="line-clamp-2 text-[12.5px] leading-4 text-ink-500" title={line}>
            {line}
            {r.impact.before !== null && r.impact.after !== null && (
              <>
                {" "}
                Dry in 48 h: <b className="text-madder-600">{pct(r.impact.before)}</b> to <b className="text-water-700">{pct(r.impact.after)}</b>
              </>
            )}
          </span>
        </span>
      </button>
      {r.kind === "dispatch" || r.kind === "replan" ? (
        <button type="button" className="btn btn-quiet !min-h-8 !px-3" disabled={busy !== null} aria-label={`Approve: ${r.title}`} onClick={() => answer(r, "approve")}>
          Approve
        </button>
      ) : (
        <button type="button" className="btn btn-quiet !min-h-8 !px-3" aria-label={`Open: ${r.title}`} onClick={() => (r.bill_id ? answer(r, "approve") : openRec(r.id))}>
          {r.bill_id ? "Open bill" : KIND[r.kind]} <CaretRight aria-hidden="true" size={12} weight="bold" />
        </button>
      )}
    </div>
  );
}
