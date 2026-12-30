"use client";

import {
  ArrowCounterClockwise,
  BookOpenText,
  Broadcast,
  ChartLineUp,
  Drop,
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
import { Suspense, type ReactNode } from "react";
import { AjrakhStrip } from "@/components/AjrakhStrip";
import { AskButton } from "@/components/control/AskPanel";
import { ArrakisSwitch } from "@/components/SiteHeader";
import { api } from "@/lib/api";
import { openEvents } from "@/lib/ops";
import { stamp } from "@/lib/time";
import { BillHost } from "./BillHost";
import { RecDrawer } from "./RecDrawer";
import { CloseOnMove, SessionProvider, useConsole } from "./Session";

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
      <div className="shell bg-cloth-50">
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
  const badge: Record<string, number> = state
    ? {
        "/control": state.ops.recs.filter((r) => r.kind !== "payment").length,
        "/live": openEvents(state.ops.events).length + (state.ops.proposal ? 1 : 0),
        "/outcomes": state.ops.recs.filter((r) => r.kind === "payment").length,
      }
    : {};
  return (
    <div className="side on-dark flex flex-col bg-indigo-900 text-white">
      <Link href="/" className="flex items-center gap-2 px-4 pb-2.5 pt-3 text-[19px] font-bold leading-6 tracking-wide">
        <Drop weight="fill" aria-hidden="true" className="text-stone-400" size={20} />
        JAL SAKSHI
      </Link>
      <AjrakhStrip />
      <nav aria-label="Console" className="side-nav px-2 pt-2">
        {GROUPS.map((g) => (
          <div key={g.name} className="side-group">
            <p className="px-2 pb-0.5 pt-2 text-[12px] font-semibold text-indigo-100/80">{g.name}</p>
            <ul className="side-list">
              {g.links.map(([href, name, Icon]) => (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={path === href ? "page" : undefined}
                    className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-[14px] font-semibold leading-5 ${path === href ? "bg-white text-indigo-900" : "text-indigo-100 hover:bg-white/10 hover:text-white"}`}
                  >
                    <Icon aria-hidden="true" size={17} weight={path === href ? "fill" : "regular"} className="shrink-0" />
                    <span className="whitespace-nowrap">{name}</span>
                    {badge[href] > 0 && (
                      <span
                        className={`ml-auto rounded px-1.5 text-[12px] font-bold leading-[18px] ${path === href ? "bg-indigo-50 text-indigo-600" : "bg-white/15"}`}
                      >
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
      <div className="side-foot mt-auto space-y-0.5 px-2 pb-3 pt-3">
        {(
          [
            ["/method", "Method and limits", BookOpenText],
            ["/video", "Demo video", FilmStrip],
          ] as const
        ).map(([href, name, Icon]) => (
          <Link key={href} href={href} className="flex items-center gap-2 rounded-md px-2 py-1 text-[13.5px] font-semibold text-indigo-100 hover:bg-white/10 hover:text-white">
            <Icon aria-hidden="true" size={16} /> {name}
          </Link>
        ))}
        <div className="px-2">
          <ArrakisSwitch />
        </div>
        <p className="mx-2 mt-1 rounded border border-stone-400/70 px-2 py-1 text-[12px] font-semibold leading-4 text-stone-400">
          SIMULATED fleet, tanks and bills. A student prototype.
        </p>
      </div>
    </div>
  );
}

function PageName() {
  const path = usePathname();
  const link = ALL.find(([href]) => href === path);
  return <>{link?.[1] ?? "Method and limits"}</>;
}

function TopBar() {
  const { sid, state, busy, act, restart } = useConsole();
  return (
    <header className="top flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line bg-white px-4 py-1.5">
      <div className="min-w-0">
        <p className="text-[12px] font-semibold leading-4 text-ink-500">Jaisalmer district, 22 villages, 3 wells</p>
        <h1 className="text-[18px] font-bold leading-6">
          <Suspense fallback="Console">
            <PageName />
          </Suspense>
        </h1>
      </div>
      <div className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1">
        {state && (
          <p className="text-right leading-tight" aria-live="polite">
            <span className="block text-[15px] font-bold">{stamp(state.now)}</span>
            <span className="block text-[12px] text-ink-500">
              {state.mode === "storm" ? "Weather of a real storm week, replayed" : "Live weather"}
            </span>
          </p>
        )}
        <div className="flex gap-1" role="group" aria-label="Move the clock forward">
          {[1, 6, 24].map((h) => (
            <button
              key={h}
              type="button"
              className="btn btn-quiet !min-h-8 !px-2.5"
              disabled={!state || busy !== null}
              onClick={() => act(`tick-${h}`, (s) => api.tick(s, h))}
            >
              +{h} h
            </button>
          ))}
        </div>
        <AskButton sid={sid} />
        <button type="button" className="btn btn-quiet !min-h-8 !px-2.5" onClick={restart} title="Leaves this district and opens a fresh one">
          <ArrowCounterClockwise aria-hidden="true" weight="bold" /> Start again
        </button>
      </div>
    </header>
  );
}

/** What just happened, for a few seconds, in one place on every screen. */
function Notes() {
  const { offline, notice, said, state } = useConsole();
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-16 z-[60] flex flex-col items-center gap-1 px-3">
      {offline && (
        <p className="flex items-center gap-2 rounded-md bg-madder-600 px-3 py-1.5 text-sm font-semibold text-white shadow-lift">
          <WifiSlash aria-hidden="true" /> Connection lost. Showing the last state and trying again.
        </p>
      )}
      {state?.notice && <p className="rounded-md bg-stone-50 px-3 py-1.5 text-sm text-stone-800 shadow-lift">{state.notice}</p>}
      {(notice ?? said) && (
        <p className="max-w-xl rounded-md bg-indigo-900 px-3 py-1.5 text-sm font-semibold text-white shadow-lift">{notice ?? said}</p>
      )}
    </div>
  );
}
