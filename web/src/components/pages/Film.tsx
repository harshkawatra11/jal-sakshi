"use client";

import Link from "next/link";
import { useRef, useState } from "react";

const PARTS: [number, string, string][] = [
  [0, "The problem", "What a tanker costs, and why a paper trip is hard to trust"],
  [32, "The control room", "Hours of water left, a plan around the wind, and an approval"],
  [57, "The bills", "One that fails on paper, and one that looks fine"],
  [74, "The call", "The village answers in Hindi or by picture"],
  [104, "What the answer changed", "A payment held and a tank level corrected"],
  [130, "Tests and limits", "What was measured, and where it gets weaker"],
];
const stamp = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export function Film() {
  const video = useRef<HTMLVideoElement>(null);
  const [now, setNow] = useState(0);
  const at = PARTS.findLastIndex(([s]) => now >= s);
  return (
    <div className="grid items-start gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <video
        ref={video}
        controls
        playsInline
        preload="metadata"
        poster="/video-poster.jpg"
        aria-label="JAL SAKSHI demo video"
        onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)}
        className="aspect-video max-h-[calc(100dvh-150px)] w-full rounded-[14px] bg-indigo-900 object-contain"
      >
        <source src="/JalSakshi_Demo.mp4" type="video/mp4" />
        <track kind="captions" src="/JalSakshi_Demo.vtt" srcLang="en" label="English" />
      </video>
      <div>
        <h1 className="text-[32px] font-semibold leading-9 tracking-[-0.02em]">Demo video</h1>
        <p className="mt-2 text-body text-ink-500">
          Just under three minutes, with English captions in the picture. The fleet, the bills and the false trips on screen are simulated.
        </p>
        <ol className="mt-4 border-b border-line">
          {PARTS.map(([s, name, what], i) => (
            <li key={s} className="border-t border-line">
              <button
                type="button"
                aria-current={i === at && now > 0 ? "step" : undefined}
                onClick={() => {
                  if (!video.current) return;
                  video.current.currentTime = s;
                  video.current.play().catch(() => {});
                }}
                className={`flex w-full gap-3 px-2 py-2 text-left transition-colors duration-150 hover:bg-indigo-50 ${i === at && now > 0 ? "bg-indigo-50" : ""}`}
              >
                <span className="w-8 shrink-0 text-body font-medium text-indigo-600">{stamp(s)}</span>
                <span>
                  <span className="block text-body font-medium">{name}</span>
                  <span className="block text-note text-ink-500">{what}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-note text-ink-500">
          The film was made on the version before this console, so its screens and its figure of 27 dry village-days are older than the ones on this site.
        </p>
        <div className="mt-4 flex flex-wrap gap-2.5">
          <Link href="/control" className="btn btn-primary btn-lg">
            Open the console
          </Link>
          <a href="/research" className="btn btn-quiet btn-lg">
            Research (PDF)
          </a>
        </div>
      </div>
    </div>
  );
}
