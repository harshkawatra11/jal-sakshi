import type { Warning } from "./types";

/** Above this hourly risk unpaved roads count as closed (the service's CLOSE_AT). */
export const CLOSE_AT = 0.6;

export const marked = (h: number, warnings: Warning[]) => warnings.some((w) => h >= w.from_h && h < w.to_h);
