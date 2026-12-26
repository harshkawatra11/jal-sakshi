import { describe, expect, it } from "vitest";
import { byTrouble, shownAs, tally } from "./status";
import type { Check } from "./types";
import { word, WORDS } from "./words";

describe("Arrakis names", () => {
  it("gives every noun two words and capitalises on request", () => {
    for (const pair of Object.values(WORDS)) expect(pair).toHaveLength(2);
    expect(word("village", false)).toBe("village");
    expect(word("village", true, true)).toBe("Sietch");
    expect(word("ledger", true)).toBe("water debt");
  });
});

describe("check display", () => {
  const check = (code: string, result: Check["result"]): Check => ({ code, result, label: code, detail: "" });
  it("shows a failed well total as a note, never as a failure", () => {
    expect(shownAs(check("C5", "fail"))).toBe("note");
    expect(shownAs(check("C7", "fail"))).toBe("fail");
    expect(tally([check("C5", "fail"), check("C7", "pass")])).toEqual({ pass: 1, fail: 0, note: 1, unknown: 0 });
  });
  it("puts the note after real failures", () => {
    expect(byTrouble([check("C5", "fail"), check("C1", "fail")]).map((c) => c.code)).toEqual(["C1", "C5"]);
  });
});
