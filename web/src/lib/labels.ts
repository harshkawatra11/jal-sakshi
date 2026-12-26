// Greedy label placement, in screen pixels, so map names never sit on top of each other.
export type Side = "right" | "left" | "above" | "below";
export interface Point {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  must: boolean;
}
export type Box = [number, number, number, number]; // left, top, right, bottom

const hit = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

function box(p: Point, side: Side, gap: number): Box {
  if (side === "right") return [p.x + gap, p.y - p.h / 2, p.x + gap + p.w, p.y + p.h / 2];
  if (side === "left") return [p.x - gap - p.w, p.y - p.h / 2, p.x - gap, p.y + p.h / 2];
  if (side === "above") return [p.x - p.w / 2, p.y - gap - p.h, p.x + p.w / 2, p.y - gap];
  return [p.x - p.w / 2, p.y + gap, p.x + p.w / 2, p.y + gap + p.h];
}

/**
 * `points` come in priority order. A label never covers another label or a blocked area. It also keeps
 * off other markers, except that a `must` label may cover one rather than go missing.
 */
export function placeLabels(
  points: Point[],
  size: { width: number; height: number },
  blocked: Box[] = [],
  radius = 11,
): Map<string, Side> {
  const dots = points.map((p): Box => [p.x - radius, p.y - radius, p.x + radius, p.y + radius]);
  const labels: Box[] = [...blocked];
  const out = new Map<string, Side>();
  const fits = (b: Box, avoid: Box[]) =>
    b[0] >= 0 && b[1] >= 0 && b[2] <= size.width && b[3] <= size.height && !avoid.some((t) => hit(t, b));
  for (const p of points) {
    if (!p.must) continue;
    for (const avoid of [[...labels, ...dots], labels]) {
      const side = (["right", "left", "above", "below"] as const).find((s) => fits(box(p, s, radius + 2), avoid));
      if (!side) continue;
      labels.push(box(p, side, radius + 2));
      out.set(p.id, side);
      break;
    }
  }
  return out;
}
