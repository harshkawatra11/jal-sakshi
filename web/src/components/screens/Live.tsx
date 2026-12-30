"use client";

import { CaretRight, Check, CheckCircle, ClockCountdown, DropHalfBottom, Lightning, Megaphone, RoadHorizon, UsersThree, Wrench, type Icon } from "@phosphor-icons/react";
import { useState, type ReactNode } from "react";
import { useConsole } from "@/components/shell/Session";
import { Chip, Key, Panel } from "@/components/ui/Panel";
import { Paged } from "@/components/ui/Paged";
import { Shift } from "@/components/ui/Shift";
import { api } from "@/lib/api";
import { kl, LEVEL, openEvents, plural, WELL_COLOUR, when } from "@/lib/ops";
import type { ConsoleState, EventKind, OpsEvent, Proposal } from "@/lib/types";
import { ChangeTable } from "./ChangeTable";
import { DistrictMapView } from "./DistrictMapView";
import { Loading } from "./Loading";
import { TankerChart } from "./TankerChart";

export function Live() {
  const { state } = useConsole();
  if (!state) return <Loading kind="s-live" areas={["", ""]} />;
  const p = state.ops.proposal;
  return p ? <Replanning state={state} p={p} /> : <Steady state={state} />;
}

function Steady({ state }: { state: ConsoleState }) {
  const { trips } = state.ops.outcomes;
  const out = Object.values(state.ops.status).filter((s) => ["filling", "on the way", "delivered"].includes(s)).length;
  const start = Math.floor(state.now_h / 24) * 24 + 5;
  return (
    <div className="screen s-live">
      <div className="stack">
        <Panel
          name="Tankers on the road. Positions follow the plan, not a tracker"
          kind="SIMULATED"
          flush
          title={out ? `${plural(out, "tanker")} out now, ${plural(trips.done, "trip")} finished` : `No tanker is out now, ${plural(trips.done, "trip")} finished`}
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
          note={
            <>
              {state.wells.map((w) => (
                <Key key={w.id} colour={WELL_COLOUR[w.id]} name={w.name} />
              ))}
              <Key colour="#596378" name="First plan" hollow dashed />
            </>
          }
        >
          <TankerChart state={state} from={start} hours={17} actual />
        </Panel>
      </div>
      <div className="stack">
        <Report state={state} />
        <Holds state={state} />
        <Feed state={state} />
      </div>
    </div>
  );
}

/** Something broke. The whole screen turns to the one decision it needs. */
function Replanning({ state, p }: { state: ConsoleState; p: Proposal }) {
  return (
    <div className="screen s-live is-replan">
      <ReplanBand state={state} p={p} />
      <div className="stack">
        <Panel
          name="Lines show who supplies whom, not the road"
          flush
          title={moves(p)}
          note={
            <>
              <Key colour="#a62b32" name="Cannot run" line dashed />
              <Key colour="#2c4a9e" name="New plan" line />
            </>
          }
        >
          <DistrictMapView onlyApproved plain proposal={p} />
        </Panel>
        <Panel
          name="Tanker timeline, next 72 hours"
          title={`${plural(p.changes.filter((c) => c.after).length, "new trip")} fitted around the ${p.kept} that stay`}
          note={
            <>
              <Key colour="#a62b32" name="Cannot run" hollow dashed />
              <Key colour="#2c4a9e" name="New plan" />
              <Key colour="#d3dcf2" name="Stays" />
            </>
          }
        >
          <TankerChart state={state} from={Math.floor(state.now_h)} hours={72} proposal={p} />
        </Panel>
      </div>
      <div className="stack" style={{ "--feed": `${feedHeight(state)}px` } as React.CSSProperties}>
        <Panel name="Each trip, before and after" title={`${plural(new Set(p.changes.map((c) => c.village_id)).size, "village")} affected`}>
          <ChangeTable changes={p.changes} state={state} />
        </Panel>
        <Feed state={state} />
      </div>
    </div>
  );
}

function moves(p: Proposal) {
  const well = p.changes.filter((c) => c.before && c.after && c.before.well_id !== c.after.well_id);
  if (!well.length) {
    const moved = p.changes.filter((c) => c.before && c.after).length;
    const added = p.changes.filter((c) => !c.before && c.after).length;
    return [moved && `${plural(moved, "trip")} moved in time or tanker`, added && `${added} added`].filter(Boolean).join(", ") || "Nothing replaces the lost trips";
  }
  const to = [...new Set(well.map((c) => c.after!.well))];
  return `${plural(well.length, "trip")} now fill at ${to.join(" and ")}`;
}

