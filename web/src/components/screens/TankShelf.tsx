"use client";

import { useConsole } from "@/components/shell/Session";
import { Tank } from "@/components/ui/Tank";
import { useTip } from "@/components/ui/Tip";
import { kl } from "@/lib/ops";
import { soonestDry } from "@/lib/status";
import type { ConsoleState } from "@/lib/types";

/** All the village tanks side by side, driest first. Picking one picks it on the map and on every other screen. */
export function TankShelf({ state }: { state: ConsoleState }) {
  const { village, pickVillage, pickTrip } = useConsole();
  const { over, tip } = useTip();
  return (
    <div className="border-t border-line px-3 pb-1.5 pt-1.5">
      <p className="flex justify-between gap-3 text-micro text-ink-500">
        <span>Water held in each village tank, driest first. Dashed line: a day of reserve.</span>
        <span className="hidden sm:inline">Hours left</span>
      </p>
      <ul aria-label="Village tanks" className="mt-1 grid grid-cols-11 gap-y-1 sm:grid-cols-[repeat(22,minmax(0,1fr))]">
        {soonestDry(state.villages).map((v) => {
          const on = village === v.id;
          return (
            <li key={v.id}>
              <button
                type="button"
                aria-pressed={on}
                aria-label={`${v.name}, ${Math.floor(v.hours_left)} hours of water`}
                onClick={() => {
                  pickTrip(null);
                  pickVillage(on ? null : v.id);
                }}
                className={`flex w-full flex-col items-center rounded-[6px] pb-px pt-1 transition-colors duration-150 ${on ? "bg-indigo-50 shadow-[inset_0_0_0_1px_var(--color-indigo-600)]" : "hover:bg-cloth-50"}`}
                {...over(
                  <>
                    <b className="font-medium">{v.name}</b>, {v.people.toLocaleString("en-IN")} people
                    <br />
                    {kl(v.level_l)} of {kl(v.capacity_l)}, {Math.floor(v.hours_left)} hours left
                  </>,
                )}
              >
                <Tank level={v.level_l / v.capacity_l} hours={v.hours_left} reserve={state.ops.villages[v.id].reserve_l / v.capacity_l} />
                <span className={`text-micro ${on ? "font-medium text-indigo-600" : ""}`}>{Math.floor(v.hours_left)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {tip}
    </div>
  );
}
