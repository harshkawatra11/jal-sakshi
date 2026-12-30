"use client";

import { useWords } from "@/lib/useWords";
import { whenIdle } from "@/lib/idle";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, Map as MlMap } from "maplibre-gl";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { renderToStaticMarkup } from "react-dom/server";
import { api } from "@/lib/api";
import { recall, remember } from "@/lib/keep";
import { placeLabels, type Point, type Side } from "@/lib/labels";
import { backAt, soonestDry, urgency, URGENCY } from "@/lib/status";
import { marked } from "@/lib/storm";
import { clock, isoAt } from "@/lib/time";
import type { Leg, PlannedTrip, Proposal, Route, State } from "@/lib/types";
import { Cistern, Truck, WellGlyph } from "./glyphs";
import { StormLayer } from "./StormLayer";

maplibregl.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

const TRUCK_HTML = renderToStaticMarkup(<Truck />);
const TOWN = { lat: 26.9117, lon: 70.9125 };
const SIDE: Record<Side, string> = {
  right: "left-full top-1/2 -translate-y-1/2",
  left: "right-full top-1/2 -translate-y-1/2",
  above: "bottom-full left-1/2 -translate-x-1/2",
  below: "top-full left-1/2 -translate-x-1/2",
};
const COMPASS = ["north", "north east", "east", "south east", "south", "south west", "west", "north west"];

const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };
const lines = (items: { route: Route; on?: boolean; approved?: boolean }[]): GeoJSON.FeatureCollection => ({
  type: "FeatureCollection",
  features: items.map(({ route, on = false, approved = false }) => ({
    type: "Feature",
    properties: { on, approved },
    geometry: { type: "LineString", coordinates: route.path.map(([lat, lon]) => [lon, lat]) },
  })),
});

const byClass = (values: Record<string, number>, other: number) =>
  ["match", ["get", "class"], ...Object.entries(values).flat(), other] as unknown as number;

/** Our own style: no tile server, so the map works on poor wifi. */
const style: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    roads: { type: "geojson", data: EMPTY, attribution: "© OpenStreetMap contributors" },
    trips: { type: "geojson", data: EMPTY },
    lost: { type: "geojson", data: EMPTY },
    fresh: { type: "geojson", data: EMPTY },
  },
  layers: [
    { id: "ground", type: "background", paint: { "background-color": "#f7f8fa" } },
    {
      id: "roads",
      type: "line",
      source: "roads",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": ["match", ["get", "class"], ["trunk", "secondary"], "#b4bccb", "tertiary", "#c8cfdb", "#dde2ea"],
        "line-width": byClass({ trunk: 2.6, secondary: 2, tertiary: 1.5, track: 0.6 }, 0.9),
      },
    },
    {
      id: "trips-open",
      type: "line",
      source: "trips",
      filter: ["all", ["!", ["get", "approved"]], ["!", ["get", "on"]]],
      paint: { "line-color": "#2c4a9e", "line-width": 1.8, "line-dasharray": [2, 2], "line-opacity": 0.75 },
    },
    {
      id: "trips-approved",
      type: "line",
      source: "trips",
      filter: ["all", ["get", "approved"], ["!", ["get", "on"]]],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": "#2c4a9e", "line-width": 2.6 },
    },
    {
      id: "trips-on",
      type: "line",
      source: "trips",
      filter: ["get", "on"],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": "#2c4a9e", "line-width": 4.5 },
    },
    {
      id: "lost",
      type: "line",
      source: "lost",
      paint: { "line-color": "#a62b32", "line-width": 2.5, "line-dasharray": [2, 1.4] },
    },
    {
      id: "fresh",
      type: "line",
      source: "fresh",
      layout: { "line-cap": "round" },
      paint: { "line-color": "#2c4a9e", "line-width": 3 },
    },
  ],
};

/** The map that was last on screen. Making one takes a fifth of a second or more, so the next screen takes it over. */
let spare: { map: MlMap; el: HTMLDivElement } | null = null;

