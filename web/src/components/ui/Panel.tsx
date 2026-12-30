import type { ReactNode } from "react";

export type Kind = "REAL" | "SIMULATED" | "MODEL";

/** Says where a number comes from. */
export function Tag({ kind }: { kind: Kind }) {
  const tone = {
    REAL: "border-water-600/40 text-water-700",
    SIMULATED: "border-stone-400/70 text-stone-800",
    MODEL: "border-indigo-600/35 text-indigo-600",
  }[kind];
  return <span className={`inline-block shrink-0 rounded-[5px] border bg-white px-1 align-[1px] text-[10.5px] font-medium leading-[14px] ${tone}`}>{kind}</span>;
}

/** A framed block. The title is what it shows today; the grey line under it says what it is and where it comes from. */
export function Panel({
  name,
  title,
  kind,
  note,
  aside,
  children,
  className = "",
  flush = false,
}: {
  name: string;
  title: ReactNode;
  kind?: Kind;
  note?: ReactNode; // a key, beside the grey line
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
  flush?: boolean;
}) {
  return (
    <section aria-label={name} className={`panel ${className}`}>
      <header className="flex items-start justify-between gap-x-3 gap-y-2 max-sm:flex-wrap px-3.5 pb-2 pt-2.5">
        <div className="min-w-0">
          <h2 className="text-title font-semibold tracking-[-0.005em]">{title}</h2>
          <div className="flex flex-wrap items-center gap-x-3 text-note text-ink-500">
            <p>
              {name} {kind && <Tag kind={kind} />}
            </p>
            {note}
          </div>
        </div>
        {aside && <div className="flex shrink-0 items-center gap-1.5">{aside}</div>}
      </header>
      <div className={`flex min-h-0 flex-1 flex-col ${flush ? "" : "px-3.5 pb-3"}`}>{children}</div>
    </section>
  );
}

export function Segments<T extends string>({
  label,
  value,
  options,
  onChange,
  wide = false,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (v: T) => void;
  wide?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-md bg-cloth-50 p-0.5">
      {options.map(([key, name]) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={`whitespace-nowrap rounded-[6px] px-2 text-note font-medium leading-6 transition-colors duration-150 ${wide ? "flex-1" : ""} ${value === key ? "bg-white text-indigo-900 shadow-[0_0_0_1px_var(--color-line),0_1px_2px_rgb(24_32_54/0.06)]" : "text-ink-500 hover:text-indigo-900"}`}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

const TONE = {
  good: "bg-water-50 text-water-700",
  warn: "bg-stone-50 text-stone-800",
  bad: "bg-madder-50 text-madder-600",
  plain: "bg-cloth-50 text-ink-500",
  blue: "bg-indigo-50 text-indigo-600",
};
const DOT = { good: "bg-water-600", warn: "bg-stone-400", bad: "bg-madder-600", plain: "bg-ink-500", blue: "bg-indigo-600" };
export type Tone = keyof typeof TONE;

export function Chip({ tone = "plain", title, dot = false, children }: { tone?: Tone; title?: string; dot?: boolean; children: ReactNode }) {
  return (
    <span title={title} className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[5px] px-1.5 text-note font-medium leading-5 ${TONE[tone]}`}>
      {dot && <i aria-hidden="true" className={`size-1.5 rounded-full ${DOT[tone]}`} />}
      {children}
    </span>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="m-auto max-w-64 py-2 text-center text-body text-ink-500">{children}</p>;
}

/** A coloured square or line with its name, for a chart. */
export function Key({ colour, name, line = false, dashed = false, hollow = false }: { colour: string; name: string; line?: boolean; dashed?: boolean; hollow?: boolean }) {
  return (
    <span className="flex items-center gap-1.5 whitespace-nowrap text-note text-ink-500">
      <svg aria-hidden="true" width={line ? 16 : 9} height={9} className="shrink-0">
        {line ? (
          <line x1={0} x2={16} y1={4.5} y2={4.5} stroke={colour} strokeWidth={2.2} strokeDasharray={dashed ? "4 3" : undefined} />
        ) : (
          <rect x={0.75} y={0.75} width={7.5} height={7.5} rx={2} fill={hollow ? "none" : colour} stroke={colour} strokeDasharray={dashed ? "2.500 1.500" : undefined} />
        )}
      </svg>
      {name}
    </span>
  );
}
