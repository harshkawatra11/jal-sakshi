import type { CallView } from "./types";

/** The confirm line says what was understood; its clip is named after that. */
function confirmClip(line: string): string {
  const arrived = line.includes("टैंकर नहीं आया") ? "no" : line.includes("पक्का पता नहीं") ? "unsure" : "yes";
  const fill = line.includes("पूरी भरी") ? "full" : line.includes("आधी भरी") ? "half" : line.includes("थोड़ा पानी") ? "little" : "unknown";
  return `confirm_${arrived}_${fill}`;
}

/** The recorded clips for a step: the question, then the key instructions once keys are asked for. */
export function clips(view: CallView): string[] {
  if (!view.keypad) return [view.audio];
  const question = view.step === "confirm" ? confirmClip(view.line_hi) : view.step;
  return [`/voice/${question}.wav`, view.audio];
}

/** Splits the line into the question and, when keys are asked for, the key instruction. */
export function lines(view: CallView): { hi: string; en: string; keysHi: string; keysEn: string } {
  if (!view.keypad) return { hi: view.line_hi, en: view.line_en, keysHi: "", keysEn: "" };
  const cutHi = view.line_hi.lastIndexOf(view.step === "fill" ? "पूरा के लिए" : "हाँ के लिए");
  const cutEn = view.line_en.lastIndexOf("Press 1");
  if (cutHi < 0 || cutEn < 0) return { hi: view.line_hi, en: view.line_en, keysHi: "", keysEn: "" };
  return {
    hi: view.line_hi.slice(0, cutHi).trim(),
    en: view.line_en.slice(0, cutEn).trim(),
    keysHi: view.line_hi.slice(cutHi),
    keysEn: view.line_en.slice(cutEn),
  };
}

export type Picture = "came" | "missed" | "full" | "half" | "little" | "clean" | "dirty" | "right" | "wrong";

export const KEYS: Record<Exclude<CallView["step"], "end">, { key: string; picture: Picture; hi: string; en: string }[]> = {
  arrived: [
    { key: "1", picture: "came", hi: "आया", en: "Came" },
    { key: "2", picture: "missed", hi: "नहीं आया", en: "Did not come" },
  ],
  fill: [
    { key: "1", picture: "full", hi: "पूरा", en: "Full" },
    { key: "2", picture: "half", hi: "आधा", en: "Half" },
    { key: "3", picture: "little", hi: "थोड़ा", en: "Little" },
  ],
  clean: [
    { key: "1", picture: "clean", hi: "साफ़", en: "Clean" },
    { key: "2", picture: "dirty", hi: "गंदा", en: "Dirty" },
  ],
  confirm: [
    { key: "1", picture: "right", hi: "सही है", en: "Right" },
    { key: "2", picture: "wrong", hi: "गलत है", en: "Wrong" },
  ],
};
