/** A small line with no axis, for a tile. The tile says the numbers. */
export function Spark({ values, against, colour = "#2b4a9b", w = 84, h = 30 }: { values: number[]; against?: number[]; colour?: string; w?: number; h?: number }) {
  const top = Math.max(1, ...values, ...(against ?? []));
  const line = (v: number[]) =>
    v.map((y, i) => `${i ? "L" : "M"}${((i / (v.length - 1)) * (w - 6) + 3).toFixed(1)},${(h - 3 - (y / top) * (h - 6)).toFixed(1)}`).join("");
  return (
    <svg width={w} height={h} aria-hidden="true" className="shrink-0">
      {against && <path d={line(against)} fill="none" stroke="#8a93a6" strokeWidth={1.5} strokeDasharray="3 2.500" />}
      <path d={line(values)} fill="none" stroke={colour} strokeWidth={2} strokeLinejoin="round" />
    </svg>
  );
}
