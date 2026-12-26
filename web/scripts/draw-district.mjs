// Draws the district once from the service's real data, for the landing page and the lab maps.
// Run after the data changes: node scripts/draw-district.mjs
import { readFileSync, writeFileSync } from "node:fs";

const read = (name) => JSON.parse(readFileSync(new URL(`../../backend/data/${name}`, import.meta.url), "utf8"));
const places = read("places.json");
const { edges } = read("roads.json");

const points = [...places.villages, ...places.wells, places.office];
const lats = points.map((p) => p.lat);
const lons = points.map((p) => p.lon);
const [south, north, west, east] = [Math.min(...lats), Math.max(...lats), Math.min(...lons), Math.max(...lons)];
const kx = Math.cos((((south + north) / 2) * Math.PI) / 180);
const WIDTH = 1000;
const PAD = 40;
const scale = (WIDTH - 2 * PAD) / ((east - west) * kx);
const height = Math.round((north - south) * scale + 2 * PAD);
const x = (lon) => Math.round((PAD + (lon - west) * kx * scale) * 10) / 10;
const y = (lat) => Math.round((PAD + (north - lat) * scale) * 10) / 10;

const inside = ([lat, lon]) => lat > south - 0.05 && lat < north + 0.05 && lon > west - 0.05 && lon < east + 0.05;
const line = (shape) => shape.map(([lat, lon], i) => `${i ? "L" : "M"}${x(lon)} ${y(lat)}`).join("");
const main = new Set(["trunk", "primary", "secondary", "tertiary"]);
const draw = (keep) => edges.filter((e) => keep(e[3]) && e[4].some(inside)).map((e) => line(e[4])).join("");

// The shortest road from Baramsar to Lanela, for the one tanker that moves on the landing page.
const near = (place) => {
  let best = [null, Infinity];
  for (const [a, b, , , shape] of edges) {
    for (const [node, [lat, lon]] of [[a, shape[0]], [b, shape.at(-1)]]) {
      const d = (lat - place.lat) ** 2 + (lon - place.lon) ** 2;
      if (d < best[1]) best = [node, d];
    }
  }
  return best[0];
};
const route = (from, to) => {
  const next = new Map();
  for (const [a, b, , , shape] of edges) {
    const length = shape.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - shape[i][0], p[1] - shape[i][1]), 0);
    (next.get(a) ?? next.set(a, []).get(a)).push([b, length, shape]);
    (next.get(b) ?? next.set(b, []).get(b)).push([a, length, [...shape].reverse()]);
  }
  const best = new Map([[from, 0]]);
  const came = new Map();
  const open = new Set([from]);
  while (open.size) {
    let here;
    for (const n of open) if (here === undefined || best.get(n) < best.get(here)) here = n;
    open.delete(here);
    if (here === to) break;
    for (const [n, length, shape] of next.get(here) ?? []) {
      const d = best.get(here) + length;
      if (d < (best.get(n) ?? Infinity)) {
        best.set(n, d);
        came.set(n, [here, shape]);
        open.add(n);
      }
    }
  }
  const path = [];
  for (let n = to; came.has(n); n = came.get(n)[0]) path.unshift(...came.get(n)[1]);
  return path;
};
const well = places.wells.find((w) => w.id === "biramsar");
const village = places.villages.find((v) => v.id === "lanela");
const trip = line(route(near(well), near(village)));

const label = (p, text, colour) =>
  `<text x="${x(p.lon) + 14}" y="${y(p.lat) + 6}" font-size="34" font-weight="700" fill="${colour}" stroke="#f6f7f9" stroke-width="8" paint-order="stroke">${text}</text>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${height}" font-family="sans-serif">
<style>.still{display:none}@media (prefers-reduced-motion:reduce){.moving{display:none}.still{display:inline}}</style>
<rect width="${WIDTH}" height="${height}" fill="#f6f7f9"/>
<path d="${draw((c) => c === "track" || c === "unclassified")}" fill="none" stroke="#dde1e8" stroke-width="1"/>
<path d="${draw((c) => main.has(c))}" fill="none" stroke="#aab1c0" stroke-width="2"/>
<path d="${trip}" fill="none" stroke="#2b4a9b" stroke-width="4" stroke-dasharray="10 7"/>
${places.villages.map((v) => `<circle cx="${x(v.lon)}" cy="${y(v.lat)}" r="9" fill="#0f7c86" stroke="${v.id === "lanela" ? "#a62b32" : "#d9a441"}" stroke-width="4"/>`).join("")}
${places.wells.map((w) => `<rect x="${x(w.lon) - 9}" y="${y(w.lat) - 9}" width="18" height="18" rx="3" fill="#141e3c"/>`).join("")}
${label(village, "Lanela", "#a62b32")}${label(well, "Baramsar", "#141e3c")}
<g class="moving"><g><rect x="-16" y="-8" width="22" height="16" rx="7" fill="#2b4a9b" stroke="#fff" stroke-width="2"/><rect x="7" y="-6" width="9" height="12" rx="2" fill="#141e3c"/>
<animateMotion dur="9s" repeatCount="indefinite" rotate="auto" path="${trip}"/></g></g>
<circle class="still" cx="${x(village.lon)}" cy="${y(village.lat) + 22}" r="7" fill="#2b4a9b"/>
</svg>
`;
writeFileSync(new URL("../public/district.svg", import.meta.url), svg);

const at = (p) => ({ id: p.id, name: p.name, x: x(p.lon), y: y(p.lat) });
writeFileSync(
  new URL("../src/lib/district.json", import.meta.url),
  `${JSON.stringify({ width: WIDTH, height, roads: draw((c) => main.has(c)), villages: places.villages.map(at), wells: places.wells.map(at) })}\n`,
);
console.log(`district ${WIDTH}x${height}, trip path ${trip.length} chars`);
