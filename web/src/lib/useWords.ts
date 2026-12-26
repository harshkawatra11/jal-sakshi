"use client";

import { useCallback, useSyncExternalStore } from "react";
import { word, type Word } from "./words";

const KEY = "jal-sakshi-arrakis";
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const read = () => localStorage.getItem(KEY) === "1";

/** Off by default and remembered on this device. */
export function useWords() {
  const arrakis = useSyncExternalStore(subscribe, read, () => false);
  const toggle = useCallback(() => {
    localStorage.setItem(KEY, read() ? "0" : "1");
    listeners.forEach((l) => l());
  }, []);
  const w = useCallback((key: Word, capital = false) => word(key, arrakis, capital), [arrakis]);
  return { arrakis, toggle, w };
}
