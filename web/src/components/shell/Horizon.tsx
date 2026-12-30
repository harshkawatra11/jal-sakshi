import { CLOSE_AT } from "@/lib/storm";
import type { State } from "@/lib/types";

/** Dunes with the sun or the moon where the clock puts it, and dust when the wind closes unpaved roads. */
export function Horizon({ state }: { state: State | null }) {
  const h = (((state?.now_h ?? 12) % 24) + 24) % 24;
  const day = h >= 6 && h < 19;
  const share = day ? (h - 6) / 13 : ((h < 6 ? h + 24 : h) - 19) / 11;
  const x = 16 + share * 160;
  const y = 34 - Math.sin(share * Math.PI) * 24;
  const dust = (state?.risk_by_hour[0] ?? 0) >= CLOSE_AT;
  return (
    <svg viewBox="0 0 192 52" aria-hidden="true" className="block w-full">
      <g style={{ transform: `translate(${x}px, ${y}px)`, transition: "transform 700ms var(--ease-out)" }}>
        {day ? <circle r={6} fill="#d9a441" /> : <path d="M3-5.500a6 6 0 1 0 0 11 7 7 0 0 1 0-11z" fill="#8f9bb3" />}
      </g>
      <path d="M0 40c22-10 40-11 62-3s44 7 66-4 46-8 64 1v18H0z" fill="#f3e0b8" />
      <path d="M0 47c30-9 58-6 84-2s62 4 108-6v13H0z" fill="#e9cb8a" />
      {dust && <path d="M6 26h40M30 32h54M104 24h46M120 31h58M70 38h44" stroke="#b9811f" strokeWidth={1.4} strokeLinecap="round" opacity={0.7} />}
    </svg>
  );
}
