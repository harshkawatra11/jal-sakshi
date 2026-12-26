"use client";

import { WifiSlash } from "@phosphor-icons/react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { AjrakhStrip } from "@/components/AjrakhStrip";
import { api } from "@/lib/api";
import type { BillDetail, State } from "@/lib/types";
import { useSession } from "@/lib/useSession";
import { BillDrawer } from "./BillDrawer";
import { CallDialog } from "./CallDialog";
import { Header } from "./Header";
import { SidePanel, type Tab } from "./SidePanel";
import { Strip } from "./Strip";
import { VillageList } from "./VillageList";

const MapView = dynamic(() => import("@/components/map/MapView"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-sm text-ink-500">Drawing the map</div>,
});

export function ControlRoom() {
  const { sid, state, offline, notice, busy, act } = useSession();
  const [village, setVillage] = useState<string | null>(null);
  const [trip, setTrip] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("plan");
  const [billId, setBillId] = useState<string | null>(null);
  const [detail, setDetail] = useState<BillDetail | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  // The open call, with how many answers the bill had when it was started.
  const [ringing, setRinging] = useState<{ url: string; billId: string; answered: number } | null>(null);
  const [hour, setHour] = useState<number | null>(null);

  // Says what a warning or a power cut did to the plan.
  const [effect, setEffect] = useState<string | null>(null);
  useEffect(() => {
    if (!effect) return;
    const timer = setTimeout(() => setEffect(null), 8000);
    return () => clearTimeout(timer);
  }, [effect]);
  const replanning = async (key: string, run: (sid: string) => Promise<State>) => {
    const before = state?.planned ?? [];
    const after = await act(key, run);
    if (!after || !before.length) return;
    // Trip ids are new after a redo, so trips are matched by village, well and hour.
    const sig = (t: State["planned"][number]) => `${t.village_id} ${t.well_id} ${t.depart_h.toFixed(2)}`;
    const was = new Set(before.map(sig));
    const changed = after.planned.filter((t) => !was.has(sig(t))).length;
    const flagged = after.planned.filter((t) => t.flag).length;
    setEffect(
      (changed ? `Plan redone: ${changed} trips have a new time or well.` : "No trip had to move.") +
        (flagged ? ` ${flagged} approved trips now need a look.` : ""),
    );
  };

  const version = state?.version;

  // The open bill is read again whenever the state moves, so a call shows up as it happens.
  useEffect(() => {
    if (!sid || !billId) return;
    let live = true;
    api.bill(sid, billId).then(
      (d) => {
        if (!live) return;
        setDetail(d);
        setDetailError(null);
      },
      (e: Error) => live && setDetailError(e.message),
    );
    return () => {
      live = false;
    };
  }, [sid, billId, version, retry]);

  const shown = detail && detail.bill.id === billId ? detail : null;

  const openBill = useCallback((id: string) => {
    setTrip(null);
    setVillage(null);
    setBillId(id);
  }, []);

  const callVillage = async () => {
    if (!sid || !billId) return;
    try {
      const made = await api.startCall(sid, billId);
      const url = new URL(made.url, window.location.origin).toString();
      setRinging({ url, billId, answered: shown?.bill.answers.length ?? 0 });
    } catch (e) {
      setDetailError((e as Error).message);
    }
  };

  return (
    <main className="room bg-cloth-50">
      <Header state={state} sid={sid} busy={busy} onTick={(h) => act(`tick-${h}`, (s) => api.tick(s, h))} />
      <AjrakhStrip className="a-trim" />

      <VillageList
        villages={state?.villages ?? null}
        selected={village}
        onSelect={(id) => {
          setTrip(null);
          setVillage(id);
        }}
      />

      <div className="a-map relative min-w-0 overflow-hidden">
        <MapView
          state={state}
          selectedVillage={shown ? shown.bill.village_id : village}
          selectedTrip={trip}
          claimed={shown?.route ?? null}
          previewHour={hour}
          onVillage={(id) => {
            setTrip(null);
            setVillage(id);
          }}
        />
        <div role="status" className="pointer-events-none absolute inset-x-0 top-2 z-10 flex flex-col items-center gap-1 px-3">
          {offline && (
            <p className="flex items-center gap-2 rounded-md bg-madder-600 px-3 py-1.5 text-sm font-semibold text-white">
              <WifiSlash aria-hidden="true" />
              Connection lost. Showing the last state and trying again.
            </p>
          )}
          {state?.notice && (
            <p className="rounded-md bg-stone-50 px-3 py-1.5 text-sm text-stone-800 shadow-lift">{state.notice}</p>
          )}
          {effect && <p className="rounded-md bg-indigo-900 px-3 py-1.5 text-sm text-white shadow-lift">{effect}</p>}
          {notice && <p className="rounded-md bg-indigo-900 px-3 py-1.5 text-sm text-white">{notice}</p>}
        </div>
      </div>

      <div className="a-side relative flex min-h-0 flex-col border-l border-line">
        <SidePanel
          state={state}
          tab={tab}
          busy={busy}
          selectedTrip={trip}
          onTab={setTab}
          onPlan={() => act("plan", (s) => api.plan(s))}
          onApprove={async (id) => {
            if (await act(`approve-${id}`, (s) => api.approve(s, id))) setTrip(id);
          }}
          onApproveMany={async (ids) => {
            await act("approve-many", (s) => api.approveMany(s, ids));
          }}
          onTrip={(id) => {
            setTrip(id);
            setVillage(state?.planned.find((t) => t.id === id)?.village_id ?? null);
          }}
          onBill={openBill}
          onPower={(wellId, on) => replanning("power", (s) => api.wellPower(s, wellId, on))}
        />
        {billId && state && (
          <BillDrawer
            key={billId}
            billId={billId}
            detail={shown}
            error={detailError}
            state={state}
            busy={busy}
            onClose={() => setBillId(null)}
            onRetry={() => setRetry((n) => n + 1)}
            onDecide={async (action, note) => Boolean(await act("decide", (s) => api.decide(s, billId, action, note)))}
            onCall={callVillage}
          />
        )}
      </div>

      <Strip
        state={state}
        hover={hour}
        busy={busy}
        selectedTrip={trip}
        onHover={setHour}
        onWarn={(w) => replanning("warn", (s) => api.warn(s, w))}
        onClear={() => replanning("warn", (s) => api.clearWarnings(s))}
      />

      {ringing && shown && ringing.billId === shown.bill.id && shown.bill.answers.length === ringing.answered && (
        <CallDialog
          url={ringing.url}
          village={shown.bill.village_name}
          attempt={shown.bill.answers.length + shown.bill.missed_calls + 1}
          onClose={() => setRinging(null)}
          onMissed={() => {
            setRinging(null);
            act("missed", (s) => api.missed(s, shown.bill.id));
          }}
        />
      )}
    </main>
  );
}
