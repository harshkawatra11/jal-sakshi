"use client";

import { useRef, useState } from "react";

/** The same film on Google Drive, for anyone the player here does not work for. */
const DRIVE = "https://drive.google.com/file/d/1tQjIwqgQbdh8g827Wn9SpzL3jx7esTTz/view?usp=sharing";

const PARTS: [number, string, string][] = [
  [0, "The problem", "What a trip costs, and what the engineer cannot see"],
  [17, "The console", "Hours of water left in 22 villages, and what is simulated"],
  [43, "Predict and allocate", "A forecast for 72 hours, and a plan of 131 trips"],
  [69, "A well drops", "16 trips change, 115 stay, and the engineer approves"],
  [84, "The village call", "A perfect bill, and a resident who says no in Hindi"],
  [125, "How a reply is read", "Prism, then our own parser, then Sarvam 105B"],
  [161, "The bill is held", "The answer also corrects the forecast for Lanela"],
  [169, "Results", "A bad day tested first, and 46 dry village-days down to 11"],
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
          Three minutes and twenty seconds, with English captions in the picture. The roads, villages and prices are real. The tanks, tankers and bills are simulated.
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
        <div className="mt-4 flex flex-wrap gap-2.5">
          <a href={DRIVE} target="_blank" rel="noopener" className="btn btn-primary btn-lg">
            Open in Google Drive
          </a>
          <a href="/research" target="_blank" rel="noopener" className="btn btn-quiet btn-lg">
            Research (PDF)
          </a>
        </div>
        <p className="mt-2.5 text-note text-ink-500">If the film does not play here, watch it on Google Drive. No sign-in is needed.</p>
      </div>
    </div>
  );
}
