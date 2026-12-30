import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { PUBLISHED } from "./published";

test("the home page shows what the evaluation file says", () => {
  const h = JSON.parse(readFileSync("../backend/data/eval.json", "utf8")).headline;
  const dry = h.village_days_dry;
  expect(PUBLISHED).toEqual({
    villageDays: h.village_days_out_of,
    dry: { rota: Math.round(dry.rota.mean), planner: Math.round(dry.planner_no_calls.mean), jalSakshi: Math.round(dry.jal_sakshi.mean) },
    flagged: { paper: Math.round(100 * h.recall_by_stage.paper.recall), all: Math.round(100 * h.recall_by_stage.village_call.recall) },
  });
});
