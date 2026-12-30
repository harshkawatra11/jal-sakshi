import { api, ApiError } from "./api";
import { remember } from "./keep";
import type { Scenario, SimRun } from "./types";

export const START: Scenario = { well_id: "biramsar", well_left: 0.4, tankers_out: 0, closed_village: null, surge: 0 };

/** One test on a copy of the district as it stands. The same test on the same state is read back, not run again. */
export const runScenario = (sid: string, version: number, scenario: Scenario): Promise<SimRun> =>
  remember(`run:${sid}:${version}:${JSON.stringify(scenario)}`, async () => {
    // The service runs one test at a time for each district, so a second one waits for the first.
    const start = async (tries = 40): Promise<{ runId: string }> => {
      try {
        return await api.simulate(sid, scenario);
      } catch (e) {
        if (!(e instanceof ApiError && e.code === "busy" && tries > 0)) throw e;
        await new Promise((r) => setTimeout(r, 400));
        return start(tries - 1);
      }
    };
    const { runId } = await start();
    let now = await api.simulation(sid, runId);
    while (now.status === "queued" || now.status === "running") {
      await new Promise((r) => setTimeout(r, 350));
      now = await api.simulation(sid, runId);
    }
    if (now.status === "failed") throw new Error("The simulation stopped. Try again.");
    return now;
  });
