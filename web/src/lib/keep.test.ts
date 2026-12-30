import { expect, it } from "vitest";
import { keep, recall, remember } from "./keep";

it("reads once per key and shares the answer", async () => {
  let reads = 0;
  const load = async () => ++reads;
  expect(recall("a")).toBeUndefined();
  expect(await Promise.all([remember("a", load), remember("a", load)])).toEqual([1, 1]);
  expect(recall("a")).toBe(1);
  expect(await remember("b", load)).toBe(2);
});

it("forgets a failure, so the next try reads again", async () => {
  await expect(remember("c", () => Promise.reject(new Error("no")))).rejects.toThrow("no");
  expect(await remember("c", async () => "yes")).toBe("yes");
});

it("keeps the newest answers when it is full", () => {
  for (let i = 0; i < 200; i++) keep(`k${i}`, i);
  expect(recall("k0")).toBeUndefined();
  expect(recall("k199")).toBe(199);
});