/** Puts a map in `host`, the spare one if there is one. Returns how to take it out again. */
function attach(host: HTMLDivElement, setMap: (m: MlMap | null) => void, setFailed: (why: string) => void) {
  const small = matchMedia("(max-width: 1099px)").matches;
  const kept = spare;
  spare = null;
  const el = kept?.el ?? document.createElement("div");
  if (!kept) el.className = "h-full w-full";
  host.append(el);
  let ready = kept !== null;
  let live = true;
  let m: MlMap;
  try {
    m =
      kept?.map ??
      new maplibregl.Map({
        container: el,
        style,
        center: [70.7, 27.08],
        zoom: 8.6,
        minZoom: 7,
        maxZoom: 13,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        cooperativeGestures: small,
      });
  } catch {
    el.remove();
    queueMicrotask(() => setFailed("This browser cannot draw the map. The lists beside it hold the same data."));
    return () => {};
  }
  const drawRoads = () =>
    remember("roads", api.roads).then(
      (roads) => {
        if (m.getSource("roads")) (m.getSource("roads") as GeoJSONSource).setData(roads);
      },
      () => live && setFailed("Road lines did not load."),
    );
  if (kept) {
    m.cooperativeGestures[small ? "enable" : "disable"]();
    m.resize();
    queueMicrotask(() => live && setMap(m));
    if (!recall("roads")) drawRoads();
  } else {
    m.addControl(new maplibregl.AttributionControl({ compact: false }));
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    m.on("load", () => {
      ready = true;
      setMap(m);
      drawRoads();
    });
  }
  const resize = new ResizeObserver(() => m.resize());
  resize.observe(host);
  return () => {
    live = false;
    resize.disconnect();
    setMap(null);
    el.remove();
    if (ready && !spare) spare = { map: m, el };
    else m.remove();
  };
}

interface Props {
  state: State | null;
  selectedVillage: string | null;
  selectedTrip: string | null;
  previewHour: number | null;
  onlyApproved?: boolean;
  plain?: boolean; // leaves out the wind note
  proposal?: Proposal | null; // a new plan to show: who loses a trip and who supplies them now
  onVillage: (id: string | null) => void;
}

