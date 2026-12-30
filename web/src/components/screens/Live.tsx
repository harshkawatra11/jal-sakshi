"use client";

import { ArrowRight, CheckCircle, Megaphone } from "@phosphor-icons/react";
import { useState } from "react";
import { useConsole } from "@/components/shell/Session";
import { Chip, Panel } from "@/components/ui/Panel";
import { Paged } from "@/components/ui/Paged";
import { api } from "@/lib/api";
import { kl, openEvents, plural, when } from "@/lib/ops";
import type { ConsoleState, EventKind, OpsEvent } from "@/lib/types";
import { ChangeTable } from "./ChangeTable";
import { DistrictMapView } from "./DistrictMapView";
import { Loading } from "./Loading";
import { TankerChart } from "./TankerChart";

export function Live() {
  const { state } = useConsole();
  if (!state) return <Loading kind="s-live" blocks={2} />;
  const { trips } = state.ops.outcomes;
  const out = Object.values(state.ops.status).filter((s) => ["filling", "on the way", "delivered"].includes(s)).length;
  const start = Math.floor(state.now_h / 24) * 24 + 5;
  return (
    <div className="screen s-live">
      <div className="stack">
        <Panel
          name="Tankers on the road"
          flush
          title={out ? `${plural(out, "tanker")} out now, ${plural(trips.done, "trip")} finished` : `No tanker is out now, ${plural(trips.done, "trip")} finished`}
          aside={<Chip tone="warn">Positions follow the plan, not a tracker</Chip>}
        >
          <DistrictMapView onlyApproved plain />
        </Panel>
        <Panel
          name="Planned against actual, today"
          title={
            trips.done
              ? `${trips.on_time} of ${trips.done} trips left within 15 minutes of plan, ${trips.mean_late_min} minutes late on average`
              : "Approve trips and move the clock to see how the day really went"
          }
          aside={
            <span className="flex gap-2.5 text-[12px] text-ink-500">
              <span className="flex items-center gap-1">
                <i className="h-2.5 w-4 border border-dashed border-ink-500" /> first plan
              </span>
              <span className="flex items-center gap-1">
                <i className="h-2 w-4 rounded-sm bg-indigo-600" /> actual
              </span>
            </span>
          }
        >
          <TankerChart state={state} from={start} hours={17} actual />
        </Panel>
      </div>
      <div className="stack">
        <Report state={state} />
        <Replan state={state} />
        <Feed state={state} />
      </div>
    </div>
  );
}

const KINDS: [EventKind | "power", string][] = [
  ["well_drop", "Well gives less"],
  ["tanker_breakdown", "Tanker broken"],
  ["road_closed", "Road closed"],
  ["demand_rise", "Using more"],
  ["delay", "Trip late"],
  ["power", "No power"],
];

