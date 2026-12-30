"use client";

import { ArrowsClockwise, ArrowRight, Check, CheckCircle, WarningCircle } from "@phosphor-icons/react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useConsole } from "@/components/shell/Session";
import { useAnswer } from "@/components/shell/useAnswer";
import { Chip, Empty, Key, Panel, Segments } from "@/components/ui/Panel";
import { Paged } from "@/components/ui/Paged";
import { Shift } from "@/components/ui/Shift";
import { Tank } from "@/components/ui/Tank";
import { useTip } from "@/components/ui/Tip";
import { api } from "@/lib/api";
import { planApproved } from "@/lib/approve";
import { dayName, kl, names, pct, plural, WELL_COLOUR, when, whenIn } from "@/lib/ops";
import { clock, isoAt } from "@/lib/time";
import type { ConsoleState, PlannedTrip, Recommendation, State } from "@/lib/types";
import { useForecast } from "@/lib/useForecast";
import { Loading } from "./Loading";
import { Staircase, type Step } from "./Staircase";
import { TankChart } from "./TankChart";
import { TankerChart } from "./TankerChart";

export function Planner() {
  const { state } = useConsole();
  if (!state) return <Loading kind="s-planner" areas={["g-desk", "g-queue", "g-sheet", "g-time"]} />;
  return (
    <div className="screen s-planner">
      <Desk state={state} />
      <Queue state={state} />
      <Sheet state={state} />
      <Evidence state={state} />
    </div>
  );
}

const dispatches = (state: ConsoleState) => state.ops.recs.filter((r) => r.kind === "dispatch");
const likely = (r: Recommendation, end: "before" | "after") => (r.impact[end] ?? 0) >= 0.5;