export default function MapView(props: Props) {
  const { w: noun } = useWords();
  const { state, selectedVillage, selectedTrip, previewHour, onlyApproved = false, plain = false, proposal = null, onVillage } = props;
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MlMap | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [sides, setSides] = useState<Map<string, Side>>(new Map());
  const [hovered, setHovered] = useState<string | null>(null);

  useEffect(() => {
    const host = box.current;
    if (!host) return;
    if (spare) return attach(host, setMap, setFailed);
    // The first map starts the graphics card, which can hold the page for a second. The figures are painted before that.
    let detach = () => {};
    const cancel = whenIdle(() => {
      detach = attach(host, setMap, setFailed);
    }, 400);
    return () => {
      cancel();
      detach();
    };
  }, []);

  // Places never move, so markers are made once and only their contents change.
  const placeKey = state
    ? JSON.stringify([
        ...state.villages.map((v) => [v.id, v.lat, v.lon]),
        ...state.wells.map((w) => [`well-${w.id}`, w.lat, w.lon]),
        ["town", TOWN.lat, TOWN.lon],
      ])
    : "";
  const places = useMemo(() => (placeKey ? (JSON.parse(placeKey) as [string, number, number][]) : []), [placeKey]);

  // This component only runs in the browser, so the marker hosts can be made during render.
  const pins = useMemo(() => new Map(places.map(([key]) => [key, document.createElement("div")])), [places]);

  useEffect(() => {
    if (!map || !places.length) return;
    const made = places.map(([key, lat, lon]) =>
      new maplibregl.Marker({ element: pins.get(key)! }).setLngLat([lon, lat]).addTo(map),
    );
    const refit = () => fitAll(map, places, 0);
    refit();
    map.on("resize", refit);
    return () => {
      map.off("resize", refit);
      made.forEach((m) => m.remove());
    };
  }, [map, places, pins]);

  // A replan is drawn as supply lines, because the service sends no road for a trip that is not planned yet.
  const swap = useMemo(() => {
    if (!proposal || !places.length) return null;
    const spot = new Map(places.map(([id, lat, lon]) => [id, [lat, lon] as [number, number]]));
    const line = (l: Leg | null, village: string) => {
      const [a, b] = [l && spot.get(`well-${l.well_id}`), spot.get(village)];
      return a && b ? [a, b] : null;
    };
    const uniq = (rows: ([number, number][] | null)[]) => [...new Map(rows.filter((r) => r !== null).map((r) => [JSON.stringify(r), r])).values()];
    return {
      villages: new Set(proposal.changes.map((c) => c.village_id)),
      wells: new Set(proposal.changes.flatMap((c) => [c.before?.well_id, c.after?.well_id]).map((id) => `well-${id}`)),
      old: uniq(proposal.changes.map((c) => line(c.before, c.village_id))),
      next: uniq(proposal.changes.map((c) => line(c.after, c.village_id))),
    };
  }, [proposal, places]);
  useEffect(() => {
    if (!map) return;
    const asRoutes = (rows: [number, number][][]) => lines(rows.map((path) => ({ route: { path, km: 0, minutes: 0, max_risk: 0 } })));
    (map.getSource("fresh") as GeoJSONSource).setData(swap ? asRoutes(swap.next) : EMPTY);
    (map.getSource("lost") as GeoJSONSource).setData(swap ? asRoutes(swap.old) : EMPTY);
  }, [map, swap]);

  // Names: the picked village, the wells, then the six driest. All of them when zoomed in.
  useEffect(() => {
    if (!map || !state) return;
    const layout = () => {
      const zoomed = map.getZoom() >= 9.8;
      const driest = soonestDry(state.villages).filter((v) => !swap || swap.villages.has(v.id));
      const point = (id: string, lon: number, lat: number, w: number, must: boolean): Point => {
        const p = map.project([lon, lat]);
        return { id, x: p.x, y: p.y, w, h: 20, must };
      };
      const village = (v: State["villages"][number], must: boolean) =>
        point(v.id, v.lon, v.lat, v.name.length * 7 + 40, must);
      const list = [
        ...driest.filter((v) => v.id === selectedVillage).map((v) => village(v, true)),
        ...driest.slice(0, 3).filter((v) => v.id !== selectedVillage).map((v) => village(v, true)),
        ...state.wells.map((w) => point(`well-${w.id}`, w.lon, w.lat, (w.name.length + noun("well").length) * 7 + 30, true)),
        ...driest
          .slice(3)
          .filter((v) => v.id !== selectedVillage)
          .map((v, i) => village(v, i < 3 || zoomed)),
        point("town", TOWN.lon, TOWN.lat, 90, false),
      ];
      const { clientWidth: width, clientHeight: height } = map.getContainer();
      // Names also stay clear of the weather chip, the key and the map credit.
      const wide = width >= 560;
      setSides(
        placeLabels(list, { width, height }, [
          [0, height - (wide ? 34 : 56), wide ? 430 : width, height],
          [0, 0, plain ? 0 : wide ? 530 : width, plain ? 0 : 32],
          [width - 250, height - 24, width, height],
        ]),
      );
    };
    layout();
    map.on("moveend", layout);
    map.on("resize", layout);
    return () => {
      map.off("moveend", layout);
      map.off("resize", layout);
    };
  }, [map, state, selectedVillage, pins, noun, plain, swap]);

  useEffect(() => {
    pins.forEach((el, key) => {
      el.classList.toggle("is-front", key === selectedVillage || key === hovered);
      el.classList.toggle("is-named", sides.has(key));
      // The map sets the opacity of its markers itself, so a filter does the dimming.
      el.style.filter = !swap || swap.villages.has(key) || swap.wells.has(key) || key === "town" ? "" : "opacity(0.3)";
    });
  }, [pins, selectedVillage, hovered, sides, swap]);

  const planned = state?.planned;
  const nowH = state?.now_h ?? 0;
  const first = Math.floor(nowH);
  useEffect(() => {
    if (!map) return;
    const trips = (planned ?? [])
      .filter((t) => !proposal && ((t.arrive_h > nowH && t.arrive_h < nowH + 24 && (t.approved || !onlyApproved)) || t.id === selectedTrip))
      .map((t) => ({ route: t.route, approved: t.approved, on: t.id === selectedTrip }));
    (map.getSource("trips") as GeoJSONSource).setData(lines(trips));
  }, [map, planned, selectedTrip, nowH, onlyApproved, proposal]);

  // Frame the route being looked at, and go back to the district when it is closed.
  const focus = planned?.find((t) => t.id === selectedTrip)?.route ?? null;
  const focusKey = focus ? JSON.stringify(focus.path) : "";
  const wasFocused = useRef(false);
  useEffect(() => {
    if (!map) return;
    const path = focusKey ? (JSON.parse(focusKey) as Route["path"]) : [];
    const duration = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 250;
    if (path.length > 1) {
      const bounds = new maplibregl.LngLatBounds();
      path.forEach(([lat, lon]) => bounds.extend([lon, lat]));
      map.fitBounds(bounds, { padding: 80, maxZoom: 10.5, duration });
      wasFocused.current = true;
    } else if (wasFocused.current) {
      fitAll(map, places, duration);
      wasFocused.current = false;
    }
  }, [map, focusKey, places]);

  // Trucks: approved trips that are on the road now, and the trip being looked at.
  const onRoad = useMemo(
    () =>
      (planned ?? []).filter(
        (t) =>
          t.id === selectedTrip ||
          (t.approved && t.depart_h <= nowH + 0.5 && backAt(t) > nowH),
      ),
    [planned, selectedTrip, nowH],
  );
  useTrucks(map, onRoad);

  const hour = previewHour ?? 0;
  const warned = state ? marked(first + hour, state.warnings) : false;
  const risk = state?.risk_by_hour[hour] ?? 0;
  const wind = state?.wind_dir_by_hour[hour] ?? 225;
  const gust = state?.gust_by_hour[hour];

  return (
    <div className="absolute inset-0">
      <div ref={box} className="h-full w-full" role="region" aria-label="Map of villages, wells, roads and tanker routes" />
      <StormLayer risk={warned ? Math.max(risk, 0.9) : risk} from={wind} />

      {state?.villages.map((v) => {
        const el = pins.get(v.id);
        if (!el) return null;
        const active = v.id === selectedVillage;
        const side = sides.get(v.id) ?? (active || hovered === v.id ? "right" : null);
        const tone = URGENCY[urgency(v.hours_left)];
        return createPortal(
          <button
            type="button"
            tabIndex={-1}
            aria-label={`${v.name} ${Math.floor(v.hours_left)} h, ${tone.label}`}
            onClick={() => onVillage(active ? null : v.id)}
            onMouseEnter={() => setHovered(v.id)}
            onMouseLeave={() => setHovered(null)}
            className="relative grid size-[26px] place-items-center"
          >
            <Cistern v={v} active={active} />
            {side && (
              <span
                className={`absolute whitespace-nowrap rounded-[6px] border bg-white/95 px-1.5 text-note leading-[17px] ${SIDE[side]} ${active ? "border-indigo-600" : "border-line"}`}
              >
                <b className="font-medium">{v.name}</b> <span className={`font-medium ${tone.text}`}>{Math.floor(v.hours_left)} h</span>
              </span>
            )}
          </button>,
          el,
          v.id,
        );
      })}
      {state?.wells.map((w) => {
        const el = pins.get(`well-${w.id}`);
        const side = sides.get(`well-${w.id}`);
        return el
          ? createPortal(
              <span className="relative block size-5" title={`${w.name} tubewell${w.power ? "" : ", no power"}`}>
                <WellGlyph w={w} />
                {side && (
                  <span
                    className={`absolute whitespace-nowrap rounded-[6px] px-1.5 text-note font-medium leading-[18px] text-white ${w.power ? "bg-indigo-900" : "bg-madder-600"} ${SIDE[side]}`}
                  >
                    {w.name} {w.power ? noun("well") : "no power"}
                  </span>
                )}
              </span>,
              el,
              w.id,
            )
          : null;
      })}
      {pins.get("town") &&
        createPortal(
          <span className="relative block size-2.5 rounded-full border-2 border-ink-500 bg-white">
            {sides.has("town") && (
              <span
                className={`absolute whitespace-nowrap text-note text-ink-500 ${SIDE[sides.get("town")!]}`}
              >
                Jaisalmer
              </span>
            )}
          </span>,
          pins.get("town")!,
        )}

      {state && (
        <div className="pointer-events-none absolute inset-2 z-[4] flex flex-col items-start justify-between gap-1 text-note max-xl:bottom-7">
          <p className={`${plain ? "invisible" : ""} rounded-[6px] border border-line bg-white/95 px-2 py-0.5`}>
            <b className="font-medium">
              {previewHour === null ? "Now" : clock(isoAt(state.day0, first + hour))}:{" "}
              {warned ? "marked storm warning" : `storm risk ${risk.toFixed(2)} (MODEL)`}
            </b>
            {gust !== undefined && `, gusts ${Math.round(gust)} km/h from ${COMPASS[Math.round(wind / 45) % 8]}`}
            {previewHour === null && state.storm && (
              <span className="text-ink-500">. Dust reported today: {Math.round(state.storm.chance * 100)}% chance</span>
            )}
          </p>
          <ul className="hidden flex-wrap items-center gap-x-3 rounded-[6px] border border-line bg-white/95 px-2 py-0.5 text-ink-500 sm:flex">
            {[
              ["size-3 rounded-full border-2 border-madder-600", "under 24 h"],
              ["size-3 rounded-full border-2 border-stone-400", "under 72 h"],
              ["size-3 rounded-full border-2 border-water-600", "stocked"],
              ["w-4 border-t-2 border-dashed border-indigo-600", "planned, next 24 h"],
              ["w-4 border-t-[3px] border-indigo-600", "approved"],
            ].map(([mark, label]) => (
              <li key={label} className="flex items-center gap-1">
                <i className={mark} />
                {label}
              </li>
            ))}
          </ul>
        </div>
      )}
      {failed && (
        <p role="alert" className="absolute inset-x-3 top-12 z-10 rounded-md border border-line bg-white p-3 text-sm">
          {failed}
        </p>
      )}
    </div>
  );
}

