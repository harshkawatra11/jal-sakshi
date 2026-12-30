import { SiteHeader } from "./SiteHeader";

/** A page of its own outside the console. */
export function DocPage({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-white">
      <SiteHeader />
      <main className="mx-auto w-full max-w-[1480px] flex-1 px-4 py-6 sm:px-8 lg:px-12">{children}</main>
      <footer className="px-4 pb-4 text-note text-ink-500 sm:px-8 lg:px-12">
        SIMULATED fleet and bills. A student prototype, not in use by any department. Map data © OpenStreetMap contributors.
      </footer>
    </div>
  );
}
