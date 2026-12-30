"use client";

import {
  ArrowCounterClockwise,
  BookOpenText,
  Broadcast,
  ChartLineUp,
  FilmStrip,
  Flask,
  Kanban,
  MapTrifold,
  SealCheck,
  WifiSlash,
  type Icon,
} from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef, type ReactNode } from "react";
import { AskButton } from "@/components/control/AskPanel";
import { ArrakisSwitch } from "@/components/SiteHeader";
import { Mark } from "@/components/ui/Tank";
import { api } from "@/lib/api";
import { openEvents, plural } from "@/lib/ops";
import { stamp } from "@/lib/time";
import { BillHost } from "./BillHost";
import { Horizon } from "./Horizon";
import { RecDrawer } from "./RecDrawer";
import { CloseOnMove, ReadAhead, SessionProvider, useConsole } from "./Session";

const GROUPS: { name: string; links: [string, string, Icon][] }[] = [
  {
    name: "Sense and predict",
    links: [
      ["/control", "District overview", MapTrifold],
      ["/intelligence", "Resource intelligence", ChartLineUp],
    ],
  },
  {
    name: "Allocate and approve",
    links: [
      ["/planner", "Operations planner", Kanban],
      ["/lab", "Scenario lab", Flask],
    ],
  },
  {
    name: "Adapt and learn",
    links: [
      ["/live", "Live operations", Broadcast],
      ["/outcomes", "Outcomes and audit", SealCheck],
    ],
  },
];

const ALL = GROUPS.flatMap((g) => g.links);

export function Shell({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <div className="shell">
        <Suspense fallback={<SidebarList path={null} />}>
          <Sidebar />
        </Suspense>
        <div className="flex min-h-0 min-w-0 flex-col">
          <TopBar />
          <main className="flex min-h-0 flex-1 flex-col">{children}</main>
        </div>
        <Notes />
        <RecDrawer />
        <BillHost />
        <ReadAhead />
        <Suspense fallback={null}>
          <CloseOnMove />
        </Suspense>
      </div>
    </SessionProvider>
  );
}

function Sidebar() {
  return <SidebarList path={usePathname()} />;
}

