import { whole } from "./api";
import type { State } from "./types";

/**
 * The storm replay always opens on the same district, so the console paints this copy while the service makes the
 * visitor's own. A service test fails if the copy and the engine ever differ (scripts/capture_opening.py).
 */
let copy: Promise<State> | null = null;
export const opening = () => (copy ??= import("./captured/opening.json").then((m) => whole(m.default as unknown as State)));
