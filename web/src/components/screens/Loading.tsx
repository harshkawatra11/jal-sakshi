/** The shape of the screen in grey, while the district is made. */
export function Loading({ kind, areas = ["", "", ""] }: { kind: string; areas?: string[] }) {
  return (
    <div role="status" aria-label="Opening the district" className={`screen ${kind}`}>
      {areas.map((a, i) => (
        <div key={i} aria-hidden="true" className={`panel gap-3 p-4 ${a}`}>
          <span className="bone h-4 w-3/5 shrink-0" />
          <span className="bone h-3 w-2/5 shrink-0" />
          <span className="bone min-h-0 flex-1 opacity-60" />
        </div>
      ))}
    </div>
  );
}
