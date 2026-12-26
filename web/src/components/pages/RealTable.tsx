import { Tag } from "@/components/DocPage";
import { REAL, SIMULATED } from "@/lib/status-real";

export function RealTable() {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {(
        [
          ["REAL", REAL],
          ["SIMULATED", SIMULATED],
        ] as const
      ).map(([kind, rows]) => (
        <div key={kind} className="rounded-md border border-line bg-white">
          <h3 className="border-b border-line px-4 py-2">
            <Tag kind={kind} />
          </h3>
          <ul>
            {rows.map((r) => (
              <li key={r} className="border-b border-line px-4 py-2 text-sm last:border-0">
                {r}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
