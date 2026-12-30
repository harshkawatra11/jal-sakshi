import { urgency, URGENCY } from "@/lib/status";

/** The sign of a village: its covered tank, filled to the level it holds. The lid takes the colour of the hours left. */
export function Tank({ level, hours, reserve, after, w = 22, h = 28 }: { level: number; hours?: number; reserve?: number; after?: number; w?: number; h?: number }) {
  const lid = 3.5;
  const top = lid + 2;
  const room = h - top - 1.5;
  const y = (s: number) => top + room * (1 - Math.max(0, Math.min(1, s)));
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className="shrink-0">
      {after !== undefined && after > level && <rect x={2.5} y={y(after)} width={w - 5} height={y(level) - y(after)} fill="#cde6e8" />}
      <rect x={2.5} y={y(level)} width={w - 5} height={h - 1.5 - y(level)} fill="#0f7c86" />
      <path d={`M1.750 ${top}V${h - 3.5}a2 2 0 0 0 2 2h${w - 7.5}a2 2 0 0 0 2-2V${top}`} fill="none" stroke="#8893a8" strokeWidth={1.3} />
      <rect x={0.5} y={1} width={w - 1} height={lid} rx={1.6} fill={hours === undefined ? "#8893a8" : URGENCY[urgency(hours)].colour} />
      {reserve !== undefined && <line x1={2.5} x2={w - 2.5} y1={y(reserve)} y2={y(reserve)} stroke="#182036" strokeWidth={1} strokeDasharray="2 1.500" />}
    </svg>
  );
}

/** Two dunes and a tank: the mark of the product. */
export function Mark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true" className="shrink-0">
      <rect width={28} height={28} rx={7} fill="#2c4a9e" />
      <path d="M8 10v9.500a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V10" fill="none" stroke="#fff" strokeWidth={1.8} />
      <path d="M9 15.500c1.700-1.300 3.300-1.300 5 0s3.300 1.300 5 0v4a1.200 1.200 0 0 1-1.200 1.200h-7.600A1.200 1.200 0 0 1 9 19.500z" fill="#8fd0d6" />
      <rect x={6} y={6.500} width={16} height={2.800} rx={1.400} fill="#d9a441" />
    </svg>
  );
}
