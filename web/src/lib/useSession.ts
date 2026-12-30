"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, sessionEnded, whole } from "./api";
import { withOps } from "./ops";
import { opening } from "./opening";
import type { ConsoleState, State, Unchanged } from "./types";

export const POLL_MS = 1500;
export const SESSION_KEY = "jal-sakshi-console";
const LAST_KEY = "jal-sakshi-last";
const OPEN_MS = 30_000;

// Asked for as soon as this code arrives, so it comes down while React is still starting.
if (typeof window !== "undefined") opening().catch(() => {});

/** The state as it was when this tab was last left, so a reload draws at once and then checks for news. */
function lastState(sid: string): State | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(LAST_KEY) ?? "null");
    return kept?.sid === sid ? whole(kept.state as State) : null;
  } catch {
    return null;
  }
}

function leave(sid: string, state: State) {
  try {
    // Roads are held once in `paths`; the copy on each trip is put back when it is read.
    const planned = state.planned.map((t) => ("path" in t && t.path ? { ...t, route: { ...t.route, path: undefined } } : t));
    sessionStorage.setItem(LAST_KEY, JSON.stringify({ sid, state: { ...state, planned } }));
  } catch {
    // A full or closed store only costs the quick reload.
  }
}

/** Keeps the newest state: an unchanged reply or an older version never overwrites it. */
export function newer(current: State | null, reply: State | Unchanged): State | null {
  if ("changed" in reply) return current;
  return current && reply.version < current.version ? current : reply;
}

/** One demo session per browser tab, kept across pages so the ledger shows what the console did. */
export function useSession() {
  const [state, setState] = useState<State | null>(null);
  const [offline, setOffline] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [sid, setSid] = useState<string | null>(null);
  const stateRef = useRef<State | null>(null);
  const waiting = useRef<((sid: string) => void)[]>([]);

  const take = useCallback((reply: State | Unchanged) => {
    stateRef.current = newer(stateRef.current, reply);
    setState(stateRef.current);
  }, []);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const loop = async () => {
      try {
        if (sid) {
          const reply = await api.poll(sid, stateRef.current?.version ?? -1);
          if (!stop) take(reply);
        } else {
          const kept = sessionStorage.getItem(SESSION_KEY);
          if (kept) {
            const last = lastState(kept);
            if (last && !stateRef.current) take(last);
            if (!stop) setSid(kept);
          } else {
            const copy = opening();
            // After a frame, so a click that brought the visitor here shows the new screen first.
            const show = (s: State) => requestAnimationFrame(() => setTimeout(() => !stop && !stateRef.current && take(s)));
            copy.then(show, () => {});
            const made = await api.createSession("storm");
            if (stop) return;
            sessionStorage.setItem(SESSION_KEY, made.sid);
            // The same district as the copy on screen: drawing all of it a second time would only cost time.
            const copied = await copy.catch(() => null);
            if (stateRef.current !== copied || copied?.version !== made.state.version) take(made.state);
            setSid(made.sid);
          }
        }
        if (!stop) setOffline(false);
      } catch (e) {
        if (stop) return;
        if (sessionEnded(e)) {
          sessionStorage.removeItem(SESSION_KEY);
          stateRef.current = null;
          setSid(null);
        } else setOffline(true);
      }
      if (!stop) timer = setTimeout(loop, POLL_MS);
    };
    // With no state yet the first read is at once; after that one interval apart.
    timer = setTimeout(loop, stateRef.current ? POLL_MS : 0);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [sid, take]);

  useEffect(() => {
    if (!sid) return;
    waiting.current.splice(0).forEach((go) => go(sid));
    const save = () => stateRef.current && leave(sid, stateRef.current);
    addEventListener("pagehide", save);
    return () => removeEventListener("pagehide", save);
  }, [sid]);

  /**
   * Runs one action. `key` names the button that shows as working. An action asked for while the district is still
   * being made waits for it. `guess` is what to show until the service answers.
   */
  const act = useCallback(
    async (key: string, run: (sid: string) => Promise<State>, guess?: (s: ConsoleState) => ConsoleState) => {
      setBusy(key);
      setNotice(null);
      const before = stateRef.current;
      const known = withOps(before);
      const shown = guess && known ? guess(known) : null;
      if (shown) take(shown);
      try {
        const reply = await run(sid ?? (await new Promise<string>((go, fail) => {
          waiting.current.push(go);
          setTimeout(() => fail(new ApiError(0, "network", "The service is still starting. Try again.")), OPEN_MS);
        })));
        take(reply);
        return reply;
      } catch (e) {
        if (shown && stateRef.current === shown) {
          stateRef.current = before;
          setState(before);
        }
        setNotice(e instanceof ApiError ? e.message : "That did not work. Try again.");
        return null;
      } finally {
        setBusy(null);
      }
    },
    [sid, take],
  );

  /** Leaves this district and opens a fresh one. */
  const restart = useCallback(() => {
    sessionStorage.removeItem(SESSION_KEY);
    stateRef.current = null;
    setState(null);
    setNotice(null);
    setSid(null);
  }, []);

  return { sid, state, offline, notice, busy, act, restart };
}

export type Session = ReturnType<typeof useSession>;