function Step({ i, name, children, tone = "", last = false }: { i: number; name: string; children: ReactNode; tone?: string; last?: boolean }) {
  return (
    <li style={{ "--i": i } as React.CSSProperties} className={`step relative flex min-w-0 flex-col justify-center gap-0.5 px-4 py-2.5 ${tone}`}>
      <p className="text-note text-ink-500">{name}</p>
      {children}
      {!last && (
        <span aria-hidden="true" className="absolute -right-3 top-1/2 z-10 hidden size-6 -translate-y-1/2 place-items-center rounded-full border border-line bg-white text-ink-500 min-[1200px]:grid">
          <CaretRight size={11} weight="bold" />
        </span>
      )}
    </li>
  );
}

/** Cause to effect in four steps, and the decision at the end of it. */
function ReplanBand({ state, p }: { state: ConsoleState; p: Proposal }) {
  const { act, busy, say } = useConsole();
  const event = state.ops.events.find((e) => p.events.includes(e.id));
  const kinds = (k: (c: Proposal["changes"][number]) => boolean) => p.changes.filter(k).length;
  const parts = (
    [
      [kinds((c) => Boolean(c.before && c.after)), "replaced"],
      [kinds((c) => Boolean(c.before && !c.after)), "dropped"],
      [kinds((c) => Boolean(!c.before && c.after)), "added"],
    ] as const
  ).filter(([n]) => n);
  const answer = async (action: "approve" | "reject") => {
    if (await act("replan", (s) => api.recommend(s, p.id, action)))
      say(action === "approve" ? `Plan ${p.version} is in force.` : "The current plan stays. The trips that cannot run are lost.");
  };
  return (
    <section key={p.id} aria-label="Replanning" className="replan panel is-auto overflow-hidden min-[1200px]:!flex-row">
      <ol className="grid min-w-0 flex-1 divide-line max-[1199px]:divide-y min-[1200px]:grid-cols-[1.12fr_0.86fr_1.2fr_1.5fr] min-[1200px]:divide-x">
        <Step i={0} name="What happened" tone="bg-madder-50">
          <p className="text-title font-semibold text-madder-600">{p.cause}</p>
          <p className="text-note">{event?.detail ?? "The current plan no longer fits."}</p>
        </Step>
        <Step i={1} name="What breaks">
          <p className="text-figure font-medium tracking-[-0.02em] text-madder-600">{p.broken.length}</p>
          <p className="text-note">{p.broken.length === 1 ? "trip" : "trips"} cannot run as planned</p>
        </Step>
        <Step i={2} name="What the new plan does">
          <h2 className="text-title font-semibold">
            {plural(p.changes.length, "trip")} change, {p.kept} stay as they are
          </h2>
          <p className="text-note">{parts.map(([n, word]) => `${n} ${word}`).join(", ")}. Nothing else moves</p>
        </Step>
        <Step i={3} name="What it saves (MODEL)" tone="bg-water-50" last>
          <dl className="flex flex-wrap gap-x-6">
            <div>
              <dd>
                <Shift size="figure" from={Math.round(p.before.unmet_72h_l / 100) / 10} to={kl(p.after.unmet_72h_l)} good={p.after.unmet_72h_l <= p.before.unmet_72h_l} />
              </dd>
              <dt className="text-note">Unmet water, 72 h</dt>
            </div>
            <div>
              <dd>
                <Shift size="figure" from={p.before.below_72h} to={p.after.below_72h} good={p.after.below_72h <= p.before.below_72h} />
              </dd>
              <dt className="text-note">Villages below reserve</dt>
            </div>
          </dl>
        </Step>
      </ol>
      <div style={{ "--i": 4 } as React.CSSProperties} className="step flex flex-col justify-center gap-2 border-line px-4 py-3 max-[1199px]:border-t min-[1200px]:w-[196px] min-[1200px]:border-l">
        <button type="button" className="btn btn-primary btn-full" disabled={busy !== null} onClick={() => answer("approve")}>
          <Check aria-hidden="true" weight="bold" /> Approve plan {p.version}
        </button>
        <button type="button" className="btn btn-quiet w-full" disabled={busy !== null} onClick={() => answer("reject")}>
          Keep old plan
        </button>
      </div>
    </section>
  );
}

const KINDS: [EventKind | "power", string, Icon][] = [
  ["well_drop", "Well gives less", DropHalfBottom],
  ["tanker_breakdown", "Tanker broken", Wrench],
  ["road_closed", "Road closed", RoadHorizon],
  ["demand_rise", "Using more", UsersThree],
  ["delay", "Trip late", ClockCountdown],
  ["power", "No power", Lightning],
];

