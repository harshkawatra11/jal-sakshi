/** Where the pointer is inside an SVG, in the SVG's own pixels, also when the page is drawn larger. */
export function localX(e: React.PointerEvent<SVGSVGElement>): number {
  const box = e.currentTarget.getBoundingClientRect();
  return ((e.clientX - box.left) * e.currentTarget.width.baseVal.value) / Math.max(1, box.width);
}
