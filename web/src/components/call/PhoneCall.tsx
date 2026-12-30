"use client";

import { Microphone, MicrophoneSlash, Phone, SpeakerHigh, Stop, WifiSlash } from "@phosphor-icons/react";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Mark } from "@/components/ui/Tank";
import { api, ApiError } from "@/lib/api";
import { clips, KEYS, lines } from "@/lib/call";
import { record, type Recording } from "@/lib/mic";
import type { Answer, CallView } from "@/lib/types";
import { Sign } from "./pictures";

type Reply = { audio: Blob } | { key: string };

/** One line telling the villager what happened and what to do next. */
type Note = { hi: string; en: string; tone: "heard" | "trouble" } | null;

const NOTES = {
  silence: {
    hi: "कुछ सुनाई नहीं दिया। माइक दबाकर फिर बोलें, या तस्वीर दबाएँ।",
    en: "We heard nothing. Press the mic and speak, or press a picture.",
  },
  refused: {
    hi: "माइक बंद है। नीचे की तस्वीर दबाकर जवाब दें।",
    en: "The microphone is off. Answer by pressing a picture.",
  },
  speechDown: {
    hi: "अभी आवाज़ समझ नहीं पा रहे। तस्वीर दबाएँ।",
    en: "We cannot read speech just now. Press a picture.",
  },
  unclear: { hi: "साफ़ समझ नहीं आया। फिर बताइए।", en: "That was not clear. Please say it again." },
  failed: { hi: "यह नहीं हो पाया। फिर कोशिश करें।", en: "That did not work. Please try again." },
};

const trouble = (n: { hi: string; en: string }): Note => ({ ...n, tone: "trouble" });

