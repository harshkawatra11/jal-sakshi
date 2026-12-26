import { encodeWav, endpointer, join, loudness, resample, type Stop } from "./wav";

export interface Recording {
  /** The WAV, or null when there was nothing to send. */
  done: Promise<{ wav: Blob | null; why: Stop | "tapped" }>;
  stop: () => void;
  cancel: () => void;
}

const loaded = new WeakSet<AudioContext>();

/**
 * Records one reply. Stops on a pause after speech, at 15 s, or when `stop` is called.
 * With `held` set, a pause does not stop it: the person is still holding the button.
 */
export async function record(
  context: AudioContext,
  onLevel: (level: number) => void,
  held = false,
): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  let node: AudioWorkletNode;
  let source: MediaStreamAudioSourceNode;
  try {
    if (!loaded.has(context)) {
      await context.audioWorklet.addModule("/worklet/recorder.js");
      loaded.add(context);
    }
    await context.resume();
    source = context.createMediaStreamSource(stream);
    node = new AudioWorkletNode(context, "recorder");
  } catch (e) {
    stream.getTracks().forEach((t) => t.stop());
    throw e;
  }
  const chunks: Float32Array[] = [];
  const end = endpointer();
  let finish: (why: Stop | "tapped" | "cancelled") => void = () => {};
  const done = new Promise<{ wav: Blob | null; why: Stop | "tapped" }>((resolve) => {
    let over = false;
    finish = (why) => {
      if (over) return;
      over = true;
      node.port.onmessage = null;
      source.disconnect();
      node.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      onLevel(0);
      if (why === "cancelled") return;
      const samples = resample(join(chunks), context.sampleRate);
      // A tap sends whatever was said, however softly; only true silence is held back.
      const empty = why === "silence" || (why === "tapped" && !end.spoke && loudness(samples) < 0.004);
      resolve({ wav: empty ? null : new Blob([encodeWav(samples)], { type: "audio/wav" }), why });
    };
  });
  node.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
    chunks.push(data);
    const level = loudness(data);
    onLevel(level);
    const why = end.push(level, data.length / context.sampleRate);
    if (why && (!held || why === "limit")) finish(why);
  };
  source.connect(node);
  // The node writes no output; the connection only keeps it running.
  node.connect(context.destination);
  return { done, stop: () => finish("tapped"), cancel: () => finish("cancelled") };
}
