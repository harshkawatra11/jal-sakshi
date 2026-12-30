import { api } from "./api";
import { keep, remember } from "./keep";
import { opening } from "./opening";
import { runScenario, START } from "./scenario";
import type { State } from "./types";

export const loadMap = () => import("@/components/map/MapView");

const quiet = () => {}; // getting ready early may fail; the screen asks again and shows the error itself

/** From the front page: wake the service and bring what the console needs first. */
export function warmConsole() {
  api.health().catch(quiet);
  opening().catch(quiet);
  loadMap().catch(quiet);
}

/** What other screens will ask for, read before they are opened. */
export function warmScreens(sid: string, version: number) {
  loadMap().catch(quiet);
  remember("roads", api.roads).catch(quiet);
  remember("method", api.method).catch(quiet);
  // Only on a district nobody has touched, where the service already knows the answer.
  opening().then((o) => (o.version === version ? runScenario(sid, version, START) : null)).catch(quiet);
}

/** Every village's forecast and the ledger, for the state on screen. */
export async function warmState(sid: string, version: State["version"]) {
  remember(`ledger:${sid}:${version}`, () => api.ledger(sid)).catch(quiet);
  const all = await api.forecasts(sid).catch(() => null);
  all?.villages.forEach((f) => keep(`forecast:${sid}:${f.village_id}:${all.version}`, f));
}
