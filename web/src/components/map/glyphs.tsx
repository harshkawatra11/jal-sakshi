import { URGENCY, urgency } from "@/lib/status";
import type { Village, Well } from "@/lib/types";

/** A round cistern seen from above: filled to its level, the ring widens with doubt. */
export function Cistern({ v, active }: { v: Village; active: boolean }) {
  const full = Math.max(0, Math.min(1, v.level_l / v.capacity_l));
  const doubt = Math.min(4, 1.5 + (v.level_sd / v.capacity_l) * 22);
  const tone = URGENCY[urgency(v.hours_left)];
  const clip = `level-${v.id}`;
  return (
    <svg width={26} height={26} viewBox="-13 -13 26 26" aria-hidden="true">
      {active && <circle r={12.5} fill="none" stroke="#2c4a9e" strokeWidth={1.5} />}
      <clipPath id={clip}>
        <rect x={-8} y={8 - 16 * full} width={16} height={16 * full} />
      </clipPath>
      <circle r={8} fill="#ffffff" />
      <circle r={8} fill="#0f7c86" clipPath={`url(#${clip})`} />
      <circle r={8.5} fill="none" stroke={tone.colour} strokeWidth={doubt} />
    </svg>
  );
}

export function WellGlyph({ w }: { w: Well }) {
  const used = Math.min(1, w.pumped_l / w.safe_l_day);
  return (
    <svg width={20} height={20} viewBox="0 0 20 20" aria-hidden="true">
      <rect x={2} y={2} width={16} height={16} rx={2} fill={w.power ? "#182036" : "#ffffff"} stroke="#182036" />
      {w.power ? (
        <>
          <circle cx={10} cy={10} r={4.5} fill="none" stroke="#ffffff" strokeOpacity={0.35} strokeWidth={2.5} />
          <circle
            cx={10}
            cy={10}
            r={4.5}
            fill="none"
            stroke="#ffffff"
            strokeWidth={2.5}
            pathLength={1}
            strokeDasharray={`${used} 1`}
            transform="rotate(-90 10 10)"
          />
        </>
      ) : (
        <path d="M6 6l8 8M14 6l-8 8" stroke="#a62b32" strokeWidth={2.5} />
      )}
    </svg>
  );
}

/** A small top-down tanker, drawn pointing up. */
export function Truck() {
  return (
    <svg width={16} height={28} viewBox="0 0 16 28" aria-hidden="true">
      <rect x={3} y={1} width={10} height={7} rx={2} fill="#182036" />
      <rect x={2} y={9} width={12} height={18} rx={5} fill="#2c4a9e" stroke="#ffffff" strokeWidth={1.5} />
      <path d="M2 15h12M2 21h12" stroke="#ffffff" strokeOpacity={0.6} />
    </svg>
  );
}
