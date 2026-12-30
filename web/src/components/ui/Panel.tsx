import type { ReactNode } from "react";

/** A framed block. The title says what the block shows today, the small line above it says what it is. */
export function Panel({
  name,
  title,
  aside,
  children,
  className = "",
  flush = false,
}: {
  name: string;
  title: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
  flush?: boolean;
}) {
  return (
    <section aria-label={name} className={`panel flex min-w-0 flex-col rounded-md border border-line bg-white ${className}`}>
      <header className="flex items-start justify-between gap-3 px-3 pb-1.5 pt-2">
        <div className="min-w-0">
          <p className="text-[12px] font-semibold leading-4 text-ink-500">{name}</p>
          <h2 className="text-[15px] font-bold leading-[19px]">{title}</h2>
        </div>
        {aside && <div className="flex shrink-0 items-center gap-1.5">{aside}</div>}
      </header>
      <div className={`flex min-h-0 flex-1 flex-col ${flush ? "" : "px-3 pb-2"}`}>{children}</div>
    </section>
  );
}

export function Segments<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-md border border-line bg-cloth-50 p-0.5">
      {options.map(([key, name]) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={`whitespace-nowrap rounded px-2 text-[12.5px] font-semibold leading-6 ${value === key ? "bg-white text-indigo-900 shadow-[0_0_0_1px_var(--color-line)]" : "text-ink-500 hover:text-indigo-900"}`}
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
export type Tone = keyof typeof TONE;

export function Chip({ tone = "plain", title, children }: { tone?: Tone; title?: string; children: ReactNode }) {
  return (
    <span title={title} className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded px-1.5 text-[12px] font-bold leading-5 ${TONE[tone]}`}>
      {children}
    </span>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="m-auto max-w-72 py-2 text-center text-[13px] text-ink-500">{children}</p>;
}