function fitAll(m: MlMap, places: [string, number, number][], duration: number) {
  if (!places.length) return;
  const bounds = new maplibregl.LngLatBounds();
  places.forEach(([, lat, lon]) => bounds.extend([lon, lat]));
  const { clientWidth: w, clientHeight: h } = m.getContainer();
  const side = Math.min(56, w * 0.09);
  m.fitBounds(bounds, { padding: { top: 42, bottom: Math.min(48, h * 0.2), left: side, right: side }, duration });
}

/** Point and heading at a share of the way along a route. */
function along(path: Route["path"], share: number) {
  const at = share * (path.length - 1);
  const i = Math.min(path.length - 2, Math.floor(at));
  const [a, b] = [path[i], path[i + 1]];
  const f = at - i;
  const east = (b[1] - a[1]) * Math.cos((a[0] * Math.PI) / 180);
  return {
    lngLat: [a[1] + (b[1] - a[1]) * f, a[0] + (b[0] - a[0]) * f] as [number, number],
    heading: (Math.atan2(east, b[0] - a[0]) * 180) / Math.PI,
  };
}

function useTrucks(map: MlMap | null, trips: PlannedTrip[]) {
  useEffect(() => {
    if (!map) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const moving = trips
      .filter((t) => t.route.path.length > 1)
      .map((t, i) => {
        const el = document.createElement("div");
        el.innerHTML = TRUCK_HTML;
        const marker = new maplibregl.Marker({ element: el, rotationAlignment: "map" });
        const place = (share: number) => {
          const p = along(t.route.path, share);
          marker.setLngLat(p.lngLat).setRotation(p.heading);
        };
        place(0.5);
        marker.addTo(map);
        return { place, marker, offset: (i * 0.137) % 1 };
      });
    let frame = 0;
    const run = (now: number) => {
      // A preview of the run, not live tracking: one pass along the road every 12 seconds.
      moving.forEach((x) => x.place((now / 12_000 + x.offset) % 1));
      frame = requestAnimationFrame(run);
    };
    if (!still && moving.length) frame = requestAnimationFrame(run);
    return () => {
      cancelAnimationFrame(frame);
      moving.forEach((x) => x.marker.remove());
    };
  }, [map, trips]);
}
