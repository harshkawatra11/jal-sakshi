"use client";

import { ArrowRight } from "@phosphor-icons/react";
import { Paged } from "@/components/ui/Paged";
import { when } from "@/lib/ops";
import type { Change, ConsoleState, Leg } from "@/lib/types";

const KIND: Record<string, string> = { moved: "New time", reassigned: "New tanker or well", dropped: "Dropped", added: "Added" };

function Side({ state, l, gone }: { state: ConsoleState; l: Leg | null; gone?: boolean }) {
  if (!l) return <span className="text-ink-500">{gone ? "No trip before" : "No trip"}</span>;
  return (
    <span className="min-w-0">
      <span className={`block truncate ${gone ? "text-madder-600 line-through decoration-madder-600/40" : "font-medium text-indigo-600"}`}>
        {l.tanker_id} {l.well}
      </span>
      <span className="block truncate text-ink-500">{when(state, l.depart_h)}</span>
    </span>
  );
}

/** Before and after for every trip a new plan touches. */
export function ChangeTable({ changes, state }: { changes: Change[]; state: ConsoleState }) {
  return (
    <Paged items={changes} row={44} label="Trips that change" empty="No trip changes.">
      {(c) => (
        <div title={`${c.village}. ${KIND[c.kind] ?? c.kind}. ${c.why}`} className="grid h-full grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)_14px_minmax(0,1fr)] items-center gap-2 text-note">
          <span className="min-w-0">
            <span className="block truncate text-body font-medium">{c.village}</span>
            <span className="block truncate text-ink-500">{KIND[c.kind] ?? c.kind}</span>
          </span>
          <Side state={state} l={c.before} gone />
          <ArrowRight aria-label="becomes" size={12} weight="bold" className="text-ink-500" />
          <Side state={state} l={c.after} />
        </div>
      )}
    </Paged>
  );
}
