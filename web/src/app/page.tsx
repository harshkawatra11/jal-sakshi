import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { Scene } from "@/components/home/Scene";
import { Warm } from "@/components/home/Warm";
import { Tag } from "@/components/ui/Panel";
import { TakeCall } from "@/components/pages/TakeCall";
import { PUBLISHED } from "@/lib/published";

export const metadata: Metadata = { title: "JAL SAKSHI: an AI operations console for district water" };

const LOOP = [
  ["Sense", "/control", "Tank levels from sensors, staff, villagers and trip records"],
  ["Predict", "/intelligence", "When each village falls below a day of water, three days ahead"],
  ["Allocate", "/planner", "Which well, tanker, road and hour, inside every pumping limit"],
  ["Approve", "/planner", "The engineer sees why, and what each plan changes"],
  ["Adapt", "/live", "A well drops or a tanker breaks, and only the affected trips move"],
  ["Learn", "/outcomes", "The village says what came. The bill and the forecast follow"],
];

const RESULTS = [
  ["Fixed rota", PUBLISHED.dry.rota, "bg-[#b9811f]"],
  ["Our planner, no calls", PUBLISHED.dry.planner, "bg-indigo-100"],
  ["JAL SAKSHI", PUBLISHED.dry.jalSakshi, "bg-indigo-600"],
] as const;

const THEOG = [
  {
    fact: "₹1,13,10,470 was released for tankers without proper checks of trips, a preliminary Vigilance finding said.",
    source: "The Tribune, 6 February 2025",
    href: "https://www.tribuneindia.com/news/himachal/vigilance-registers-fir-in-theog-water-supply-scam",
  },
  {
    fact: "Bills allegedly carried the numbers of motorcycles and cars.",
    source: "The Tribune, 3 January 2025",
    href: "https://www.tribuneindia.com/news/himachal/scam-unearthed-in-shimlas-theog-on-papers-tankers-fetched-water-with-govt-cars-bikes-number",
  },
  {
    fact: "A chargesheet is filed, press reports say. The allegations are not proven.",
    source: "Amar Ujala, 1 May 2026",
    href: "https://www.amarujala.com/shimla/theog-water-scam-vigilance-investigation-concluded-charge-sheet-filed-against-nine-officials-and-contractors-2026-04-30",
  },
];

const TRACK = [
  ["Resource extraction", "/planner", "Which tubewell to pump, never above its daily limit"],
  ["Environmental threat prediction", "/intelligence", "Windy hours by road, and storm warnings the engineer marks"],
  ["Smart water management", "/control", "Hours of water left in each village, and the tanker plan"],
  ["Fraud detection", "/outcomes", "Eight checks on every trip bill, the last two by asking the village"],
];

export default function Landing() {
  return (
    <div className="home">
      <Warm />
      <SiteHeader />
      <main className="home-main">
        <section className="grid items-center gap-x-12 gap-y-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <div className="min-w-0">
            <h1 className="text-[34px] font-semibold leading-[1.08] tracking-[-0.022em] sm:text-[42px] min-[1200px]:[@media(max-height:849px)]:text-[32px]">An AI operations console for district water</h1>
            <p className="mt-2.5 max-w-[62ch] text-[16px] leading-6 text-ink-500">
              JAL SAKSHI forecasts every village tank near Jaisalmer, plans the tankers around storms and well limits, and
              replans when something breaks. It then asks the village if the water came. An engineer approves.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <Link href="/control" className="btn btn-primary btn-lg">
                Open the console
              </Link>
              <TakeCall />
            </div>
          </div>
          <div className="min-w-0">
            <h2 className="text-title font-semibold">
              Village-days without water, of {PUBLISHED.villageDays} <Tag kind="SIMULATED" />
            </h2>
            <ul className="mt-2 space-y-1.5">
              {RESULTS.map(([name, value, tone]) => (
                <li key={name} className="grid grid-cols-[9.2rem_minmax(0,1fr)] items-center gap-2 text-[14px]">
                  <span className={name === "JAL SAKSHI" ? "font-semibold" : ""}>{name}</span>
                  <span className="flex items-center gap-2.5">
                    <span aria-hidden="true" className={`h-5 rounded-[4px] ${tone}`} style={{ width: `${(82 * value) / PUBLISHED.dry.rota}%` }} />
                    <b className="text-[22px] font-medium leading-7 tracking-[-0.02em]">{value}</b>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-1.5 text-note text-ink-500">Two weeks, 22 villages, 8 tankers. Mean of 20 runs on a simulated district.</p>
          </div>
        </section>

        <section aria-labelledby="loop" className="home-loop">
          <h2 id="loop" className="sr-only">
            How it works
          </h2>
          <div className="flex min-h-[190px] flex-1 justify-center overflow-hidden bg-indigo-50 max-sm:h-[190px] max-sm:flex-none">
            <Scene />
          </div>
          <ol className="grid border-t border-line sm:grid-cols-3 lg:grid-cols-6 lg:divide-x lg:divide-line">
            {LOOP.map(([step, href, what]) => (
              <li key={step} className="border-line max-lg:border-b">
                <Link href={href} className="group block h-full px-3.5 py-2.5 transition-colors duration-150 hover:bg-indigo-50">
                  <span className="flex items-center justify-between text-title font-semibold">
                    {step}
                    <ArrowRight aria-hidden="true" size={13} weight="bold" className="text-indigo-600 transition-transform duration-150 group-hover:translate-x-0.5" />
                  </span>
                  <span className="mt-0.5 block text-note text-ink-500">{what}</span>
                </Link>
              </li>
            ))}
          </ol>
        </section>

        <div className="grid gap-x-12 gap-y-6 lg:grid-cols-2">
          <section aria-labelledby="track">
            <h2 id="track" className="pb-1 text-title font-semibold">
              The track&apos;s four challenges
            </h2>
            <ul className="text-note">
              {TRACK.map(([asked, href, ours]) => (
                <li key={asked} className="grid gap-x-3 border-t border-line py-[5px] sm:grid-cols-[12rem_1fr]">
                  <Link href={href} className="link">
                    {asked}
                  </Link>
                  <span>{ours}</span>
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="why">
            <h2 id="why" className="pb-1 text-title font-semibold">
              Why proof matters: Theog, Himachal Pradesh
            </h2>
            <ul className="text-note">
              {THEOG.map((t) => (
                <li key={t.href} className="border-t border-line py-[5px]">
                  {t.fact}{" "}
                  <a href={t.href} className="link whitespace-nowrap">
                    {t.source}
                  </a>
                </li>
              ))}
              <li className="border-t border-line pt-[5px] text-ink-500">Theog is not our district. We know of no tanker fraud in Jaisalmer and do not suggest any.</li>
            </ul>
          </section>
        </div>
        <footer className="text-note text-ink-500">SIMULATED fleet, tanks and bills. A student prototype by Team IdeaForge, not in use by any department.</footer>
      </main>
    </div>
  );
}
