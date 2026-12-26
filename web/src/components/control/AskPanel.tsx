"use client";

import { Microphone, PaperPlaneRight, SpeakerHigh, Stop, X } from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "@/lib/api";
import { record, type Recording } from "@/lib/mic";
import type { AskReply } from "@/lib/types";

/** A press shorter than this opens the panel for typing; a longer one is a spoken question. */
const HOLD_MS = 350;

const shown = (value: unknown) => (Array.isArray(value) ? value.join(", ") : String(value));

export function AskButton({ sid }: { sid: string | null }) {
  const [open, setOpen] = useState(false);
  const [mic, setMic] = useState<"idle" | "listening" | "refused">("idle");
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState("");
  const [reply, setReply] = useState<AskReply | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const context = useRef<AudioContext | null>(null);
  const recording = useRef<Recording | null>(null);
  const press = useRef<{ at: number; released: boolean; tap: boolean } | null>(null);
  const player = useRef<HTMLAudioElement | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(
    () => () => {
      recording.current?.cancel();
      player.current?.pause();
      context.current?.close();
      context.current = null;
    },
    [],
  );
  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  const play = (audio: string) => {
    player.current?.pause();
    player.current = new Audio(`data:audio/wav;base64,${audio}`);
    // A browser may refuse sound this long after the tap; the answer is on screen and can be played by hand.
    player.current.play().catch(() => {});
  };

  const ask = useCallback(
    async (question: { audio: Blob } | { text: string }) => {
      if (!sid) return;
      setBusy(true);
      setProblem(null);
      try {
        const got = await api.ask(sid, question);
        setReply(got);
        if (got.audio) play(got.audio);
      } catch (e) {
        setProblem((e as Error).message);
      } finally {
        setBusy(false);
        input.current?.focus();
      }
    },
    [sid],
  );

  const listen = async () => {
    if (recording.current || busy) return;
    player.current?.pause();
    setProblem(null);
    try {
      context.current ??= new AudioContext();
      const made = await record(context.current, () => {}, true);
      recording.current = made;
      setMic("listening");
      // The button may already have been let go while the microphone was starting.
      if (press.current?.tap) made.cancel();
      else if (press.current?.released) made.stop();
      if (press.current?.tap) {
        recording.current = null;
        setMic("idle");
        return;
      }
      const { wav } = await made.done;
      recording.current = null;
      setMic("idle");
      if (wav) await ask({ audio: wav });
      else setProblem("Nothing was heard. Hold the button while you speak, or type the question.");
    } catch {
      recording.current = null;
      setMic("refused");
      // A tap only opens the panel for typing, so there is nothing to apologise for.
      if (!press.current?.tap) setProblem("The microphone is off. Type the question instead.");
    }
  };

  const down = () => {
    press.current = { at: performance.now(), released: false, tap: false };
    setOpen(true);
    listen();
  };
  const up = () => {
    const p = press.current;
    if (!p || p.released) return;
    p.released = true;
    if (performance.now() - p.at < HOLD_MS) {
      p.tap = true;
      recording.current?.cancel();
      recording.current = null;
      setMic("idle");
    } else recording.current?.stop();
  };

  const close = useCallback(() => {
    recording.current?.cancel();
    recording.current = null;
    player.current?.pause();
    setMic("idle");
    setOpen(false);
    button.current?.focus();
  }, []);

  // Escape closes the panel wherever the focus has gone.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, close]);

  return (
    <>
      <button
        ref={button}
        type="button"
        disabled={!sid}
        aria-expanded={open}
        className="btn touch-none select-none border-stone-400 text-white hover:bg-white/10"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          down();
        }}
        onPointerUp={up}
        onPointerCancel={up}
        // Keyboard users get the panel, with a button to start and stop.
        onClick={(e) => e.detail === 0 && setOpen(true)}
        onContextMenu={(e) => e.preventDefault()}
      >
        <Microphone aria-hidden="true" weight="fill" />
        Hold to ask
      </button>
      {open &&
        createPortal(
          <div
            role="dialog"
            aria-label="Ask about the district"
            className="fixed right-3 top-16 z-50 flex max-h-[calc(100dvh-5rem)] w-[min(420px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-md border border-line bg-white text-indigo-900 shadow-lift"
          >
            <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-2.5">
              <div>
                <h2 className="text-lg font-bold leading-tight">Ask about the district</h2>
                <p className="text-sm text-ink-500">It only reads. Approving and holding stay with you.</p>
              </div>
              <button type="button" className="btn btn-quiet !min-h-8 !px-2" aria-label="Close" onClick={close}>
                <X aria-hidden="true" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3" role="status" tabIndex={0}>
              {mic === "listening" ? (
                <p className="text-base font-semibold text-madder-600">Listening. Let go or press stop when done.</p>
              ) : busy ? (
                <p className="text-base text-ink-500">Working on the answer</p>
              ) : reply ? (
                <>
                  {reply.question && (
                    <p className="text-sm text-ink-500">
                      Heard: <span className="font-semibold text-indigo-900">{reply.question}</span>
                    </p>
                  )}
                  <p className="mt-1.5 text-lg leading-snug">{reply.answer}</p>
                  {reply.audio && (
                    <button type="button" className="btn btn-quiet mt-2" onClick={() => play(reply.audio!)}>
                      <SpeakerHigh aria-hidden="true" /> Play the answer
                    </button>
                  )}
                  {reply.facts.length > 0 && (
                    <table className="mt-3 w-full border-t border-line text-sm">
                      <caption className="sr-only">Facts behind the answer</caption>
                      <tbody>
                        {reply.facts.map((f) => (
                          <tr key={f.label} className="border-b border-line align-top">
                            <th scope="row" className="w-2/5 py-1.5 pr-3 text-left font-normal text-ink-500">
                              {f.label}
                            </th>
                            <td className="py-1.5 font-semibold">{shown(f.value)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </>
              ) : (
                <p className="text-sm text-ink-500">
                  Hold the button and speak in Hindi or English, or type. For example: water in Lanela, or why is bill
                  B-02 held.
                </p>
              )}
              {problem && <p className="mt-2 rounded-md bg-stone-50 px-3 py-2 text-sm text-stone-800">{problem}</p>}
            </div>

            <form
              className="flex gap-2 border-t border-line p-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (text.trim()) ask({ text: text.trim() });
              }}
            >
              <button
                type="button"
                className={`btn !px-3 ${mic === "listening" ? "bg-madder-600 text-white" : "btn-quiet"}`}
                aria-label={mic === "listening" ? "Stop and ask" : "Start speaking"}
                disabled={busy}
                onClick={() => {
                  if (mic === "listening") return recording.current?.stop();
                  press.current = null;
                  listen();
                }}
              >
                {mic === "listening" ? <Stop aria-hidden="true" weight="fill" /> : <Microphone aria-hidden="true" />}
              </button>
              <input
                ref={input}
                value={text}
                maxLength={300}
                onChange={(e) => setText(e.target.value)}
                aria-label="Type a question"
                placeholder="Type a question"
                className="min-h-9 min-w-0 flex-1 rounded-md border border-line px-3 text-sm"
              />
              <button type="submit" className="btn btn-primary" disabled={busy || !text.trim()}>
                <PaperPlaneRight aria-hidden="true" weight="fill" /> Ask
              </button>
            </form>
          </div>,
          document.body,
        )}
    </>
  );
}
