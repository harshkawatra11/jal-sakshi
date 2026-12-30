"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, sessionEnded } from "./api";
import type { State, Unchanged } from "./types";

export const POLL_MS = 1500;
export const SESSION_KEY = "jal-sakshi-console";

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
            if (!stop) setSid(kept);
          } else {
            const made = await api.createSession("storm");
            if (stop) return;
            sessionStorage.setItem(SESSION_KEY, made.sid);
            take(made.state);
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

  /** Runs one action. `key` names the button that shows as working. */
  const act = useCallback(
    async (key: string, run: (sid: string) => Promise<State>) => {
      if (!sid) return null;
      setBusy(key);
      setNotice(null);
      try {
        const reply = await run(sid);
        take(reply);
        return reply;
      } catch (e) {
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
