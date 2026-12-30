/** The whole loop as one cut through the desert: tank, forecast, well, office, road, village. Six parts, one above each step. */

const W = 1440;
const H = 270;
const ground = (x: number) => 150 + 9 * Math.sin(x / 165) + 5 * Math.sin(x / 74 + 1.2);
const line = (f: (x: number) => number, from = 0, to = W, step = 24) => {
  const out: string[] = [];
  for (let x = from; x <= to; x += step) out.push(`${x.toFixed(0)} ${f(x).toFixed(1)}`);
  return `M${out.join("L")}`;
};
// The ground runs past both ends, so a wide and short window shows more desert and never cuts the top off.
const PAST = 720;
const fill = (f: (x: number) => number) => `${line(f, -PAST, W + PAST)}L${W + PAST} ${H}L${-PAST} ${H}Z`;
const at = (x: number) => (ground(x) - 1).toFixed(1);
const ROAD = line((x) => ground(x) - 1, 648, 1248);
const ROUND = `C1040 ${(ground(1040) - 58).toFixed(1)} 1128 ${(ground(1128) - 58).toFixed(1)} 1152 ${at(1152)}`;
// What the tanker drives: the road, then the way round, then the road again.
const DRIVE = `${line((x) => ground(x) - 1, 648, 1008)}${ROUND}${line((x) => ground(x) - 1, 1152, 1248).replace("M", "L")}`;

function Hut({ x, s = 1 }: { x: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${(ground(x) + 3).toFixed(1)}) scale(${s})`}>
      <path d="M-17 0v-17h34v17z" fill="#fff" stroke="#b98a4a" strokeWidth={1.2} />
      <path d="M-23-15 0-38l23 23c-14 4-32 4-46 0z" fill="#c08a3e" />
      <path d="M-4.500 0v-11h9v11z" fill="#75500e" />
      <path d="M-15-5h7M8-5h7" stroke="#a62b32" strokeWidth={1.6} />
    </g>
  );
}

/** A khejri, the tree of this desert. */
function Tree({ x, s = 1 }: { x: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${(ground(x) + 3).toFixed(1)}) scale(${s})`}>
      <path d="M0 0c1-10-2-14 0-24M0-14l8-9M0-17l-8-7" stroke="#75500e" strokeWidth={2} fill="none" strokeLinecap="round" />
      <path d="M-19-25c0-8 8-11 12-10 3-6 14-6 16 1 7-1 11 5 9 10-8 3-28 3-37-1z" fill="#7f9a6c" />
    </g>
  );
}

/** A tanka: the covered cistern under the sand that holds a village's water. */
function Tanka({ x, level, low = false }: { x: number; level: number; low?: boolean }) {
  const y = ground(x) + 2;
  const deep = 74;
  const top = y + deep * (1 - level);
  return (
    <g>
      <rect x={x - 42} y={y} width={84} height={deep} rx={5} fill="#fff" />
      <path d={`M${x - 39} ${top.toFixed(1)}h78v${(y + deep - top - 5).toFixed(1)}a3 3 0 0 1-3 3h-72a3 3 0 0 1-3-3z`} fill="#0f7c86" />
      <rect x={x - 42} y={y} width={84} height={deep} rx={5} fill="none" stroke="#596378" strokeWidth={2.5} />
      <path d={`M${x - 46} ${y}c10-15 82-15 92 0z`} fill={low ? "#a62b32" : "#0f7c86"} />
      <rect x={x - 7} y={y - 17} width={14} height={7} rx={2} fill="#182036" />
      <line x1={x - 42} x2={x + 42} y1={y + deep * 0.55} y2={y + deep * 0.55} stroke="#182036" strokeDasharray="4 3" />
    </g>
  );
}

export function Tanker() {
  return (
    <g>
      <rect x={-23} y={-19} width={31} height={13} rx={6} fill="#2c4a9e" />
      <path d="M-14-19v13M-4-19v13" stroke="#fff" strokeOpacity={0.5} />
      <path d="M10-17h7l6 6v7H10z" fill="#182036" />
      <path d="M12-15h4l3.500 4H12z" fill="#d3dcf2" />
      <rect x={-23} y={-6} width={46} height={2.500} fill="#182036" />
      <circle cx={-14} cy={-3} r={3.600} fill="#182036" stroke="#fff" strokeWidth={1.2} />
      <circle cx={15} cy={-3} r={3.600} fill="#182036" stroke="#fff" strokeWidth={1.2} />
    </g>
  );
}

const small = { fontSize: 13, fontWeight: 500 } as const;

