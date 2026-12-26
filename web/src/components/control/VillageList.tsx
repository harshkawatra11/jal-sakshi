import { useWords } from "@/lib/useWords";
import { Drop, Warning, WarningOctagon } from "@phosphor-icons/react";
import { ASSUMED_PEOPLE, soonestDry, urgency, URGENCY, type Urgency } from "@/lib/status";
import { ago } from "@/lib/time";
import type { Village } from "@/lib/types";

const ICON = { day: WarningOctagon, three: Warning, stocked: Drop } as const;
const GROUPS: Urgency[] = ["day", "three", "stocked"];

export function VillageList({
  villages,
  selected,
  onSelect,
}: {
  villages: Village[] | null;
  selected: string | null;
  onSelect: (id: string | null) => void;
}) {
  const { w } = useWords();
  return (
    <section aria-labelledby="villages-title" className="a-list flex min-h-0 flex-col border-r border-line bg-white">
      <div className="border-b border-line px-4 py-2.5">
        <h2 id="villages-title" className="text-lg font-bold leading-tight">
          {w("villages", true)} by water left
        </h2>
        <p className="text-sm text-ink-500">
          Estimated, not measured. The thin line shows how far off it may be.
        </p>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {!villages ? (
          <ul aria-label="Loading villages">
            {Array.from({ length: 9 }, (_, i) => (
              <li key={i} className="space-y-2 border-b border-line px-4 py-3">
                <div className="h-4 w-2/3 animate-pulse rounded-md bg-cloth-50" />
                <div className="h-1.5 animate-pulse rounded-md bg-cloth-50" />
              </li>
            ))}
          </ul>
        ) : villages.length === 0 ? (
          <p className="p-4 text-sm text-ink-500">No villages in this district yet.</p>
        ) : (
          GROUPS.map((group) => {
            const rows = soonestDry(villages).filter((v) => urgency(v.hours_left) === group);
            if (rows.length === 0) return null;
            const Icon = ICON[group];
            const tone = URGENCY[group];
            return (
              <div key={group}>
                <h3
                  className={`sticky top-0 z-10 flex items-center gap-2 border-b border-line px-4 py-1 text-sm font-semibold ${tone.tint} ${tone.text}`}
                >
                  <Icon weight="fill" aria-hidden="true" size={15} />
                  {tone.label}
                  <span className="ml-auto">{rows.length}</span>
                </h3>
                <ul>
                  {rows.map((v) => (
                    <Row
                      key={v.id}
                      v={v}
                      active={v.id === selected}
                      onSelect={() => onSelect(v.id === selected ? null : v.id)}
                    />
                  ))}
                </ul>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}

function Row({ v, active, onSelect }: { v: Village; active: boolean; onSelect: () => void }) {
  const tone = URGENCY[urgency(v.hours_left)];
  const share = (n: number) => Math.max(0, Math.min(100, (n / v.capacity_l) * 100));
  const low = share(v.level_l - v.level_sd);
  const high = share(v.level_l + v.level_sd);
  const asked = v.asked_h_ago === null ? "not asked yet" : `asked ${ago(v.asked_h_ago)}`;
  return (
    <li className="border-b border-line">
      <button
        type="button"
        aria-pressed={active}
        onClick={onSelect}
        className={`grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-2 text-left transition-colors ${active ? "bg-indigo-50" : "hover:bg-cloth-50"}`}
      >
        <span className="truncate">
          <span className="text-base font-semibold">{v.name}</span>
          <span lang="hi" className="ml-2 text-sm text-ink-500">
            {v.name_hi}
          </span>
        </span>
        <span className={`row-span-2 text-right text-[28px] font-bold leading-none ${tone.text}`}>
          {Math.floor(v.hours_left)}
          <span className="ml-0.5 text-sm font-semibold">h</span>
        </span>
        <span className="mt-1 flex items-center gap-2">
          <span
            className="relative block h-2 flex-1 rounded-sm bg-water-100"
            role="img"
            aria-label={`Tank about ${Math.round(share(v.level_l))} percent full`}
          >
            <span
              className="absolute inset-y-0 left-0 rounded-sm transition-[width] duration-200"
              style={{ width: `${share(v.level_l)}%`, background: tone.colour }}
            />
            <span
              className="absolute top-1/2 h-px bg-indigo-900"
              style={{ left: `${low}%`, width: `${high - low}%` }}
            >
              <i className="absolute -top-[3px] left-0 h-[7px] w-px bg-indigo-900" />
              <i className="absolute -top-[3px] right-0 h-[7px] w-px bg-indigo-900" />
            </span>
          </span>
          <span className="w-28 shrink-0 text-xs text-ink-500">{asked}</span>
        </span>
        {(active || ASSUMED_PEOPLE.has(v.id)) && (
          <span className="col-span-2 mt-0.5 text-xs text-ink-500">
            {v.people.toLocaleString("en-IN")} people, {ASSUMED_PEOPLE.has(v.id) ? "assumed" : "Census 2011"}
            {active && `. Tankers cover the ${Math.round((1 - v.local_share) * 100)}% that pipes do not (SIMULATED).`}
          </span>
        )}
      </button>
    </li>
  );
}
