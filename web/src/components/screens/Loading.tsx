/** Empty frames in the shape of the screen, while the district is made. */
export function Loading({ kind, blocks = 3 }: { kind: string; blocks?: number }) {
  return (
    <div role="status" aria-label="Opening the district" className={`screen ${kind}`}>
      {Array.from({ length: blocks }, (_, i) => (
        <div key={i} className="panel animate-pulse rounded-md border border-line bg-white" />
      ))}
    </div>
  );
}