export function Scene() {
  const well = ground(600);
  const desk = ground(840);
  const last = ground(1320);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax meet" role="img" aria-label="A cut through the desert near Jaisalmer. A village tank under the sand runs low, a forecast sees it, a tubewell fills a tanker, an engineer approves, the tanker goes round a closed road, and the village says on the phone that the water came." className="block size-full min-w-[960px] shrink-0 overflow-visible">
      <circle cx={214} cy={44} r={19} fill="#d9a441" />
      <path d={fill((x) => ground(x) - 26 - 14 * Math.sin(x / 120 + 2))} fill="#f8edd3" />
      <path d={fill((x) => ground(x) - 9 - 9 * Math.sin(x / 95 + 4))} fill="#f3e0b8" />
      <path d={fill(ground)} fill="#e8cb8c" />
      <path d={fill((x) => 226 + 5 * Math.sin(x / 140))} fill="#d6b06a" />
      {/* The water under the wells, with the limit that keeps it there. */}
      <path d="M478 252c30-12 220-14 252 0 6 8 6 18 6 18H470s2-12 8-18z" fill="#0f7c86" />

      <Hut x={40} s={0.95} />
      <Tree x={226} s={0.9} />
      <Tanka x={120} level={0.24} low />
      <text x={170} y={ground(120) + 47} {...small} fill="#75500e">
        a day of reserve
      </text>

      {/* What the forecast sees: the level falling through the reserve. */}
      <path d="M276 32C330 44 380 74 452 92L452 118C380 104 330 66 276 32Z" fill="#cde6e8" />
      <path d="M276 32C330 52 380 88 452 104" fill="none" stroke="#0f7c86" strokeWidth={3} strokeLinecap="round" />
      <path d="M276 86H460" stroke="#a62b32" strokeWidth={1.500} strokeDasharray="5 4" />
      <circle cx={387} cy={86} r={5} fill="#a62b32" stroke="#fff" strokeWidth={2} />
      <text x={396} y={78} {...small} fill="#a62b32">
        19 h
      </text>
      <Hut x={330} s={0.7} />
      <Tree x={402} s={0.7} />

      {/* The tubewell. */}
      <rect x={597} y={well} width={6} height={262 - well} fill="#596378" />
      <path d={`M578 ${well + 2}l18-46h8l18 46`} fill="none" stroke="#182036" strokeWidth={2.500} />
      <path d={`M585 ${well - 16}h30M590 ${well - 30}h20`} stroke="#182036" strokeWidth={1.600} />
      <rect x={548} y={well - 18} width={26} height={21} fill="#fff" stroke="#596378" strokeWidth={1.500} />
      <path d={`M544 ${well - 18}h34l-5-7h-24z`} fill="#2c4a9e" />
      <path d={`M604 ${well - 36}h34v10`} fill="none" stroke="#0f7c86" strokeWidth={3} />
      <path d="M560 236h80" stroke="#182036" strokeWidth={1.500} strokeDasharray="5 4" />
      <text x={646} y={240} {...small} fill="#75500e">
        daily limit
      </text>

      {/* The road, with a storm across one part of it and a way round. */}
      <path d={ROAD} fill="none" stroke="#fff" strokeWidth={6} />
      <path d={ROAD} fill="none" stroke="#596378" strokeWidth={2.500} />
      <path d={`M1008 ${at(1008)}${ROUND}`} fill="none" stroke="#2c4a9e" strokeWidth={3} strokeDasharray="7 5" />
      <g stroke="#c08a3e" fill="none" strokeWidth={3} strokeLinecap="round">
        <path d="M1034 84c14-10 28 8 44 0s28 6 46-2" />
        <path d="M1044 66c12-8 24 7 38 0s22 5 36-2" opacity={0.75} />
        <path d="M1056 49c10-6 18 5 28 0s16 4 24-1" opacity={0.5} />
      </g>
      <g transform={`translate(1080 ${(ground(1080) - 1).toFixed(1)})`}>
        <circle r={10} fill="#a62b32" stroke="#fff" strokeWidth={2} />
        <path d="M-4-4l8 8M4-4l-8 8" stroke="#fff" strokeWidth={2.200} strokeLinecap="round" />
      </g>

      {/* The office. */}
      <g transform={`translate(840 ${(desk + 2).toFixed(1)})`}>
        <path d="M-44 0v-44h88V0z" fill="#fff" stroke="#596378" strokeWidth={1.500} />
        <path d="M-49-44h98v-6h-98z" fill="#223b82" />
        <rect x={-32} y={-36} width={40} height={25} rx={3} fill="#182036" />
        <path d="M-22-24l7 7 13-14" fill="none" stroke="#8fd0d6" strokeWidth={3.500} strokeLinecap="round" strokeLinejoin="round" />
        <path d="M18 0v-27h15V0z" fill="#d3dcf2" stroke="#596378" />
        <path d="M34-50v-32" stroke="#596378" strokeWidth={1.500} />
        <path d="M34-82h17l-5 5.500 5 5.500H34z" fill="#a62b32" />
      </g>

      <g className="drive" style={{ offsetPath: `path("${DRIVE}")` }}>
        <Tanker />
      </g>

      <Hut x={1400} />
      <Tree x={1262} s={0.85} />
      <Tanka x={1320} level={0.82} />
      <g transform={`translate(1318 ${(last - 112).toFixed(1)})`}>
        <path d="M-62 0h124a9 9 0 0 1 9 9v32a9 9 0 0 1-9 9H12L0 62-3 50h-59a9 9 0 0 1-9-9V9a9 9 0 0 1 9-9z" fill="#fff" stroke="#c6cdd9" strokeWidth={1.500} />
        <path d="M-56 16c-2 10 8 22 18 21l4-6-7-5-4 3c-3-2-5-5-6-8l4-3-3-8z" fill="#0f7c86" />
        <text x={-22} y={23} fontSize={15} fontWeight={600} fill="#182036" lang="hi">
          पानी आ गया
        </text>
        <text x={-22} y={40} fontSize={13} fill="#596378">
          Water came
        </text>
      </g>
    </svg>
  );
}
