"use client";

import { useEffect } from "react";
import { whenIdle } from "@/lib/idle";
import { warmConsole } from "@/lib/warm";

/** Nothing to see: it gets the console ready while the visitor reads. */
export function Warm() {
  useEffect(() => whenIdle(warmConsole), []);
  return null;
}
