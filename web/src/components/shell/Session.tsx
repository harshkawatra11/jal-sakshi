"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { withOps } from "@/lib/ops";
import type { ConsoleState } from "@/lib/types";
import { useHydrated } from "@/lib/useHydrated";
import { useSession, type Session } from "@/lib/useSession";
import { whenIdle } from "@/lib/idle";
import { warmScreens, warmState } from "@/lib/warm";

interface Console extends Omit<Session, "state"> {
  state: ConsoleState | null;
  /** The village every screen is looking at. The one most at risk until someone picks another. */
  village: string | null;
  pickVillage: (id: string | null) => void;
  trip: string | null;
  pickTrip: (id: string | null) => void;
  bill: string | null;
  openBill: (id: string | null) => void;
  rec: string | null;
  openRec: (id: string | null) => void;
  said: string | null;
  say: (text: string) => void;
}

const Context = createContext<Console | null>(null);

const BLANK = { sid: null, state: null, offline: false, notice: null, busy: null, village: null, trip: null, bill: null, rec: null, said: null };

export function useConsole(): Console {
  const c = useContext(Context);
  if (!c) throw new Error("useConsole needs the console around it");
  // The server draws the console with no district, so each part starts from the same empty state.
  return useHydrated() ? c : { ...c, ...BLANK };
}

/** One district for the whole console, kept while the engineer moves between screens. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const session = useSession();
  const state = withOps(session.state);
  const [village, pickVillage] = useState<string | null>(null);
  const [trip, pickTrip] = useState<string | null>(null);
  const [bill, setBill] = useState<string | null>(null);
  const [rec, setRec] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);

  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(null), 7000);
    return () => clearTimeout(timer);
  }, [said]);

  const openBill = useCallback((id: string | null) => {
    setRec(null);
    setBill(id);
  }, []);
  const openRec = useCallback((id: string | null) => {
    setBill(null);
    setRec(id);
  }, []);

  const value = useMemo(
    () => ({ ...session, state, village, pickVillage, trip, pickTrip, bill, openBill, rec, openRec, said, say: setSaid }),
    [session, state, village, trip, bill, openBill, rec, openRec, said],
  );
  return <Context value={value}>{children}</Context>;
}

/** Reads ahead for the screens and drawers that may be opened next. */
export function ReadAhead() {
  const { sid, state } = useConsole();
  const version = state?.version;
  const first = useRef<number | undefined>(undefined);
  useEffect(() => {
    first.current = version;
  }, [version]);
  useEffect(() => (sid ? whenIdle(() => first.current !== undefined && warmScreens(sid, first.current)) : undefined), [sid]);
  useEffect(() => {
    if (!sid || version === undefined) return;
    const timer = setTimeout(() => warmState(sid, version), 250);
    return () => clearTimeout(timer);
  }, [sid, version]);
  return null;
}

/** Moving to another screen closes whatever was open over the last one. */
export function CloseOnMove() {
  const path = usePathname();
  const { openBill, openRec, pickTrip } = useConsole();
  useEffect(() => {
    openBill(null);
    openRec(null);
    pickTrip(null);
  }, [path, openBill, openRec, pickTrip]);
  return null;
}
