"use client";

import { useEffect, useState } from "react";
import { DocPage, Title, Waiting } from "@/components/DocPage";
import { api } from "@/lib/api";
import { litres, rupees } from "@/lib/status";
import type { Ledger, LedgerEntry, State } from "@/lib/types";
import { useSession } from "@/lib/useSession";
import { useWords } from "@/lib/useWords";

const short = (hash: string) => hash.slice(0, 8);

function describe(e: LedgerEntry, state: State | null): string {
  const b = e.body as Record<string, string | number>;
  const village = (id: string | number) => state?.villages.find((v) => v.id === id)?.name ?? String(id);
  const well = (id: string | number) => state?.wells.find((x) => x.id === id)?.name ?? String(id);
  if (e.kind === "bill") {
    return `Bill ${b.id} filed. ${b.reg}, ${well(b.well_id)} to ${village(b.village_id)}, ${litres(Number(b.litres))}, ${rupees(Number(b.rupees))}.`;
  }
  if (e.kind === "call") {
    const came = { yes: "water came", no: "no tanker came", unsure: "not sure" }[String(b.arrived)] ?? String(b.arrived);
    return `Call on bill ${b.bill}. ${b.contact} said: ${came}.`;
  }
  if (e.kind === "missed") return `Call on bill ${b.bill} to ${b.contact} was not answered.`;
  if (e.kind === "decide") {
    return `Engineer chose to ${b.action === "clear" ? "clear" : "hold"} bill ${b.bill}.${b.note ? ` Note: ${b.note}` : ""}`;
  }
  return JSON.stringify(e.body);
}

export function LedgerPage() {
  const { sid, state, offline } = useSession();
  const { w } = useWords();
  const [real, setReal] = useState<Ledger | null>(null);
  const [copy, setCopy] = useState<{ ledger: Ledger; index: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const version = state?.version;

  useEffect(() => {
    if (!sid) return;
    let live = true;
    api.ledger(sid).then(
      (l) => {
        if (!live) return;
        setReal(l);
        setError(null);
      },
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [sid, version, tries]);

  const change = async (index: number) => {
    if (!sid) return;
    try {
      setCopy({ ledger: await api.tamper(sid, index), index });
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const shown = copy?.ledger ?? real;
  const broken = shown?.first_break ?? null;
  return (
    <DocPage>
      <Title sub="Every bill, call and decision is written down with a fingerprint of the entry before it. Change an old entry and the chain no longer fits from that point on.">
        The {w("ledger")} shows if anyone rewrites the past
      </Title>
      <div
        role="status"
        className={`sticky top-0 z-10 mb-3 flex flex-wrap items-center justify-between gap-3 rounded-md border px-4 py-2 ${copy ? "border-madder-600 bg-madder-50 text-madder-600" : "border-line bg-white"}`}
      >
        <p className="text-base font-semibold">
          {copy
            ? `Copy with entry ${copy.index + 1} changed. The chain breaks at entry ${(broken ?? 0) + 1}. The real ${w("ledger")} is untouched.`
            : shown
              ? broken === null
                ? `${shown.entries.length} entries. The chain is whole.`
                : `The chain is broken at entry ${broken + 1}.`
              : "Reading the chain"}
        </p>
        {copy && (
          <button type="button" className="btn btn-quiet" onClick={() => setCopy(null)}>
            Show the real {w("ledger")}
          </button>
        )}
      </div>
      {offline && <p className="mb-3 text-sm text-madder-600">Connection lost. Trying again.</p>}
      {!shown || error ? (
        <Waiting error={error} onRetry={() => setTries((n) => n + 1)} what={w("ledger")} />
      ) : shown.entries.length === 0 ? (
        <p className="rounded-md border border-line bg-white p-4">Nothing has been written down yet.</p>
      ) : (
        <ol className="rounded-md border border-line bg-white">
          {shown.entries.map((e, i) => {
            const state_ = broken === null || i < broken ? "ok" : i === broken ? "changed" : "after";
            return (
              <li
                key={i}
                className={`grid gap-x-4 gap-y-1 border-b border-line px-4 py-2 last:border-0 sm:grid-cols-[3ch_1fr_auto_auto] sm:items-center ${state_ === "changed" ? "bg-madder-50" : state_ === "after" ? "bg-stone-50" : ""}`}
              >
                <span className="text-sm font-bold text-ink-500">{i + 1}</span>
                <span className="text-sm">
                  {describe(e, state)}
                  {state_ === "changed" && real?.entries[i] && (
                    <span className="block text-ink-500">Before the change: {describe(real.entries[i], state)}</span>
                  )}
                  {state_ !== "ok" && (
                    <span className={`block font-bold ${state_ === "changed" ? "text-madder-600" : "text-stone-800"}`}>
                      {state_ === "changed"
                        ? "Changed: it no longer matches its fingerprint."
                        : "Rests on a broken entry."}
                    </span>
                  )}
                </span>
                <span className="font-mono text-xs text-ink-500">
                  {i ? short(e.prev) : "start"} to <b className="text-indigo-900">{short(e.hash)}</b>
                </span>
                <button
                  type="button"
                  className="btn btn-quiet !min-h-8 justify-self-start"
                  aria-label={`Change in a copy, entry ${i + 1}`}
                  onClick={() => change(i)}
                >
                  Change in a copy
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </DocPage>
  );
}
