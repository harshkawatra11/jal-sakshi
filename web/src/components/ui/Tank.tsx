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

/** The mark of the product, a drop of water that is also an eye: jal sakshi means water witness. src/app/icon.svg is the same drawing. */
export function Mark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="shrink-0">
      <rect width={64} height={64} rx={15} fill="#223b82" />
      <path d="M32 6.5C32 6.5 13 27.5 13 40a19 19 0 0 0 38 0C51 27.5 32 6.5 32 6.5z" fill="#fff" />
      <circle cx={32} cy={40} r={11.5} fill="#0f7c86" />
      <circle cx={32} cy={40} r={5} fill="#182036" />
      <circle cx={35.6} cy={36.2} r={2.4} fill="#fff" />
    </svg>
  );
}
