import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { clips, KEYS, lines } from "./call";
import type { CallView } from "./types";

const view = (over: Partial<CallView>): CallView => ({
  callId: "c",
  village: "Lanela",
  step: "arrived",
  line_hi: "क्या आज आपके गाँव में पानी का टैंकर आया?",
  line_en: "Did a water tanker come to your village today?",
  audio: "/voice/arrived.wav",
  done: false,
  keypad: false,
  answer: null,
  ...over,
});

describe("call clips", () => {
  it("plays the question alone until keys are asked for", () => {
    expect(clips(view({}))).toEqual(["/voice/arrived.wav"]);
    expect(clips(view({ keypad: true, step: "fill", audio: "/voice/keys_fill.wav" }))).toEqual([
      "/voice/fill.wav",
      "/voice/keys_fill.wav",
    ]);
  });
  it("finds the confirm clip from the words when the view only names the keys", () => {
    for (const [hi, name] of [
      ["आपने कहा: टैंकर नहीं आया, और टंकी में थोड़ा पानी है. सही है?", "confirm_no_little"],
      ["आपने कहा: टैंकर आया, और टंकी आधी भरी है. सही है?", "confirm_yes_half"],
      ["आपने कहा: टैंकर आने का पक्का पता नहीं, और टंकी में कितना पानी है, यह पता नहीं. सही है?", "confirm_unsure_unknown"],
    ]) {
      const [first] = clips(view({ keypad: true, step: "confirm", line_hi: hi, audio: "/voice/keys_yesno.wav" }));
      expect(first).toBe(`/voice/${name}.wav`);
      expect(existsSync(`public${first}`)).toBe(true);
    }
  });
  it("sets the key instruction apart from the question", () => {
    const parts = lines(
      view({
        keypad: true,
        line_hi: "टैंकर आया? हाँ के लिए 1 दबाएँ, नहीं के लिए 2 दबाएँ।",
        line_en: "Did it come? Press 1 for yes, 2 for no.",
      }),
    );
    expect(parts).toEqual({
      hi: "टैंकर आया?",
      en: "Did it come?",
      keysHi: "हाँ के लिए 1 दबाएँ, नहीं के लिए 2 दबाएँ।",
      keysEn: "Press 1 for yes, 2 for no.",
    });
  });
  it("offers three keys for the tank and two elsewhere", () => {
    expect(Object.values(KEYS).map((k) => k.length)).toEqual([2, 3, 2, 2]);
  });
});
