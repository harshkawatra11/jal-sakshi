"use client";

import { useCallback, useEffect, useState } from "react";

/** Reads something once, and again when asked to retry. `load` must be a stable function. */
export function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let live = true;
    load().then(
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
  }, [load, tries]);
  const retry = useCallback(() => {
    setError(null);
    setTries((n) => n + 1);
  }, []);
  return { data, error, retry };
}