export function PhoneCall() {
  const { sid, callId } = useParams<{ sid: string; callId: string }>();
  const [view, setView] = useState<CallView | null>(null);
  const [answered, setAnswered] = useState(false);
  const [over, setOver] = useState<"gone" | "finished" | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [mic, setMic] = useState<"idle" | "starting" | "listening" | "refused">("idle");
  const [level, setLevel] = useState(0);
  const [sending, setSending] = useState(false);
  const [unsent, setUnsent] = useState<Reply | null>(null);
  const [note, setNote] = useState<Note>(null);
  const [playing, setPlaying] = useState(false);

  const context = useRef<AudioContext | null>(null);
  const source = useRef<AudioBufferSourceNode | null>(null);
  const turn = useRef(0);
  const recording = useRef<Recording | null>(null);

  const ended = useCallback((e: unknown) => {
    if (!(e instanceof ApiError) || e.status !== 404) return false;
    setOver("gone");
    return true;
  }, []);

  const load = useCallback(
    () =>
      api.callStep(sid, callId).then(
        (v) => {
          setView(v);
          setLoadFailed(false);
          if (v.done) setOver("finished");
        },
        (e) => {
          if (!ended(e)) setLoadFailed(true);
        },
      ),
    [sid, callId, ended],
  );

  useEffect(() => {
    load();
    return () => {
      recording.current?.cancel();
      context.current?.close();
      context.current = null;
    };
  }, [load]);

  const hush = useCallback(() => {
    turn.current += 1;
    source.current?.stop();
    source.current = null;
    setPlaying(false);
  }, []);

  /** Plays the step's clips one after another. A newer call to this, or a tap on the mic, stops it. */
  const play = useCallback(
    async (urls: string[]) => {
      hush();
      const audio = context.current;
      if (!audio) return;
      const mine = turn.current;
      setPlaying(true);
      try {
        await audio.resume();
        for (const url of urls) {
          const data = await (await fetch(url)).arrayBuffer();
          const buffer = await audio.decodeAudioData(data);
          if (mine !== turn.current) return;
          await new Promise<void>((resolve) => {
            const node = audio.createBufferSource();
            node.buffer = buffer;
            node.connect(audio.destination);
            node.onended = () => resolve();
            source.current = node;
            node.start();
          });
          if (mine !== turn.current) return;
        }
      } catch {
        // The words are on screen, and "Hear again" tries once more.
      }
      if (mine === turn.current) setPlaying(false);
    },
    [hush],
  );

  const answerCall = () => {
    if (!view) return;
    context.current ??= new AudioContext();
    setAnswered(true);
    play(clips(view));
  };

  const take = useCallback(
    (next: CallView, asked: CallView, spoken: boolean) => {
      setView(next);
      setUnsent(null);
      const moved = next.done || next.step !== asked.step;
      const heard = next.heard && !next.heard.startsWith("[") ? next.heard : "";
      if (next.done) setNote(null);
      else if (moved) setNote(heard ? { hi: `हमने सुना: “${heard}”`, en: "This is what we heard.", tone: "heard" } : null);
      else if (heard) setNote({ hi: `हमने सुना: “${heard}”। ${NOTES.unclear.hi}`, en: NOTES.unclear.en, tone: "trouble" });
      else if (spoken) setNote(trouble(next.keypad ? NOTES.speechDown : NOTES.silence));
      play(clips(next));
    },
    [play],
  );

  const send = useCallback(
    async (reply: Reply, asked: CallView, again = false) => {
      hush();
      setSending(true);
      setNote(null);
      try {
        // After a lost connection the reply may already have landed: do not answer the next question with it.
        const now = again ? await api.callStep(sid, callId) : null;
        if (now && (now.done || now.step !== asked.step)) take(now, asked, false);
        else take(await api.say(sid, callId, reply), asked, "audio" in reply);
      } catch (e) {
        if (ended(e)) return;
        if (e instanceof ApiError && e.status === 0) setUnsent(reply);
        else {
          setUnsent(null);
          setNote(trouble(NOTES.failed));
        }
      } finally {
        setSending(false);
      }
    },
    [sid, callId, hush, take, ended],
  );

  const talk = async () => {
    if (mic === "listening") return recording.current?.stop();
    if (!view || !context.current || mic === "starting") return;
    hush();
    setNote(null);
    setUnsent(null);
    setMic("starting");
    try {
      const made = await record(context.current, setLevel);
      recording.current = made;
      setMic("listening");
      const { wav } = await made.done;
      recording.current = null;
      setMic("idle");
      if (wav) await send({ audio: wav }, view);
      else setNote(trouble(NOTES.silence));
    } catch {
      setMic("refused");
      setNote(trouble(NOTES.refused));
    }
  };

  const press = (key: string) => {
    if (!view) return;
    recording.current?.cancel();
    recording.current = null;
    setLevel(0);
    if (mic === "listening") setMic("idle");
    send({ key }, view);
  };

  if (over === "gone") {
    return (
      <Closed
        hi="यह कॉल बंद हो चुकी है।"
        en="This call has ended."
        helpHi="कंट्रोल रूम से नया QR कोड लें।"
        helpEn="Get a new QR code from the console."
      />
    );
  }

  if (!view) {
    return loadFailed ? (
      <Closed
        icon={<WifiSlash aria-hidden="true" size={56} weight="bold" />}
        hi="नेटवर्क नहीं मिल रहा।"
        en="No connection."
        helpHi="थोड़ी देर बाद फिर कोशिश करें।"
        helpEn="Try again in a moment."
        action={
          <button type="button" className="phone-button bg-cloth-50 text-indigo-900" onClick={load}>
            फिर कोशिश करें · Try again
          </button>
        }
      />
    ) : (
      <Incoming />
    );
  }

  if (view.done) return <Finished view={view} already={over === "finished"} playing={playing} />;

  if (!answered) return <Incoming village={view.village} onAnswer={answerCall} />;

  const words = lines(view);
  const step = view.step as keyof typeof KEYS;
  const keys = KEYS[step];
  const at = ["arrived", "fill", "clean", "confirm"].indexOf(step);
  const listening = mic === "listening";
  const ring = Math.min(1, level * 9);

  return (
    <main className="flex min-h-dvh flex-col bg-white text-indigo-900">
      <header className="border-b border-line px-4 py-2">
        <p className="mx-auto flex max-w-md items-center justify-between gap-3 text-[22px] font-semibold">
          {view.village}
          <span className="flex items-center gap-2 font-medium text-ink-500">
            <Mark size={24} /> जल साक्षी
          </span>
        </p>
      </header>
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pt-3">
        <ol aria-label={`Question ${at + 1} of 4`} className="flex gap-1.5">
          {[0, 1, 2, 3].map((i) => (
            <li key={i} className={`h-1.5 flex-1 rounded-full ${i <= at ? "bg-indigo-600" : "bg-indigo-100"}`} />
          ))}
        </ol>

        <div role="status" className="mt-3 empty:hidden">
          {unsent ? (
            <div className="rounded-[14px] bg-madder-50 p-3 text-[22px] leading-snug text-madder-600">
              <p className="font-semibold">
                नेटवर्क नहीं मिल रहा। जवाब अभी नहीं गया।
                <span className="block font-normal">No connection. Your answer has not gone.</span>
              </p>
              <button
                type="button"
                className="phone-button mt-2 bg-madder-600 text-white"
                disabled={sending}
                onClick={() => send(unsent, view, true)}
              >
                फिर भेजें · Send again
              </button>
            </div>
          ) : (
            note && (
              <button
                type="button"
                onClick={() => setNote(null)}
                className={`w-full rounded-[14px] px-4 py-2.5 text-left text-[22px] leading-snug ${
                  note.tone === "heard" ? "bg-water-50 text-water-700" : "bg-stone-50 text-stone-800"
                }`}
              >
                <span className="font-semibold">{note.hi}</span>
                <span className="block">{note.en}</span>
                <span className="sr-only">Tap to close this message</span>
              </button>
            )
          )}
        </div>

        <h1 className={`mt-4 font-semibold leading-snug ${note || unsent ? "text-[24px]" : step === "confirm" ? "text-[26px]" : "text-[30px]"}`} lang="hi">
          {words.hi}
        </h1>
        {!(note || unsent) && <p className="mt-1.5 text-[22px] leading-snug text-ink-500">{words.en}</p>}
        {words.keysHi && !(note || unsent) && (
          <p className="mt-2 rounded-[14px] bg-indigo-50 px-4 py-2.5 text-[22px] leading-snug">
            {words.keysHi}
            <span className="block text-ink-500">{words.keysEn}</span>
          </p>
        )}

        <button
          type="button"
          onClick={() => {
            setNote(null);
            play(clips(view));
          }}
          disabled={listening || sending}
          className="mt-3 flex min-h-14 items-center justify-center gap-2 self-start rounded-full border border-line-strong bg-white px-5 text-[22px] font-semibold text-indigo-600 disabled:opacity-40"
        >
          <SpeakerHigh aria-hidden="true" size={28} weight={playing ? "fill" : "bold"} />
          {playing ? "बोल रहे हैं · Speaking" : "फिर सुनें · Hear again"}
        </button>

        {/* Stays on screen however long the words above are. */}
        <div className="sticky bottom-0 -mx-4 mt-auto border-t border-line bg-white px-4 pb-4 pt-5">
          {/* What scrolls under this block fades out, so no line is cut in half. */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-full h-10 bg-gradient-to-t from-white to-transparent" />
          <div className="flex items-center justify-center gap-6 pb-4">
            <button
              type="button"
              onClick={talk}
              disabled={sending || mic === "starting"}
              aria-label={listening ? "Stop and send" : "Speak your answer"}
              className={`relative grid size-24 shrink-0 place-items-center rounded-full text-white disabled:opacity-50 ${
                listening ? "bg-madder-600" : mic === "refused" ? "bg-ink-500" : "bg-indigo-600"
              }`}
            >
              {listening && (
                <span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full border-4 border-madder-600 transition-transform duration-100"
                  style={{ transform: `scale(${1.1 + ring * 0.26})`, opacity: 0.35 + ring * 0.65 }}
                />
              )}
              {listening ? (
                <Stop aria-hidden="true" size={40} weight="fill" />
              ) : mic === "refused" ? (
                <MicrophoneSlash aria-hidden="true" size={44} weight="fill" />
              ) : (
                <Microphone aria-hidden="true" size={44} weight="fill" />
              )}
            </button>
            <p className="min-w-44 text-[22px] font-semibold leading-tight">
              {sending ? "समझ रहे हैं" : listening ? "सुन रहे हैं, बोलिए" : mic === "refused" ? "माइक बंद है" : "दबाकर बोलिए"}
              <span className="block font-normal text-ink-500">
                {sending ? "Reading your answer" : listening ? "Listening. Speak now" : mic === "refused" ? "Microphone off" : "Press and speak"}
              </span>
            </p>
          </div>
          <div className={`grid gap-2 ${keys.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
            {keys.map((k) => (
              <button
                key={k.key}
                type="button"
                disabled={sending}
                onClick={() => press(k.key)}
                className="relative flex min-h-32 flex-col items-center justify-center rounded-[14px] border-[1.5px] border-line-strong bg-white px-1 py-2 transition-colors duration-150 hover:border-indigo-600 active:border-indigo-600 active:bg-indigo-50 disabled:opacity-50"
              >
                <span className="absolute left-2 top-1 text-[22px] font-semibold text-indigo-600">{k.key}</span>
                <Sign name={k.picture} />
                <span className="mt-1 text-center text-[24px] font-semibold leading-tight">{k.hi}</span>
                <span className="text-center text-[22px] leading-tight text-ink-500">{k.en}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}

/** The first screen. It is drawn at once, and the village name fills in when the call is read. */
export function Incoming({ village, onAnswer }: { village?: string; onAnswer?: () => void }) {
  return (
    <main className="on-dark relative flex min-h-dvh flex-col overflow-hidden bg-indigo-900 text-white">
      <Dunes />
      <div className="relative mx-auto flex w-full max-w-md flex-1 flex-col items-center px-6 pb-6 pt-8 text-center">
        <p className="text-[22px] opacity-80">कॉल आ रही है · Incoming call</p>
        <h1 className="mt-2 min-h-[3.75rem] text-5xl font-semibold leading-tight tracking-[-0.02em]">{village}</h1>
        <p className="mt-2 flex items-center gap-2 text-[24px] font-medium text-stone-400">
          <Mark size={28} /> जल साक्षी · JAL SAKSHI
        </p>
        <p className="mt-2 text-[22px] leading-snug">
          पानी के टैंकर के बारे में
          <span className="block opacity-80">About your water tanker</span>
        </p>
        <div className="grid flex-1 place-items-center py-5">
          <button type="button" onClick={onAnswer} disabled={!onAnswer} className="flex flex-col items-center gap-3 disabled:opacity-60">
            <span className="relative grid size-28 place-items-center rounded-full bg-water-600">
              <span aria-hidden="true" className="ring-pulse absolute inset-0 rounded-full border-4 border-water-600" />
              <Phone aria-hidden="true" size={52} weight="fill" />
            </span>
            <span className="text-[26px] font-semibold leading-tight">
              कॉल उठाएँ
              <span className="block text-[22px] font-medium">Answer the call</span>
            </span>
          </button>
        </div>
        <p className="border-t border-white/25 pt-4 text-[22px] leading-snug">
          आपकी आवाज़ को Sarvam लिखे हुए शब्दों में बदलता है। हम रिकॉर्डिंग नहीं रखते।
          <span className="mt-2 block opacity-80">
            Your recording is turned into text by Sarvam and is not kept by us.
          </span>
        </p>
      </div>
    </main>
  );
}

/** The desert at night, low behind the incoming call. */
function Dunes() {
  return (
    <svg aria-hidden="true" viewBox="0 0 400 300" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-[46%] w-full">
      <path d="M0 80C80 20 150 40 220 78S340 120 400 60V300H0Z" fill="#1d2949" />
      <path d="M0 150C70 170 130 100 210 122S330 200 400 150V300H0Z" fill="#21305a" />
      <path d="M0 230C90 180 180 250 270 220S370 200 400 214V300H0Z" fill="#263869" />
    </svg>
  );
}

function Closed({
  hi,
  en,
  helpHi,
  helpEn,
  icon,
  action,
}: {
  hi: string;
  en: string;
  helpHi: string;
  helpEn: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <main className="flex min-h-dvh flex-col on-dark bg-indigo-900 text-white">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
        {icon}
        <h1 className="text-[30px] font-semibold leading-snug">
          {hi}
          <span className="mt-1 block text-[22px] font-medium">{en}</span>
        </h1>
        <p className="text-[22px] leading-snug opacity-80">
          {helpHi}
          <span className="block">{helpEn}</span>
        </p>
        {action}
      </div>
    </main>
  );
}

const RECORDED = {
  arrived: {
    yes: ["came", "टैंकर आया", "The tanker came"],
    no: ["missed", "टैंकर नहीं आया", "The tanker did not come"],
  },
  fill: {
    full: ["full", "टंकी पूरी भरी", "Tank full"],
    half: ["half", "टंकी आधी भरी", "Tank half full"],
    little: ["little", "टंकी में थोड़ा पानी", "A little water"],
  },
  clean: { yes: ["clean", "पानी साफ़", "Water clean"], no: ["dirty", "पानी गंदा", "Water dirty"] },
} as const;

/** What was written down, shown back as pictures. */
function recorded(a: Answer) {
  return [
    a.arrived === "unsure" ? null : RECORDED.arrived[a.arrived],
    a.fill === "unknown" ? null : RECORDED.fill[a.fill],
    a.clean === "unknown" ? null : RECORDED.clean[a.clean],
  ].filter((x) => x !== null);
}

function Finished({ view, already, playing }: { view: CallView; already: boolean; playing: boolean }) {
  const rows = view.answer ? recorded(view.answer) : [];
  return (
    <main className="flex min-h-dvh flex-col bg-white text-indigo-900">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 py-8">
        <h1 className="text-[30px] font-semibold leading-snug">
          {already ? "यह कॉल पूरी हो चुकी है।" : view.line_hi}
          <span className="mt-1 block text-[22px] font-medium text-ink-500">
            {already ? "This call is already finished." : view.line_en}
          </span>
        </h1>
        <ul className="mt-6 space-y-3" aria-label="What was recorded">
          {rows.map(([picture, hi, en]) => (
            <li key={picture} className="flex items-center gap-4 rounded-[14px] border border-line bg-white p-3.5">
              <Sign name={picture} />
              <span className="text-[24px] font-semibold leading-tight">
                {hi}
                <span className="block text-[22px] font-normal text-ink-500">{en}</span>
              </span>
            </li>
          ))}
          {!rows.length && (
            <li className="rounded-[14px] bg-stone-50 p-4 text-[22px] leading-snug text-stone-800">
              पक्का जवाब दर्ज नहीं हुआ। कोई अधिकारी देखेगा।
              <span className="block">No sure answer was recorded. An officer will look at it.</span>
            </li>
          )}
        </ul>
        <p className="mt-auto pt-8 text-center text-[22px] leading-snug text-ink-500" role="status">
          {playing ? "बोल रहे हैं · Speaking" : "अब यह पेज बंद कर सकते हैं।"}
          {!playing && <span className="block">You can close this page now.</span>}
        </p>
      </div>
    </main>
  );
}
