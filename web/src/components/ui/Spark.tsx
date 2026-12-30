/** A small line with no axis, for a tile. The tile says the numbers. */
export function Spark({ values, against, colour = "#2c4a9e", w = 72, h = 28 }: { values: number[]; against?: number[]; colour?: string; w?: number; h?: number }) {
  const top = Math.max(1, ...values, ...(against ?? []));
  const at = (v: number[]) => v.map((y, i) => `${((i / (v.length - 1)) * (w - 4) + 2).toFixed(1)},${(h - 3 - (y / top) * (h - 6)).toFixed(1)}`);
  return (
    <svg width={w} height={h} aria-hidden="true" className="shrink-0">
      <path d={`M2,${h - 3}L${at(values).join("L")}L${w - 2},${h - 3}Z`} fill={colour} opacity={0.1} />
      <path d={`M${at(values).join("L")}`} fill="none" stroke={colour} strokeWidth={1.8} strokeLinejoin="round" />
      {against && <path d={`M${at(against).join("L")}`} fill="none" stroke="#0f7c86" strokeWidth={1.8} strokeLinejoin="round" />}
    </svg>
  );
}