/** The whole decision in one strip: what is at stake, how far each approval goes, and the button. */
function Desk({ state }: { state: ConsoleState }) {
  const { act, busy, say } = useConsole();
  const [picked, setPicked] = useState<number | null>(null);
  const { ops } = state;
  const recs = dispatches(state);
  const open = state.planned.filter((t) => !t.approved).length;
  const later = open - recs.reduce((n, r) => n + r.trip_ids.length, 0);
  const start = ops.unmet_72h_l.approved;
  const saves = (r: Recommendation) => Math.max(0, (r.impact.unmet_before_l ?? 0) - (r.impact.unmet_after_l ?? 0));
  const inRecs = recs.reduce((n, r) => n + saves(r), 0);
  const steps: Step[] = [
    ...recs.map((r) => ({ name: r.title, saves: saves(r) })),
    ...(open ? [{ name: later > 0 ? `The ${plural(later, "later trip")} of the plan` : "The whole plan", saves: Math.max(0, start - inRecs - ops.unmet_72h_l.planned) }] : []),
  ];
  const pick = Math.min(picked ?? steps.length, steps.length);
  const all = pick === steps.length;
  const after = all ? ops.unmet_72h_l.planned : Math.max(0, start - steps.slice(0, pick).reduce((n, s) => n + s.saves, 0));
  const dry = recs.filter((r) => likely(r, "before")).length;
  const dryAfter = recs.filter((r, i) => likely(r, i < pick ? "after" : "before")).length;
  const proposal = ops.proposal;

  const again = (
    <button
      type="button"
      className="btn btn-quiet"
      disabled={busy !== null}
      onClick={async () => {
        if (await act("plan", api.replanAll)) say("Every open trip was planned again. Approved trips were left alone.");
      }}
    >
      <ArrowsClockwise aria-hidden="true" size={15} /> Plan again
    </button>
  );
  const approve = async () => {
    if (all) {
      if (await act("approve-plan", (s) => api.approvePlan(s, ops.plan.version), planApproved)) say(`Plan ${ops.plan.version} approved.`);
    } else {
      const first = recs.slice(0, pick);
      const done = await act("approve-first", async (s) => {
        let reply: State | null = null;
        for (const r of first) reply = await api.recommend(s, r.id, "approve");
        return reply!;
      });
      if (done) say(`${plural(first.reduce((n, r) => n + r.trip_ids.length, 0), "trip")} to ${plural(first.length, "village")} approved.`);
    }
    setPicked(null);
  };

  if (!open) {
    const count = (...s: string[]) => Object.values(ops.status).filter((x) => s.includes(x)).length;
    const road = count("filling", "on the way", "delivered");
    const parts = [
      ["Done", ops.outcomes.trips.done, "#0f7c86"],
      ["On the road", road, "#2c4a9e"],
      ["Approved, still to go", state.planned.length - road, "#d3dcf2"],
    ] as const;
    const total = Math.max(1, parts.reduce((n, p) => n + p[1], 0));
    return (
      <section aria-label="Decision desk" className="g-desk panel is-auto !grid items-center gap-x-6 gap-y-3 px-4 py-3 min-[1200px]:grid-cols-[minmax(0,330px)_minmax(0,1fr)_auto]">
        <div>
          <h2 className="text-title font-semibold">
            All {state.planned.length} open trips are approved, {kl(start)} stay unmet
          </h2>
          <p className="mt-0.5 text-note text-ink-500">{proposal ? "Something changed since. A new plan waits for you." : "The console watches the plan and comes back when something breaks."}</p>
        </div>
        <div>
          <div aria-hidden="true" className="flex h-7 gap-0.5 overflow-hidden rounded-[6px]">
            {parts.map(([name, n, c]) => n > 0 && <span key={name} style={{ width: `${(100 * n) / total}%`, background: c }} />)}
          </div>
          <p className="mt-2 flex flex-wrap gap-x-5 text-note">
            {parts.map(([name, n, c]) => (
              <span key={name}>
                <i aria-hidden="true" className="mr-1.5 inline-block size-2 rounded-[2px]" style={{ background: c }} />
                {name} <b className="font-semibold">{n}</b>
              </span>
            ))}
          </p>
        </div>
        <div className="flex gap-2">
          {again}
          {proposal && (
            <Link href="/live" className="btn btn-primary">
              See plan {proposal.version} <ArrowRight aria-hidden="true" weight="bold" />
            </Link>
          )}
        </div>
      </section>
    );
  }
  return (
    <section aria-label="Decision desk" className="g-desk panel is-auto !grid gap-x-6 gap-y-3 px-4 py-2.5 min-[1200px]:grid-cols-[minmax(0,322px)_minmax(0,1fr)_auto]">
      <div className="flex min-w-0 flex-col justify-between gap-2">
        <h2 className="text-title font-semibold">
          {all
            ? `Approving all ${open} trips takes unmet water from ${kl(start)} to ${kl(after)}`
            : pick === 0
              ? `With nothing approved, ${kl(start)} go unmet in three days`
              : `The first ${plural(pick, "approval")} take unmet water from ${kl(start)} to ${kl(after)}`}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-primary" disabled={busy !== null || pick === 0} onClick={approve}>
            <Check aria-hidden="true" weight="bold" /> {all || pick === 0 ? "Approve all" : `Approve first ${pick}`}
          </button>
          {again}
        </div>
      </div>
      <div className="h-[92px] min-w-0">
        <Staircase start={start} steps={steps} pick={pick} onPick={setPicked} />
      </div>
      <dl className="flex gap-6 min-[1200px]:gap-7">
        {(
          [
            ["Unmet water, 72 h", Math.round(start / 1000), kl(after), after < start],
            ["Likely dry in 48 h", dry, dryAfter, dryAfter < dry || !dry],
          ] as const
        ).map(([name, a, b, good]) => (
          <div key={name} className="flex flex-col justify-center">
            <dt className="text-note text-ink-500">{name}</dt>
            <dd className="mt-1">
              <Shift size="figure" from={a} to={b} good={good} />
            </dd>
            <dd className="mt-1 text-note text-ink-500">{name.startsWith("Unmet") ? "if you approve this far" : "villages, of 22"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

interface Row {
  key: string;
  village: string;
  title: string;
  line: ReactNode;
  trip?: string;
}
type Stage = "To approve" | "Approved" | "On the road" | "Done";

function byVillage(state: ConsoleState, trips: PlannedTrip[]): Row[] {
  const n = names(state);
  const groups = new Map<string, PlannedTrip[]>();
  for (const t of trips) groups.set(t.village_id, [...(groups.get(t.village_id) ?? []), t]);
  return [...groups].map(([v, list]) => ({
    key: v,
    village: v,
    title: n.village(v),
    line: `${plural(list.length, "load")}, first ${whenIn(state, list[0].depart_h)}`,
    trip: list[0].id,
  }));
}

function Queue({ state }: { state: ConsoleState }) {
  const { village, pickVillage, pickTrip, trip } = useConsole();
  const { ops } = state;
  const n = names(state);
  const sorted = [...state.planned].sort((a, b) => a.depart_h - b.depart_h);
  const of = (...s: string[]) => sorted.filter((t) => s.includes(ops.status[t.id]));
  const proposed = sorted.filter((t) => !t.approved).length;
  const road = of("filling", "on the way", "delivered");
  const stages: Record<Stage, [number, Row[], string]> = {
    "To approve": [
      proposed,
      dispatches(state).map((r) => ({
        key: r.id,
        village: r.village_id!,
        title: n.village(r.village_id!),
        line: (
          <>
            {plural(r.trip_ids.length, "load")}, dry <Shift from={pct(r.impact.before ?? 0)} to={pct(r.impact.after ?? 0)} />
          </>
        ),
        trip: r.trip_ids[0],
      })),
      proposed ? "The rest of the plan leaves later. Approve all to take it too." : "Nothing waits. Every trip is approved.",
    ],
    Approved: [of("approved").length, byVillage(state, of("approved")), "Approve a village and its loads move here."],
    "On the road": [
      road.length,
      road.map((t) => ({
        key: t.id,
        village: t.village_id,
        title: `${t.tanker_id} to ${n.village(t.village_id)}`,
        line: `${ops.status[t.id][0].toUpperCase()}${ops.status[t.id].slice(1)}, due ${clock(isoAt(state.day0, t.arrive_h))}`,
        trip: t.id,
      })),
      "No tanker is out right now. Move the clock.",
    ],
    Done: [
      ops.outcomes.trips.done,
      [...ops.outcomes.trips.rows].reverse().map((d) => ({
        key: d.id,
        village: d.village_id,
        title: `${d.tanker_id} to ${n.village(d.village_id)}`,
        line: `Back ${whenIn(state, d.back_h)}${d.late_min > 15 ? `, ${d.late_min} min late` : ""}`,
      })),
      "Nothing finished yet.",
    ],
  };
  const [chosen, setChosen] = useState<Stage | null>(null);
  const names4 = Object.keys(stages) as Stage[];
  const stage = chosen ?? names4.find((s) => stages[s][1].length > 0) ?? "To approve";
  const [, rows, empty] = stages[stage];
  const picked = village ?? dispatches(state)[0]?.village_id;
  return (
    <section aria-label="Queue" className="g-queue panel">
      <div role="group" aria-label="Stage" className="grid grid-cols-4 gap-0.5 border-b border-line p-1.5">
        {names4.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={s === stage}
            onClick={() => setChosen(s)}
            className={`rounded-md py-1.5 text-center transition-colors duration-150 ${s === stage ? "bg-indigo-50 text-indigo-600" : "hover:bg-cloth-50"}`}
          >
            <span className="block text-title font-semibold leading-5">{stages[s][0]}</span>
            <span className={`block whitespace-nowrap text-micro ${s === stage ? "" : "text-ink-500"}`}>{s}</span>
          </button>
        ))}
      </div>
      <div className="flex min-h-0 flex-1 flex-col px-1.5 pb-1.5">
        <Paged key={stage} items={rows} row={46} label={stage} empty={empty}>
          {(c) => {
            const v = state.villages.find((x) => x.id === c.village)!;
            const on = stage === "To approve" ? picked === c.village : trip ? trip === c.trip : village === c.village;
            return (
              <button
                type="button"
                aria-pressed={on}
                onClick={() => {
                  pickVillage(c.village);
                  pickTrip(c.trip && stage !== "To approve" ? c.trip : null);
                }}
                className={`flex h-full w-full items-center gap-2.5 rounded-md px-2 text-left transition-colors duration-150 ${on ? "bg-indigo-50" : "hover:bg-cloth-50"}`}
              >
                <Tank level={v.level_l / v.capacity_l} hours={v.hours_left} w={20} h={26} />
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-body font-medium ${on ? "text-indigo-600" : ""}`} title={c.title}>
                    {c.title}
                  </span>
                  <span className="block truncate text-note text-ink-500">{c.line}</span>
                </span>
                {stage === "To approve" && <span className="text-note text-ink-500">{Math.floor(v.hours_left)} h</span>}
              </button>
            );
          }}
        </Paged>
      </div>
    </section>
  );
}

/** One village's decision in full: the tank with and without the loads, what was checked, and what else could be done. */
function Sheet({ state }: { state: ConsoleState }) {
  const { sid, village, openRec, busy } = useConsole();
  const answer = useAnswer();
  const recs = dispatches(state);
  const id = village ?? recs[0]?.village_id ?? [...state.villages].sort((a, b) => a.hours_left - b.hours_left)[0].id;
  const rec = recs.find((r) => r.village_id === id) ?? null;
  const v = state.villages.find((x) => x.id === id)!;
  const { data, error } = useForecast(sid, id, state.version);
  const ops = state.ops.villages[id];
  const trips = state.planned.filter((t) => t.village_id === id).sort((a, b) => a.depart_h - b.depart_h);
  const n = names(state);
  const title = rec
    ? rec.title
    : trips.some((t) => !t.approved)
      ? `${v.name} has later loads still to approve`
      : trips.length
        ? `${v.name} is covered, ${plural(trips.length, "load")} approved`
        : `${v.name} needs no load in the next three days`;
  return (
    <Panel
      className="g-sheet is-auto"
      name={rec ? rec.trigger : `${Math.floor(v.hours_left)} hours of water left, ${v.people.toLocaleString("en-IN")} people`}
      kind="MODEL"
      title={title}
      aside={
        rec && (
          <>
            <button type="button" className="btn !px-2 text-indigo-600 hover:bg-indigo-50" onClick={() => openRec(rec.id)}>
              Add a note
            </button>
            <button type="button" className="btn btn-quiet" disabled={busy !== null} onClick={() => answer(rec, "reject")}>
              Not now
            </button>
            <button type="button" className="btn btn-primary" disabled={busy !== null} aria-label={`Approve: ${rec.title}`} onClick={() => answer(rec, "approve")}>
              <Check aria-hidden="true" weight="bold" /> Approve {plural(rec.trip_ids.length, "load")}
            </button>
          </>
        )
      }
    >
      <div className="grid min-h-0 flex-1 gap-x-5 gap-y-2 min-[1200px]:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,0.82fr)]">
        <div className="flex min-h-0 min-w-0 flex-col max-[1199px]:h-60">
          <h3 className="text-note text-ink-500">Tank, kL. Dashed: a day of reserve</h3>
          {data ? <TankChart state={state} data={data} /> : error ? <Empty>{error}</Empty> : <span className="bone mt-2 min-h-0 flex-1 opacity-60" />}
        </div>
        <div className="flex min-h-0 min-w-0 flex-col">
          <h3 className="text-note text-ink-500">{rec ? "What was checked" : "Loads in the plan"}</h3>
          {rec ? (
            <ul className="mt-1">
              {rec.constraints.map((c, i) => (
                <li key={i} className="flex gap-2 border-t border-line py-1.5 text-note">
                  {c.ok ? <CheckCircle aria-label="Holds" weight="fill" size={15} className="mt-px shrink-0 text-water-600" /> : <WarningCircle aria-label="Does not hold" weight="fill" size={15} className="mt-px shrink-0 text-madder-600" />}
                  <span>
                    <b className="font-medium">{c.name}.</b> <span className="text-ink-500">{c.detail[0].toUpperCase() + c.detail.slice(1)}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          {rec && <h3 className="mt-2 hidden text-note text-ink-500 min-[1200px]:[@media(min-height:850px)]:block">Loads in this decision, {kl(rec.litres)}</h3>}
          <div className={`min-h-0 flex-1 flex-col ${rec ? "mt-1 hidden border-t border-line min-[1200px]:[@media(min-height:850px)]:flex" : "flex max-[1199px]:h-44"}`}>
            <Paged items={rec ? trips.filter((t) => rec.trip_ids.includes(t.id)) : trips} row={26} label="Loads" empty="No load is planned.">
              {(t) => (
                <div className="flex h-full items-center justify-between gap-2 text-note">
                  <span>
                    <b className="font-medium">{t.tanker_id}</b> from {n.well(t.well_id)}
                  </span>
                  <span className="text-ink-500">{when(state, t.depart_h)}</span>
                </div>
              )}
            </Paged>
          </div>
        </div>
        <div className="flex min-h-0 min-w-0 flex-col">
          <h3 className="text-note text-ink-500">{rec ? "Other ways, and what they cost" : "This village"}</h3>
          <ul className="mt-1 text-note [&>li]:border-t [&>li]:border-line [&>li]:py-1.5">
            {rec ? (
              <>
                {rec.alternatives.map((a) => (
                  <li key={a.option}>
                    <b className="block font-medium">{a.option}</b> <span className="text-ink-500">{a.effect[0].toUpperCase() + a.effect.slice(1)}</span>
                  </li>
                ))}
                <li className="hidden min-[1200px]:[@media(min-height:850px)]:block">
                  <b className="block font-medium">How sure</b>
                  <span className="text-ink-500">{rec.uncertainty}</span>
                </li>
                <li className="hidden min-[1200px]:[@media(min-height:850px)]:block">
                  <b className="block font-medium">{rec.owner}</b>
                  <span className="text-ink-500">{rec.by_h !== null && `First start ${whenIn(state, rec.by_h)}`}</span>
                </li>
              </>
            ) : (
              (
                [
                  ["Chance of a dry tank in 48 h", pct(ops.p_dry_48h)],
                  ["Unmet water in 72 h", kl(ops.unmet_72h_l)],
                  ["Uses in a day", kl(ops.use_l_day)],
                  ["Risk", `${Math.round(ops.risk)} of 100`],
                ] as const
              ).map(([name, value]) => (
                <li key={name}>
                  <span className="block text-ink-500">{name}</span>
                  <b className="text-body font-medium">{value}</b>
                </li>
              ))
            )}
          </ul>
        </div>
      </div>
    </Panel>
  );
}

const VIEWS = [
  ["tankers", "Tankers"],
  ["wells", "Wells"],
  ["villages", "Villages"],
  ["short", "Unmet"],
  ["versions", "Versions"],
] as const;
type View = (typeof VIEWS)[number][0];

function Evidence({ state }: { state: ConsoleState }) {
  const [view, setView] = useState<View>("tankers");
  const { plan } = state.ops;
  const n = names(state);
  const tight = [...plan.wells].sort((a, b) => b.used_l / b.limit_l - a.used_l / a.limit_l)[0];
  const down = Object.values(state.ops.down).filter((x) => x.length).length;
  const all = state.planned.reduce((a, t) => a + t.litres, 0);
  const by = (id: string) => state.planned.reduce((a, t) => a + (t.well_id === id ? t.litres : 0), 0);
  const lead = [...state.wells].sort((a, b) => by(b.id) - by(a.id))[0];
  const text: Record<View, [string, string]> = {
    tankers: [`${state.tankers.length - down} of ${state.tankers.length} tankers in service, ${pct(state.ops.plan.tanker_minutes / Math.max(1, state.ops.plan.tanker_minutes_open))} of open hours booked`, "Tanker timeline, next 72 hours"],
    wells: [
      tight.used_l > tight.limit_l
        ? `${n.well(tight.well_id)} can no longer give what is booked. The new plan fixes it`
        : `No well passes its limit. ${n.well(tight.well_id)} is tightest, at ${pct(tight.used_l / Math.max(1, tight.limit_l))} ${dayName(state, tight.day)}`,
      "Litres booked against each well's safe daily limit",
    ],
    villages: [all ? `${lead.name} carries ${pct(by(lead.id) / all)} of ${kl(all)} in three days` : "No open trips", "Water planned for each village, by well"],
    short: [
      plan.short.length ? `${plural(plan.short.length, "village")} short of a full reserve, each with its reason` : "The plan keeps every village above its reserve",
      "Unmet demand in this plan",
    ],
    versions: [`${plural(plan.history.length, "version")} of the plan so far`, "Every plan, who made it and why"],
  };
  return (
    <Panel
      className="g-time"
      name={text[view][1]}
      title={text[view][0]}
      note={
        (view === "tankers" || view === "villages") && (
          <>
            {state.wells.map((w) => (
              <Key key={w.id} colour={WELL_COLOUR[w.id]} name={w.name} />
            ))}
            {view === "tankers" && <Key colour="#596378" name="Not approved" hollow dashed />}
          </>
        )
      }
      aside={<Segments label="Show" value={view} options={VIEWS} onChange={setView} />}
    >
      {view === "tankers" ? (
        <TankerChart state={state} from={Math.floor(state.now_h)} hours={72} />
      ) : view === "wells" ? (
        <Wells state={state} />
      ) : view === "villages" ? (
        <ByVillage state={state} />
      ) : view === "short" ? (
        <Paged items={plan.short} row={32} label="Unmet demand" empty="Nothing is left unmet in this plan.">
          {(s) => (
            <p className="flex h-full items-center gap-3 text-body">
              <b className="w-44 font-medium">{s.village}</b>
              <span className="w-52">
                {s.litres.toLocaleString("en-IN")} L short {dayName(state, s.by_day)}
              </span>
              <span className="min-w-0 truncate text-ink-500">Because {s.reason}.</span>
            </p>
          )}
        </Paged>
      ) : (
        <Paged items={[...plan.history].reverse()} row={32} label="Plan versions" empty="No plan yet.">
          {(p) => (
            <p className="flex h-full items-center gap-3 text-body">
              <Chip tone={p.version === plan.version ? "blue" : "plain"}>Plan {p.version}</Chip>
              <span className="min-w-0 truncate font-medium">{p.why}</span>
              <span className="ml-auto whitespace-nowrap text-ink-500">
                {when(state, p.at_h)}, {plural(p.trips, "trip")}, {p.changed ? `${p.changed} changed` : "opening plan"}
              </span>
            </p>
          )}
        </Paged>
      )}
    </Panel>
  );
}

function Wells({ state }: { state: ConsoleState }) {
  const { plan } = state.ops;
  const days = [...new Set(plan.wells.map((w) => w.day))];
  return (
    <div className="grid min-h-0 flex-1 content-evenly gap-x-6 text-note" style={{ gridTemplateColumns: `90px repeat(${days.length}, minmax(0, 1fr))` }}>
      <span />
      {days.map((d) => (
        <span key={d} className="text-ink-500">
          {dayName(state, d).replace(/^./, (c) => c.toUpperCase())}, kL
        </span>
      ))}
      {state.wells.map((w) => (
        <div key={w.id} className="contents">
          <span className="self-center text-body font-medium">
            {w.name}
            {!w.power && <span className="block text-note text-madder-600">No power</span>}
          </span>
          {days.map((d) => {
            const x = plan.wells.find((r) => r.well_id === w.id && r.day === d)!;
            return (
              <span key={d} className="grid grid-cols-[1fr_5rem] items-center gap-3">
                <span aria-hidden="true" className="h-3 overflow-hidden rounded-[4px] bg-cloth-50 shadow-[inset_0_0_0_1px_var(--color-line)]">
                  <span className="block h-full rounded-[3px]" style={{ width: `${Math.min(100, (100 * x.used_l) / Math.max(1, x.limit_l))}%`, background: x.used_l > x.limit_l ? "#a62b32" : WELL_COLOUR[w.id] }} />
                </span>
                <span>
                  <b className="text-body font-medium">{Math.round(x.used_l / 1000)}</b> <span className="text-ink-500">of {Math.round(x.limit_l / 1000)}</span>
                </span>
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function ByVillage({ state }: { state: ConsoleState }) {
  const { village, pickVillage } = useConsole();
  const { over, tip } = useTip();
  const cell = new Map<string, number>();
  for (const t of state.planned) {
    const k = `${t.village_id}|${t.well_id}`;
    cell.set(k, (cell.get(k) ?? 0) + t.litres);
  }
  const total = (id: string) => state.wells.reduce((n, w) => n + (cell.get(`${id}|${w.id}`) ?? 0), 0);
  const rows = [...state.villages].sort((a, b) => total(b.id) - total(a.id));
  const top = Math.max(1, total(rows[0].id));
  return (
    <ul aria-label="Water by village" className="grid min-h-0 flex-1 grid-cols-1 content-evenly gap-x-7 text-note sm:grid-cols-2 min-[1200px]:grid-flow-col min-[1200px]:grid-cols-4 min-[1200px]:grid-rows-6">
      {rows.map((v) => (
        <li key={v.id} className="min-w-0">
          <button
            type="button"
            onClick={() => pickVillage(v.id)}
            className={`grid w-full grid-cols-[7.6rem_1fr_2rem] items-center gap-2 rounded-[4px] px-1 text-left leading-[18px] hover:bg-cloth-50 ${village === v.id ? "bg-indigo-50" : ""}`}
            {...over(
              state.wells
                .filter((w) => cell.get(`${v.id}|${w.id}`))
                .map((w) => `${kl(cell.get(`${v.id}|${w.id}`)!)} from ${w.name}`)
                .join(", ") || "No load planned",
            )}
          >
            <span className="whitespace-nowrap">{v.name}</span>
            <span aria-hidden="true" className="flex h-2 gap-px">
              {state.wells.map((w) => {
                const l = cell.get(`${v.id}|${w.id}`) ?? 0;
                return l ? <span key={w.id} className="rounded-[2px]" style={{ width: `${(100 * l) / top}%`, background: WELL_COLOUR[w.id] }} /> : null;
              })}
            </span>
            <b className="text-right font-medium">{total(v.id) / 1000}</b>
          </button>
        </li>
      ))}
      {tip}
    </ul>
  );
}
