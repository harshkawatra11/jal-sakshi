import { describe, expect, it } from "vitest";
import { encodeWav, endpointer, join, loudness, resample, type Stop } from "./wav";

const ascii = (v: DataView, at: number) => String.fromCharCode(...[0, 1, 2, 3].map((i) => v.getUint8(at + i)));

describe("wav", () => {
  it("writes a 16 kHz mono 16-bit header and clamps the samples", () => {
    const v = new DataView(encodeWav(new Float32Array([0, 1, -1, 2])));
    expect([ascii(v, 0), ascii(v, 8), ascii(v, 36)]).toEqual(["RIFF", "WAVE", "data"]);
    expect([v.getUint16(20, true), v.getUint16(22, true), v.getUint32(24, true), v.getUint16(34, true)]).toEqual([
      1, 1, 16_000, 16,
    ]);
    expect(v.getUint32(40, true)).toBe(8);
    expect(v.byteLength).toBe(52);
    expect([v.getInt16(46, true), v.getInt16(48, true), v.getInt16(50, true)]).toEqual([32767, -32768, 32767]);
  });
  it("brings 48 kHz and 44.1 kHz down to 16 kHz", () => {
    expect(resample(new Float32Array(48_000), 48_000)).toHaveLength(16_000);
    expect(resample(new Float32Array(44_100), 44_100)).toHaveLength(16_000);
    expect(resample(new Float32Array([1, 1, 1]), 48_000)[0]).toBe(1);
  });
  it("joins blocks and measures loudness", () => {
    expect([...join([new Float32Array([1]), new Float32Array([2, 3])])]).toEqual([1, 2, 3]);
    expect(loudness(new Float32Array([0.5, -0.5]))).toBeCloseTo(0.5);
  });
});

function run(parts: [level: number, seconds: number][]): { why: Stop | null; at: number } {
  const end = endpointer();
  let at = 0;
  for (const [level, seconds] of parts) {
    for (let t = 0; t < seconds; t += 0.1) {
      at += 0.1;
      const why = end.push(level, 0.1);
      if (why) return { why, at };
    }
  }
  return { why: null, at };
}

describe("end of a reply", () => {
  it("stops 1.2 s after speech ends", () => {
    const got = run([[0.005, 0.5], [0.2, 1], [0.005, 5]]);
    expect(got.why).toBe("spoken");
    expect(got.at).toBeCloseTo(2.7, 0);
  });
  it("gives up when nobody speaks, even over a steady hum", () => {
    expect(run([[0.001, 20]]).why).toBe("silence");
    expect(run([[0.03, 20]]).why).toBe("silence");
  });
  it("never runs past 15 s", () => {
    const got = run([[0.005, 0.2], [0.2, 30]]);
    expect(got.why).toBe("limit");
    expect(got.at).toBeCloseTo(15, 0);
  });
});