function SidebarList({ path }: { path: string | null }) {
  const { state } = useConsole();
  const nav = useRef<HTMLElement>(null);
  // On a phone the links run off to the side, so the open one is brought into view.
  useEffect(() => {
    const on = nav.current?.querySelector<HTMLElement>("[aria-current]");
    if (nav.current && on) nav.current.scrollLeft = on.offsetLeft - 12;
  }, [path]);
  const badge: Record<string, number> = state
    ? {
        "/planner": state.ops.recs.filter((r) => r.kind === "dispatch").length,
        "/live": openEvents(state.ops.events).length + (state.ops.proposal ? 1 : 0),
        "/outcomes": state.ops.recs.filter((r) => r.kind === "payment").length,
      }
    : {};
  return (
    <div className="side flex min-w-0 flex-col">
      <Link href="/" className="flex h-14 shrink-0 items-center gap-2.5 px-4">
        <Mark />
        <span className="leading-tight">
          <span className="block text-[15px] font-semibold tracking-[0.02em]">JAL SAKSHI</span>
          <span lang="hi" className="block text-note text-ink-500">
            जल साक्षी
          </span>
        </span>
      </Link>
      <nav ref={nav} aria-label="Console" className="side-nav">
        {GROUPS.map((g) => (
          <div key={g.name} className="side-group">
            <p className="px-2.5 pb-1 pt-3 text-note text-ink-500">{g.name}</p>
            <ul className="side-list">
              {g.links.map(([href, name, Icon]) => (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={path === href ? "page" : undefined}
                    className={`flex min-h-8 items-center gap-2.5 rounded-md px-2.5 text-body transition-colors duration-150 pointer-coarse:min-h-11 ${path === href ? "bg-indigo-50 font-medium text-indigo-600" : "text-indigo-900 hover:bg-cloth-50"}`}
                  >
                    <Icon aria-hidden="true" size={17} weight={path === href ? "fill" : "regular"} className={`shrink-0 ${path === href ? "" : "text-ink-500"}`} />
                    <span className="whitespace-nowrap">{name}</span>
                    {badge[href] > 0 && (
                      <span className={`ml-auto rounded-full px-1.5 text-micro font-medium leading-[18px] ${path === href ? "bg-white" : "bg-cloth-50 text-ink-500"}`}>
                        {badge[href]}
                        <span className="sr-only"> waiting</span>
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="side-foot mt-auto min-h-0 flex-col">
        <PlanCard />
        <div className="border-t border-line px-2.5 pt-1.5">
          {(
            [
              ["/method", "Method and limits", BookOpenText],
              ["/video", "Demo video", FilmStrip],
            ] as const
          ).map(([href, name, Icon]) => (
            <Link
              key={href}
              href={href}
              aria-current={path === href ? "page" : undefined}
              className={`flex min-h-7 items-center gap-2.5 rounded-md px-2.5 text-note ${path === href ? "bg-indigo-50 font-medium text-indigo-600" : "text-ink-500 hover:bg-cloth-50 hover:text-indigo-900"}`}
            >
              <Icon aria-hidden="true" size={15} /> {name}
            </Link>
          ))}
          <div className="px-2.5">
            <ArrakisSwitch />
          </div>
        </div>
        <Horizon state={state} />
        <p className="bg-[#e9cb8a] px-4 pb-2.5 text-micro text-[#4a340b]">SIMULATED fleet, tanks and bills. A student prototype.</p>
      </div>
    </div>
  );
}

/** Where the plan stands, on every screen. */
function PlanCard() {
  const { state } = useConsole();
  if (!state) return null;
  const { plan, proposal } = state.ops;
  if (proposal) {
    return (
      <Link href="/live" className="wash mx-2.5 mb-2.5 block rounded-md bg-madder-50 px-3 py-2 text-note text-madder-600">
        <b className="block font-semibold">A new plan waits for you</b>
        {plural(proposal.broken.length, "trip")} cannot run as planned
      </Link>
    );
  }
  const mine = state.planned.filter((t) => t.approved).length;
  return (
    <div className="mx-2.5 mb-2.5 rounded-md bg-cloth-50 px-3 py-2 text-note text-ink-500">
      <p>
        Plan {plan.version}, next three days
      </p>
      <p className="text-indigo-900">
        <b className="text-title font-semibold">{mine}</b> of {state.planned.length} trips approved
      </p>
      <span aria-hidden="true" className="mt-1.5 block h-1 overflow-hidden rounded-full bg-line">
        <span className="block h-full origin-left rounded-full bg-indigo-600 transition-transform duration-300" style={{ transform: `scaleX(${mine / Math.max(1, state.planned.length)})` }} />
      </span>
    </div>
  );
}

function PageName() {
  const path = usePathname();
  const link = ALL.find(([href]) => href === path);
  return <>{link?.[1] ?? "Method and limits"}</>;
}

function TopBar() {
  const { sid, state, busy, offline, act, restart } = useConsole();
  return (
    <header className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-line bg-white px-4 py-2 min-[1200px]:h-14 min-[1200px]:flex-nowrap min-[1200px]:py-0">
      <div className="min-w-0">
        <h1 className="text-[17px] font-semibold leading-[22px] tracking-[-0.01em]">
          <Suspense fallback="Console">
            <PageName />
          </Suspense>
        </h1>
        <p className="text-note text-ink-500">Jaisalmer district, 22 villages, 3 wells. 1 kL is a thousand litres</p>
      </div>
      <div className="ml-auto flex flex-wrap items-center gap-2">
        <div className="flex items-center rounded-md border border-line-strong bg-white">
          <div className="flex min-h-[34px] items-center gap-2.5 px-3" aria-live="polite">
            <i aria-hidden="true" className={`size-2 rounded-full ${offline ? "bg-madder-600" : state ? "bg-water-600" : "bg-line-strong"}`} />
            <p className="leading-tight">
              <span className="block whitespace-nowrap text-body font-medium leading-4">{state ? stamp(state.now) : "Opening"}</span>
              <span className="block whitespace-nowrap text-micro leading-[13px] text-ink-500">
                {offline ? "Connection lost" : state?.mode === "live" ? "Live weather" : "Real storm week, replayed"}
              </span>
            </p>
          </div>
          <div className="flex border-l border-line-strong" role="group" aria-label="Move the clock forward">
            {[1, 6, 24].map((h) => (
              <button
                key={h}
                type="button"
                className="min-h-[34px] border-l border-line px-2.5 text-note font-medium transition-colors duration-150 first:border-0 last:rounded-r-[7px] enabled:hover:bg-indigo-50 enabled:hover:text-indigo-600 disabled:text-ink-500 pointer-coarse:min-h-11"
                disabled={!state || busy !== null}
                onClick={() => act(`tick-${h}`, (s) => api.tick(s, h))}
              >
                +{h} h
              </button>
            ))}
          </div>
        </div>
        <AskButton sid={sid} />
        <button type="button" className="btn btn-quiet !min-h-9" onClick={restart} title="Leaves this district and opens a fresh one">
          <ArrowCounterClockwise aria-hidden="true" size={15} /> Start again
        </button>
      </div>
    </header>
  );
}

/** What just happened, for a few seconds, in one place on every screen. */
function Notes() {
  const { offline, notice, said, state } = useConsole();
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-[62px] z-[60] flex flex-col items-center gap-1 px-3">
      {offline && (
        <p className="flex items-center gap-2 pop rounded-md bg-madder-600 px-3 py-1.5 text-body font-medium text-white shadow-lift">
          <WifiSlash aria-hidden="true" /> Connection lost. Showing the last state and trying again.
        </p>
      )}
      {state?.notice && <p className="rounded-md bg-stone-50 px-3 py-1.5 text-body text-stone-800 shadow-lift">{state.notice}</p>}
      {(notice ?? said) && (
        <p className="pop max-w-xl rounded-md bg-indigo-900 px-3.5 py-2 text-body font-medium text-white shadow-lift">{notice ?? said}</p>
      )}
    </div>
  );
}
