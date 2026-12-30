import { expect, it } from "vitest";
import { rupees } from "./status";

it("prints rupees the Indian way, half a rupee down, and never a minus zero", () => {
  expect([0, 0.4, 5280, 129372.5, 129372.6].map(rupees)).toEqual(["₹0", "₹0", "₹5,280", "₹1,29,372", "₹1,29,373"]);
});
