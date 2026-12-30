import district from "@/lib/district.json";
import type { LabDay } from "@/lib/types";

/** One day of a run: each village filled to its level, crossed out when it went dry. */
export function DistrictMap({ day, label }: { day: LabDay; label: string }) {
  const byId = new Map(day.villages.map((v) => [v.id, v]));
  const dry = day.villages.filter((v) => v.dry).length;
  const clip = `${label.replace(/\W/g, "")}-`;
  return (
    <svg
      viewBox={`0 0 ${district.width} ${district.height}`}
      role="img"
      aria-label={`${label}, day ${day.day + 1}: ${dry} villages dry${day.storm ? ", storm day" : ""}`}
      className={`block w-full rounded-md transition-colors duration-200 ${day.storm ? "bg-stone-50" : ""}`}
    >
      <path d={district.roads} fill="none" stroke="#d5dae4" strokeWidth={3} />
      {district.wells.map((w) => (
        <rect key={w.id} x={w.x - 11} y={w.y - 11} width={22} height={22} rx={4} fill="#182036" />
      ))}
      {district.villages.map((place) => {
        const v = byId.get(place.id);
        if (!v) return null;
        return v.dry ? (
          <g key={place.id}>
            <circle cx={place.x} cy={place.y} r={34} fill="#a62b32" />
            <path
              d={`M${place.x - 14} ${place.y - 14}l28 28M${place.x + 14} ${place.y - 14}l-28 28`}
              stroke="#ffffff"
              strokeWidth={8}
            />
          </g>
        ) : (
          <g key={place.id}>
            <clipPath id={clip + place.id}>
              <rect x={place.x - 28} y={place.y + 28 - 56 * v.level} width={56} height={56 * v.level} />
            </clipPath>
            <circle cx={place.x} cy={place.y} r={28} fill="#ffffff" />
            <circle cx={place.x} cy={place.y} r={28} fill="#0f7c86" clipPath={`url(#${clip + place.id})`} />
            <circle cx={place.x} cy={place.y} r={28} fill="none" stroke="#596378" strokeWidth={4} />
          </g>
        );
      })}
    </svg>
  );
}
