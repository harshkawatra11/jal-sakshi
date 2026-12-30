"use client";

import { ArrowRight } from "@phosphor-icons/react";
import { Paged } from "@/components/ui/Paged";
import { when } from "@/lib/ops";
import type { Change, ConsoleState, Leg } from "@/lib/types";

const leg = (state: ConsoleState, l: Leg | null) => (l ? `${l.tanker_id}, ${l.well}, ${when(state, l.depart_h)}` : "no trip");

const KIND: Record<string, string> = { moved: "New time", reassigned: "New tanker or well", dropped: "Dropped", added: "Added" };

/** Before and after for every trip a new plan touches. */
export function ChangeTable({ changes, state }: { changes: Change[]; state: ConsoleState }) {
  return (
    <Paged items={changes} row={44} label="Trips that change" empty="No trip changes.">
      {(c) => (
        <div className="flex h-full flex-col justify-center text-[13px] leading-[17px]">
          <p>
            <b className="font-semibold">{c.village}</b>{" "}
            <span className="text-ink-500">
              {KIND[c.kind] ?? c.kind}. {c.why}
            </span>
          </p>
          <p className="flex flex-wrap items-center gap-x-1.5">
            <span className="text-madder-600">{leg(state, c.before)}</span>
            <ArrowRight aria-label="becomes" size={12} weight="bold" className="text-ink-500" />
            <span className="font-semibold text-water-700">{leg(state, c.after)}</span>
          </p>
        </div>
      )}
    </Paged>
  );
}
