import type { Picture } from "@/lib/call";

// Drawn for someone who does not read: each answer is told apart by shape, not by colour alone.
const INDIGO = "#141e3c";
const BLUE = "#2b4a9b";
const WATER = "#0f7c86";
const MADDER = "#a62b32";
const OCHRE = "#d9a441";

function Tanker() {
  return (
    <>
      <rect x={4} y={16} width={36} height={22} rx={10} fill={BLUE} />
      <path d="M16 16v22M28 16v22" stroke="#ffffff" strokeOpacity={0.55} strokeWidth={2} />
      <path d="M42 22h11l7 9v10H42z" fill={INDIGO} />
      <path d="M46 25h6l4 6H46z" fill="#ffffff" />
      <rect x={4} y={38} width={56} height={4} rx={2} fill={INDIGO} />
      <circle cx={15} cy={45} r={6} fill={INDIGO} stroke="#ffffff" strokeWidth={2} />
      <circle cx={49} cy={45} r={6} fill={INDIGO} stroke="#ffffff" strokeWidth={2} />
    </>
  );
}

function Tank({ level }: { level: number }) {
  const h = 40 * level;
  return (
    <>
      <rect x={14} y={52 - h} width={36} height={h} fill={WATER} />
      <path d="M12 8v44a4 4 0 0 0 4 4h32a4 4 0 0 0 4-4V8" fill="none" stroke={INDIGO} strokeWidth={4} strokeLinecap="round" />
    </>
  );
}

const DROP = "M32 6c10 14 18 23 18 32a18 18 0 0 1-36 0c0-9 8-18 18-32z";

export function Sign({ name }: { name: Picture }) {
  return (
    <svg width={64} height={64} viewBox="0 0 64 64" aria-hidden="true" className="shrink-0">
      {name === "came" && <Tanker />}
      {name === "missed" && (
        <>
          <g opacity={0.3}>
            <Tanker />
          </g>
          <path d="M12 8l40 48M52 8L12 56" stroke={MADDER} strokeWidth={7} strokeLinecap="round" />
        </>
      )}
      {name === "full" && <Tank level={1} />}
      {name === "half" && <Tank level={0.5} />}
      {name === "little" && <Tank level={0.14} />}
      {name === "clean" && (
        <>
          <path d={DROP} fill={WATER} />
          <path d="M23 39a10 10 0 0 0 8 10" fill="none" stroke="#ffffff" strokeWidth={4} strokeLinecap="round" />
        </>
      )}
      {name === "dirty" && (
        <>
          <path d={DROP} fill={OCHRE} />
          <g fill={INDIGO}>
            <circle cx={26} cy={34} r={4} />
            <circle cx={39} cy={40} r={5} />
            <circle cx={28} cy={48} r={3} />
          </g>
        </>
      )}
      {name === "right" && <path d="M10 34l15 15 29-33" fill="none" stroke={WATER} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" />}
      {name === "wrong" && <path d="M14 14l36 36M50 14L14 50" stroke={MADDER} strokeWidth={9} strokeLinecap="round" />}
    </svg>
  );
}
