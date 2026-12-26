import type { Metadata } from "next";
import Link from "next/link";
import { DocPage, Tag } from "@/components/DocPage";
import { RealTable } from "@/components/pages/RealTable";
import { TakeCall } from "@/components/pages/TakeCall";

export const metadata: Metadata = { title: "JAL SAKSHI: a phone call that checks the water came" };

const LOOP = [
  ["Warn", "The system", "Estimates the water left in each village and when it runs out."],
  ["Plan", "The system", "Picks the well, tanker, road and hour, around storms and safe pumping limits."],
  ["Approve", "District engineer", "Reads the reason, then approves or holds back."],
  ["Deliver", "Driver", "Fills, drives and empties. The trip is logged."],
  ["Ask", "Voice agent and a villager", "Did it come, how full is the tank, is it clean."],
  ["Pay or hold", "District engineer", "Matching trips are cleared. Others are held with the reason."],
];

const THEOG = [
  {
    fact: "₹1,13,10,470 was released for water tankers without proper verification of trips and distribution records, a preliminary Vigilance finding said.",
    source: "The Tribune, 6 February 2025",
    href: "https://www.tribuneindia.com/news/himachal/vigilance-registers-fir-in-theog-water-supply-scam",
  },
  {
    fact: "Bills allegedly carried registration numbers of motorcycles and cars.",
    source: "The Tribune, 3 January 2025",
    href: "https://www.tribuneindia.com/news/himachal/scam-unearthed-in-shimlas-theog-on-papers-tankers-fetched-water-with-govt-cars-bikes-number",
  },
  {
    fact: "Vigilance has filed a chargesheet, according to press reports. The allegations are not proven.",
    source: "Amar Ujala, 1 May 2026",
    href: "https://www.amarujala.com/shimla/theog-water-scam-vigilance-investigation-concluded-charge-sheet-filed-against-nine-officials-and-contractors-2026-04-30",
  },
];

const TRACK = [
  ["Resource extraction", "Spice", "Which tubewell to pump, never above its daily limit"],
  ["Environmental threat prediction", "Sandworm", "Windy hours by road, and storm warnings the engineer marks"],
  ["Smart water management", "Water reserves", "Hours of water left in each village, and the tanker plan"],
  ["Fraud detection", "Sabotaged ledgers", "Eight checks on every trip bill, the last two by asking the village"],
];

export default function Landing() {
  return (
    <DocPage>
      <section className="grid items-center gap-8 lg:grid-cols-[1fr_1fr]">
        <div>
          <h1 className="text-4xl font-extrabold leading-[1.1] sm:text-5xl">
            The village is asked if the water came. Then the bill is paid.
          </h1>
          <p className="mt-4 max-w-xl text-lg text-ink-500">
            JAL SAKSHI estimates which village near Jaisalmer will run out of water, plans the tanker around storms, and
            calls a resident to ask if it came. An engineer decides what is paid.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/control" className="btn btn-primary !min-h-11 !px-5 !text-base">
              Open the control room
            </Link>
            <TakeCall />
          </div>
        </div>
        <figure>
          {/* A drawing of the real district, made by scripts/draw-district.mjs. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/district.svg"
            width={1000}
            height={1006}
            alt="Map of the villages and tubewells near Jaisalmer, with one tanker driving from Baramsar to Lanela"
            className="mx-auto h-auto max-h-[460px] w-full rounded-md border border-line"
          />
          <figcaption className="mt-1 text-xs text-ink-500">
            Real places and roads © OpenStreetMap contributors. The tanker is <Tag kind="SIMULATED" />
          </figcaption>
        </figure>
      </section>

      <section aria-labelledby="loop" className="mt-12">
        <h2 id="loop" className="text-2xl font-bold">
          One loop, six steps
        </h2>
        <ol className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {LOOP.map(([step, who, what], i) => (
            <li key={step} className="rounded-md border border-line bg-white p-4">
              <p className="flex items-baseline gap-3">
                <span className="text-4xl font-extrabold leading-none text-indigo-600">{i + 1}</span>
                <span className="text-xl font-bold">{step}</span>
              </p>
              <p className="mt-2 text-sm font-semibold text-ink-500">{who}</p>
              <p className="mt-1 text-base">{what}</p>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-base font-semibold">
          Models listen and suggest, arithmetic decides, a person approves.
        </p>
      </section>

      <section aria-labelledby="why" className="mt-12">
        <h2 id="why" className="text-2xl font-bold">
          Why ask the village
        </h2>
        <p className="mt-2 max-w-3xl text-base">
          In Theog, Himachal Pradesh, tanker bills became a Vigilance case. Theog is not our district. We know of no
          tanker fraud in Jaisalmer and do not suggest any.
        </p>
        <ul className="mt-4 grid gap-3 md:grid-cols-3">
          {THEOG.map((t) => (
            <li key={t.href} className="flex flex-col rounded-md border border-line bg-white p-4">
              <p className="text-base">{t.fact}</p>
              <a href={t.href} className="mt-auto pt-3 text-sm font-semibold text-indigo-600 underline">
                {t.source}
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-4 max-w-3xl rounded-md bg-stone-50 px-4 py-3 text-base text-stone-800">
          In Jaisalmer, families in Lanela, Mokla and Parewar pay ₹1,500 to ₹2,500 for one tanker from the Baramsar
          tubewell.{" "}
          <a
            href="https://www.downtoearth.org.in/water/in-rajasthans-thar-drought-comes-with-a-steep-price-for-water"
            className="font-semibold underline"
          >
            Down To Earth, 12 December 2026
          </a>
        </p>
      </section>

      <section aria-labelledby="track" className="mt-12">
        <h2 id="track" className="text-2xl font-bold">
          The four challenges of the track
        </h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {TRACK.map(([asked, dune, ours]) => (
            <li key={asked} className="rounded-md border border-line bg-white p-4">
              <p className="text-lg font-bold">{asked}</p>
              <p className="text-sm font-semibold text-stone-800">In the story: {dune}</p>
              <p className="mt-1 text-base">{ours}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="real" className="mt-12">
        <h2 id="real" className="mb-4 text-2xl font-bold">
          What is real and what is simulated
        </h2>
        <RealTable />
      </section>
    </DocPage>
  );
}
