"use client";

import { useEffect, useState } from "react";
import { api } from "./api";
import type { VillageForecast } from "./types";

/** The 72 hour forecast of one village, read again whenever the district moves. */
export function useForecast(sid: string | null, village: string | null, version: number | undefined) {
  const [data, setData] = useState<VillageForecast | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!sid || !village) return;
    let live = true;
    api.forecast(sid, village).then(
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
  }, [sid, village, version]);
  return { data: data?.village_id === village ? data : null, error };
}
