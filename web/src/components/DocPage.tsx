import { AjrakhStrip } from "./AjrakhStrip";
import { SiteHeader } from "./SiteHeader";

export function DocPage({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <AjrakhStrip />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">{children}</main>
      <footer className="border-t border-line px-4 py-4 text-center text-sm text-ink-500">
        SIMULATED fleet and bills. A student prototype, not in use by any department. Map data © OpenStreetMap
        contributors.
      </footer>
    </div>
  );
}

export function Title({ children, sub }: { children: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="mb-6">
      <h1 className="max-w-3xl text-[28px] font-bold leading-tight">{children}</h1>
      {sub && <p className="mt-2 max-w-3xl text-base text-ink-500">{sub}</p>}
    </div>
  );
}

export function Tag({ kind }: { kind: "REAL" | "SIMULATED" | "MODEL" }) {
  const tone = {
    REAL: "bg-water-50 text-water-700",
    SIMULATED: "bg-stone-50 text-stone-800",
    MODEL: "bg-indigo-50 text-indigo-600",
  }[kind];
  return <span className={`inline-block rounded-md px-2 py-0.5 text-xs font-bold ${tone}`}>{kind}</span>;
}

/** Loading and failure, the same on every page. */
export function Waiting({ error, onRetry, what }: { error: string | null; onRetry: () => void; what: string }) {
  return error ? (
    <div role="alert" className="rounded-md border border-line bg-white p-4">
      <p className="text-base font-semibold">The {what} could not be read.</p>
      <p className="mt-1 text-sm text-ink-500">{error}</p>
      <button type="button" className="btn btn-primary mt-3" onClick={onRetry}>
        Try again
      </button>
    </div>
  ) : (
    <div role="status" aria-label={`Loading the ${what}`} className="space-y-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-20 animate-pulse rounded-md bg-white" />
      ))}
    </div>
  );
}
