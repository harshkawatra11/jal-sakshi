import { ArrakisSwitch, SiteHeader } from "@/components/SiteHeader";
import { stamp } from "@/lib/time";
import type { State } from "@/lib/types";
import { AskButton } from "./AskPanel";

export function Header({
  state,
  sid,
  busy,
  onTick,
}: {
  state: State | null;
  sid: string | null;
  busy: string | null;
  onTick: (hours: number) => void;
}) {
  return (
    <SiteHeader className="a-head">
      <h1 className="sr-only">Control room, district water office, Jaisalmer</h1>
      {state && (
        <p className="leading-tight" aria-live="polite">
          <span className="block text-base font-semibold">{stamp(state.now)}</span>
          <span className="block max-w-56 text-xs text-indigo-100">
            {state.mode === "storm" ? "modelled weather for a week when storms were reported" : "live weather"}
          </span>
        </p>
      )}
      <div className="flex gap-2" role="group" aria-label="Move the clock forward">
        {[1, 6].map((h) => (
          <button
            key={h}
            type="button"
            className="btn border-white/30 text-white hover:border-white disabled:opacity-50"
            disabled={!state || busy !== null}
            onClick={() => onTick(h)}
          >
            +{h} h
          </button>
        ))}
      </div>
      <AskButton sid={sid} />
      <ArrakisSwitch />
      <p className="rounded-md border border-stone-400 px-2 py-1 text-xs font-semibold text-stone-400">
        SIMULATED fleet and bills
      </p>
    </SiteHeader>
  );
}