function ReportForm({ state, onDone }: { state: ConsoleState; onDone?: () => void }) {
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
    onDone?.();
  };

  return (
    <>
      <div role="group" aria-label="What happened" className="grid grid-cols-3 gap-1.5">
        {KINDS.map(([key, name, Glyph]) => (
          <button
            key={key}
            type="button"
            aria-pressed={kind === key}
            onClick={() => {
              setKind(key);
              setPicked(null);
            }}
            className={`flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-md border text-note transition-colors duration-150 ${kind === key ? "border-indigo-600 bg-indigo-50 font-medium text-indigo-600" : "border-line hover:border-line-strong hover:bg-cloth-25"}`}
          >
            <Glyph aria-hidden="true" size={17} weight={kind === key ? "fill" : "regular"} className={kind === key ? "" : "text-ink-500"} />
            {name}
          </button>
        ))}
      </div>
      <form
        className="mt-2 flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <select aria-label="Where" value={target} onChange={(e) => setPicked(e.target.value)} className="field max-w-[42%] font-medium">
          {targets.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <span className="min-w-0 flex-1 text-note text-ink-500">{target ? effect : "Approve a trip first."}</span>
        <button type="submit" className="btn btn-primary" disabled={busy !== null || !target}>
          <Megaphone aria-hidden="true" weight="fill" /> Report
        </button>
      </form>
    </>
  );
}

function Report({ state }: { state: ConsoleState }) {
  return (
    <Panel className="is-auto" name="Report from the field. The console works out what must change" title="Has something gone wrong?">
      <ReportForm state={state} />
    </Panel>
  );
}

/** No proposal: who may change the plan, and how often each has. */
function Holds({ state }: { state: ConsoleState }) {
  const { decisions } = state.ops.outcomes;
  const count = { L1: decisions.approved, L2: decisions.automatic, L3: decisions.rejected };
  const said = { L1: "approved by you", L2: "moved alone", L3: "refused by you" };
  return (
    <Panel className="is-auto" name="Who may change it" title={`Plan ${state.ops.plan.version} holds. No trip has to change`}>
      <ul className="flex min-h-0 flex-1 flex-col">
        {state.ops.policy.map((x) => (
          <li key={x.level} title={LEVEL[x.level]} className="flex max-h-16 flex-1 items-center gap-3 border-t border-line">
            <span className="min-w-0 flex-1">
              <span className="block text-body font-medium">{x.name}</span>
              <span className="block text-note text-ink-500">{x.rule}</span>
            </span>
            <span className="w-[86px] text-right">
              <b className="block text-title font-semibold">{count[x.level]}</b>
              <span className="block text-micro text-ink-500">{said[x.level]}</span>
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

const TONE = { open: "bad", handled: "good", closed: "plain" } as const;

/** Room for one or two events, so the trips that change get the rest of the column. */
function feedHeight({ ops }: ConsoleState) {
  const items = ops.events.length + ops.outcomes.decisions.log.filter((d) => d.by === "console").length;
  return 84 + 44 * Math.min(2, Math.max(1, items)) + (items > 2 ? 32 : 0);
}

function Feed({ state }: { state: ConsoleState }) {
  const { act, busy, openRec } = useConsole();
  const [adding, setAdding] = useState(false);
  const { events, outcomes, proposal } = state.ops;
  type Item = { at: number; e?: OpsEvent; text: string; more: string };
  const items: Item[] = [
    ...events.map((e) => ({ at: e.at_h, e, text: e.title, more: e.outcome || e.detail })),
    ...outcomes.decisions.log
      .filter((d) => d.by === "console")
      .map((d) => ({ at: d.at_h, text: d.what, more: `Moved without asking. ${d.note}.` })),
  ].sort((a, b) => b.at - a.at);
  const open = openEvents(events).length;
  const active = (e: OpsEvent) => e.status !== "closed" && ["well_drop", "tanker_breakdown", "road_closed", "demand_rise", "power_cut"].includes(e.kind);
  return (
    <Panel
      name={adding && proposal ? "Report something else" : "Events, newest first"}
      title={items.length ? `${plural(items.length, "event")}, ${open} still open` : "A quiet day so far"}
      aside={
        proposal && (
          <button type="button" className="btn btn-quiet" aria-expanded={adding} onClick={() => setAdding(!adding)}>
            {adding ? "Back to events" : "Report more"}
          </button>
        )
      }
    >
      {adding && proposal ? (
        <ReportForm state={state} onDone={() => setAdding(false)} />
      ) : (
        <Paged items={items} row={44} label="Events" empty="Reports, delays and readings that do not fit show up here.">
          {({ e, at, text, more }) => (
            <div className="flex h-full items-center gap-2.5">
              {e ? (
                <Chip tone={TONE[e.status]} dot>
                  {e.status === "open" ? "Open" : e.status === "handled" ? "Handled" : "Over"}
                </Chip>
              ) : (
                <Chip tone="blue" dot>
                  Auto
                </Chip>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-body font-medium" title={text}>
                  {text}
                </p>
                <p className="truncate text-note text-ink-500" title={more}>
                  {when(state, at)}. {more}
                </p>
              </div>
              {e?.kind === "conflict" && e.status === "open" && (
                <button type="button" className="btn btn-quiet !min-h-7 !px-2 !text-note" onClick={() => openRec(`R-${e.id}`)}>
                  Look
                </button>
              )}
              {e && active(e) && (
                <button
                  type="button"
                  className="btn btn-quiet !min-h-7 !px-2 !text-note"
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
      )}
    </Panel>
  );
}
