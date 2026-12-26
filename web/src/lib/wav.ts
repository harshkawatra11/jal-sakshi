/** What the service accepts: 16 kHz, mono, 16-bit PCM WAV. */

export const RATE = 16_000;

export function join(chunks: Float32Array[]): Float32Array {
  const out = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

/** Averages the samples that fall into each new step, which also filters out what 16 kHz cannot hold. */
export function resample(input: Float32Array, from: number, to = RATE): Float32Array {
  if (from === to) return input;
  const step = from / to;
  const out = new Float32Array(Math.floor(input.length / step));
  for (let i = 0; i < out.length; i++) {
    const start = Math.floor(i * step);
    const end = Math.min(input.length, Math.max(start + 1, Math.floor((i + 1) * step)));
    let sum = 0;
    for (let j = start; j < end; j++) sum += input[j];
    out[i] = sum / (end - start);
  }
  return out;
}

export function encodeWav(samples: Float32Array, rate = RATE): ArrayBuffer {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => {
    const v = Math.max(-1, Math.min(1, s));
    view.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
  });
  return buffer;
}

export function loudness(samples: Float32Array): number {
  let sum = 0;
  for (const s of samples) sum += s * s;
  return samples.length ? Math.sqrt(sum / samples.length) : 0;
}

export type Stop = "spoken" | "limit" | "silence";

const QUIET_AFTER_SPEECH_S = 1.2;
const MOST_S = 15;
const NOBODY_SPOKE_S = 7;

/**
 * Decides when to stop listening. Speech is anything well above the quietest
 * moment heard so far, so a fan or a road behind the speaker does not count.
 */
export function endpointer() {
  let elapsed = 0;
  let floor = Infinity;
  let voiced = 0;
  let quiet = 0;
  return {
    get spoke() {
      return voiced >= 0.15;
    },
    push(level: number, seconds: number): Stop | null {
      elapsed += seconds;
      floor = Math.min(floor, level);
      const bar = Math.min(0.06, Math.max(0.012, floor * 3));
      if (level > bar) {
        voiced += seconds;
        quiet = 0;
      } else quiet += seconds;
      if (voiced >= 0.15 && quiet >= QUIET_AFTER_SPEECH_S) return "spoken";
      if (elapsed >= MOST_S) return voiced >= 0.15 ? "limit" : "silence";
      if (voiced < 0.15 && elapsed >= NOBODY_SPOKE_S) return "silence";
      return null;
    },
  };
}
