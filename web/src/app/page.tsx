import type { Metadata } from "next";
import Link from "next/link";
import { AjrakhStrip } from "@/components/AjrakhStrip";
import { SiteHeader } from "@/components/SiteHeader";
import { Tag } from "@/components/DocPage";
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
  ["Our planner, no calls", PUBLISHED.dry.planner, "bg-indigo-600/50"],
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

const card = "rounded-md border border-line bg-white";

export default function Landing() {
  return (
    <div className="home">
      <div>
        <SiteHeader />
        <AjrakhStrip />
      </div>
      <main className="home-main">
        <section className="flex min-w-0 flex-col justify-center gap-3">
          <h1 className="text-[34px] font-extrabold leading-[1.08] min-[1420px]:text-[42px]">An AI operations console for district water</h1>
          <p className="max-w-xl text-[17px] leading-6 text-ink-500">
            JAL SAKSHI forecasts every village tank near Jaisalmer, plans the tankers around storms and well limits, and
            replans when something breaks. It then asks the village if the water came. An engineer approves.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/control" className="btn btn-primary !min-h-11 !px-5 !text-base">
              Open the console
            </Link>
            <TakeCall />
          </div>
          <div className={`${card} max-w-xl p-3`}>
            <h2 className="flex flex-wrap items-center gap-2 text-[15px] font-bold">
              Village-days without water, of {PUBLISHED.villageDays} <Tag kind="SIMULATED" />
            </h2>
            <ul className="mt-1.5 space-y-1">
              {RESULTS.map(([name, value, tone]) => (
                <li key={name} className="grid grid-cols-[9.5rem_1fr] items-center gap-2 text-[14px]">
                  <span className={name === "JAL SAKSHI" ? "font-bold" : ""}>{name}</span>
                  <span className="flex items-center gap-2">
                    <span aria-hidden="true" className={`h-4 rounded-r-sm ${tone}`} style={{ width: `${(85 * value) / PUBLISHED.dry.rota}%` }} />
                    <b className="text-lg leading-5">{value}</b>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-1 text-[12.5px] text-ink-500">Two weeks, 22 villages, 8 tankers. Mean of 20 runs on a simulated district.</p>
          </div>
        </section>

        <figure className="relative min-h-0 min-w-0">
          {/* A drawing of the real district, made by scripts/draw-district.mjs. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/district.svg"
            width={1000}
            height={1006}
            alt="Map of the villages and tubewells near Jaisalmer, with one tanker driving from Baramsar to Lanela"
            className="h-full max-h-[460px] w-full rounded-md border border-line bg-cloth-50 object-cover lg:max-h-none"
          />
          <figcaption className="absolute bottom-1.5 left-1.5 rounded bg-white/95 px-2 py-0.5 text-[12px] text-ink-500">
            Real places and roads © OpenStreetMap contributors. The tanker is simulated.
          </figcaption>
        </figure>

        <section aria-labelledby="loop" className="home-wide">
          <h2 id="loop" className="sr-only">
            How it works
          </h2>
          <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
            {LOOP.map(([step, href, what], i) => (
              <li key={step}>
                <Link href={href} className={`${card} block h-full px-3 py-2 hover:border-indigo-600`}>
                  <span className="flex items-baseline gap-2">
                    <span className="text-[26px] font-extrabold leading-7 text-indigo-600">{i + 1}</span>
                    <span className="text-[17px] font-bold">{step}</span>
                  </span>
                  <span className="mt-0.5 block text-[13px] leading-[17px] text-ink-500">{what}</span>
                </Link>
              </li>
            ))}
          </ol>
        </section>

        <div className="home-wide grid gap-2 lg:grid-cols-2">
          <section aria-labelledby="track" className={`${card} px-3 py-2`}>
            <h2 id="track" className="text-[15px] font-bold">
              The track&apos;s four challenges
            </h2>
            <ul className="mt-0.5 text-[13px] leading-[17px]">
              {TRACK.map(([asked, href, ours]) => (
                <li key={asked} className="grid gap-x-3 border-t border-line py-[3px] sm:grid-cols-[12.5rem_1fr]">
                  <Link href={href} className="font-semibold text-indigo-600 underline">
                    {asked}
                  </Link>
                  <span>{ours}</span>
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="why" className={`${card} px-3 py-2`}>
            <h2 id="why" className="text-[15px] font-bold">
              Why proof matters: Theog, Himachal Pradesh
            </h2>
            <ul className="mt-0.5 text-[13px] leading-[17px]">
              {THEOG.map((t) => (
                <li key={t.href} className="border-t border-line py-[3px]">
                  {t.fact}{" "}
                  <a href={t.href} className="whitespace-nowrap font-semibold text-indigo-600 underline">
                    {t.source}
                  </a>
                </li>
              ))}
            </ul>
            <p className="border-t border-line pt-1 text-[12.5px] leading-4 text-ink-500">
              Theog is not our district. We know of no tanker fraud in Jaisalmer and do not suggest any.
            </p>
          </section>
        </div>
        <footer className="home-wide text-center text-[12.5px] leading-4 text-ink-500">
          SIMULATED fleet, tanks and bills. A student prototype by Team IdeaForge, not in use by any department.
        </footer>
      </main>
    </div>
  );
}
