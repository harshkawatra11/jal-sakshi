"use client";

import { useEffect, useState } from "react";
import { api } from "./api";
import { recall, remember } from "./keep";
import type { VillageForecast } from "./types";

/** The 72 hour forecast of one village, read again whenever the district moves. */
export function useForecast(sid: string | null, village: string | null, version: number | undefined) {
  const [data, setData] = useState<VillageForecast | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = `forecast:${sid}:${village}:${version}`;
  useEffect(() => {
    if (!sid || !village) return;
    let live = true;
    remember(key, () => api.forecast(sid, village)).then(
      (d) => {
        if (!live) return;
        setData(d);
        setError(null);
      },
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [sid, village, key]);
  // One that is already here is drawn at once; a village seen before keeps its last forecast while the new one comes.
  return { data: recall<VillageForecast>(key) ?? (data?.village_id === village ? data : null), error };
}