function Report({ state }: { state: ConsoleState }) {
  const { act, busy, say, village } = useConsole();
  const [kind, setKind] = useState<(typeof KINDS)[number][0]>("well_drop");
  const [picked, setPicked] = useState<string | null>(null);

  const running = state.planned.filter((t) => t.approved && t.arrive_h > state.now_h);
  const targets: [string, string][] =
    kind === "well_drop" || kind === "power"
      ? state.wells.filter((w) => kind !== "power" || w.power).map((w) => [w.id, w.name])
      : kind === "tanker_breakdown"
        ? state.tankers.filter((t) => !state.ops.down[t.id]?.length).map((t) => [t.id, `${t.id}, ${t.reg}`])
        : kind === "delay"
          ? running.slice(0, 40).map((t) => [t.id, `${t.id}, ${t.tanker_id}, ${when(state, t.depart_h)}`])
          : state.villages.map((v) => [v.id, v.name]);
  const best = village && targets.some(([id]) => id === village) ? village : (targets[0]?.[0] ?? "");
  const target = picked && targets.some(([id]) => id === picked) ? picked : best;
  const effect = {
    well_drop: "falls to 40% of its safe limit",
    tanker_breakdown: "is off the road for 24 hours",
    road_closed: "loses its road from the nearest well",
    demand_rise: "uses 30% more water",
    delay: "is running 75 minutes late",
    power: "cannot fill any tanker",
  }[kind as string];

  const send = async () => {
    const value = { well_drop: 0.4, demand_rise: 0.3, delay: 75 }[kind as string] ?? 0;
    const after = (await act("report", (s) =>
      kind === "power" ? api.wellPower(s, target, false) : api.report(s, { kind, target, value, hours: 24 }),
    )) as ConsoleState | null;
    if (!after) return;
    const p = after.ops.proposal;
    say(p ? `${plural(p.broken.length, "trip")} cannot run as planned. A new plan is ready for you.` : "The current plan still works, so nothing moves.");
  };

  return (
    <Panel name="Report from the field" title="Tell the console what happened and it works out what must change">
      <div role="group" aria-label="What happened" className="grid grid-cols-3 gap-1">
        {KINDS.map(([key, name]) => (
          <button
            key={key}
            type="button"
            aria-pressed={kind === key}
            onClick={() => {
              setKind(key);
              setPicked(null);
            }}
            className={`rounded border px-1 text-[13px] font-semibold leading-7 ${kind === key ? "border-indigo-600 bg-indigo-50 text-indigo-600" : "border-line hover:border-indigo-600"}`}
          >
            {name}
          </button>
        ))}
      </div>
      <form
        className="mt-1.5 flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <select
          aria-label="Where"
          value={target}
          onChange={(e) => setPicked(e.target.value)}
          className="min-h-8 min-w-0 max-w-[45%] rounded-md border border-line bg-white px-2 text-[13px] font-semibold"
        >
          {targets.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <span className="min-w-0 flex-1 text-[13px] leading-4 text-ink-500">{target ? effect : "Approve a trip first."}</span>
        <button type="submit" className="btn btn-primary !min-h-8 !px-3" disabled={busy !== null || !target}>
          <Megaphone aria-hidden="true" weight="fill" /> Report
        </button>
      </form>
    </Panel>
  );
}

function Replan({ state }: { state: ConsoleState }) {
  const { act, busy, say } = useConsole();
  const p = state.ops.proposal;
  if (!p) {
    const { decisions } = state.ops.outcomes;
    return (
      <Panel name="Replanning" title={`Plan ${state.ops.plan.version} holds. No trip has to change`}>
        <div className="flex flex-1 flex-col justify-center gap-2 text-[13px]">
          {state.ops.policy.map((x) => (
            <p key={x.level} className="flex items-start gap-2 leading-[17px]">
              <Chip tone="blue">{x.level}</Chip>
              <span>
                <b className="font-semibold">{x.name}.</b> {x.rule}.{" "}
                <span className="text-ink-500">
                  {x.covers}
                  {x.level === "L2" && `. ${decisions.automatic} so far`}.
                </span>
              </span>
            </p>
          ))}
        </div>
      </Panel>
    );
  }
  const answer = async (action: "approve" | "reject") => {
    if (await act("replan", (s) => api.recommend(s, p.id, action)))
      say(action === "approve" ? `Plan ${p.version} is in force.` : "The current plan stays. The trips that cannot run are lost.");
  };
  return (
    <Panel
      name={`Replanning, ${p.cause}`}
      title={`${plural(p.changes.length, "trip")} change, ${p.kept} stay as they are`}
      aside={
        <>
          <button type="button" className="btn btn-quiet !min-h-8 !px-2.5" disabled={busy !== null} onClick={() => answer("reject")}>
            Keep old plan
          </button>
          <button type="button" className="btn btn-primary !min-h-8 !px-3" disabled={busy !== null} onClick={() => answer("approve")}>
            Approve plan {p.version}
          </button>
        </>
      }
    >
      <dl className="mb-1 grid grid-cols-2 gap-2">
        {(
          [
            ["Unmet water, 72 h", kl(p.before.unmet_72h_l), kl(p.after.unmet_72h_l)],
            ["Villages below reserve", p.before.below_72h, p.after.below_72h],
          ] as const
        ).map(([name, a, b]) => (
          <div key={name} className="rounded bg-cloth-50 px-2 py-1">
            <dt className="text-[12px] leading-4 text-ink-500">{name}</dt>
            <dd className="flex items-center gap-1.5 text-[17px] font-extrabold leading-5">
              <span className="text-madder-600">{a}</span>
              <ArrowRight aria-label="becomes" size={13} weight="bold" className="text-ink-500" />
              <span className="text-water-700">{b}</span>
            </dd>
          </div>
        ))}
      </dl>
      <ChangeTable changes={p.changes} state={state} />
    </Panel>
  );
}

const TONE = { open: "bad", handled: "good", closed: "plain" } as const;

function Feed({ state }: { state: ConsoleState }) {
  const { act, busy, openRec } = useConsole();
  const { events, outcomes } = state.ops;
  type Item = { at: number; e?: OpsEvent; text: string; more: string };
  const items: Item[] = [
    ...events.map((e) => ({ at: e.at_h, e, text: e.title, more: e.outcome || e.detail })),
    ...outcomes.decisions.log
      .filter((d) => d.by === "console")
      .map((d) => ({ at: d.at_h, text: d.what, more: `Moved without asking (${d.level}). ${d.note}.` })),
  ].sort((a, b) => b.at - a.at);
  const open = openEvents(events).length;
  const active = (e: OpsEvent) => e.status !== "closed" && ["well_drop", "tanker_breakdown", "road_closed", "demand_rise", "power_cut"].includes(e.kind);
  return (
    <Panel name="Events" title={items.length ? `${plural(items.length, "event")}, ${open} still open` : "A quiet day so far"}>
      <Paged items={items} row={46} label="Events" empty="Reports, delays and readings that do not fit show up here.">
        {({ e, at, text, more }) => (
          <div className="flex h-full items-center gap-2 text-[13px] leading-[17px]">
            {e ? <Chip tone={TONE[e.status]}>{e.status === "open" ? "Open" : e.status === "handled" ? "Handled" : "Over"}</Chip> : <Chip tone="blue">Auto</Chip>}
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold" title={text}>
                {text}
              </p>
              <p className="truncate text-[12px] text-ink-500" title={more}>
                {when(state, at)}. {more}
              </p>
            </div>
            {e?.kind === "conflict" && e.status === "open" && (
              <button type="button" className="btn btn-quiet !min-h-7 !px-2 !text-[12.5px]" onClick={() => openRec(`R-${e.id}`)}>
                Look
              </button>
            )}
            {e && active(e) && (
              <button
                type="button"
                className="btn btn-quiet !min-h-7 !px-2 !text-[12.5px]"
                disabled={busy !== null}
                aria-label={`Over: ${e.title}`}
                onClick={() => act("resolve", (s) => (e.kind === "power_cut" ? api.wellPower(s, e.target, true) : api.resolve(s, e.id)))}
              >
                <CheckCircle aria-hidden="true" /> Over
              </button>
            )}
          </div>
        )}
      </Paged>
    </Panel>
  );
}
