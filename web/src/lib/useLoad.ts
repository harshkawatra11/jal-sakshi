"use client";

import { useCallback, useEffect, useState } from "react";
import { recall, remember } from "./keep";

/** Reads something once per tab under its key, and again when asked to retry. `load` must be a stable function. */
export function useLoad<T>(key: string, load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let live = true;
    remember(key, load).then(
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
  }, [key, load, tries]);
  const retry = useCallback(() => {
    setError(null);
    setTries((n) => n + 1);
  }, []);
  return { data: recall<T>(key) ?? data, error, retry };
}
