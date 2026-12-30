"use client";

import { useEffect, useState } from "react";
import { BillDrawer } from "@/components/control/BillDrawer";
import { CallDialog } from "@/components/control/CallDialog";
import { Drawer } from "@/components/ui/Drawer";
import { api } from "@/lib/api";
import type { BillDetail } from "@/lib/types";
import { useConsole } from "./Session";

/** The open bill, on whichever screen it was opened, with the call to the village. */
export function BillHost() {
  const { sid, state, bill: billId, openBill, busy, act } = useConsole();
  const [detail, setDetail] = useState<BillDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [ringing, setRinging] = useState<{ url: string; billId: string; answered: number } | null>(null);
  const version = state?.version;

  // Read again whenever the district moves, so a call shows up as it happens.
  useEffect(() => {
    if (!sid || !billId) return;
    let live = true;
    api.bill(sid, billId).then(
      (d) => {
        if (!live) return;
        setDetail(d);
        setError(null);
      },
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [sid, billId, version, retry]);

  if (!billId || !state) return null;
  const shown = detail?.bill.id === billId ? detail : null;

  const call = async () => {
    if (!sid) return;
    try {
      const made = await api.startCall(sid, billId);
      setRinging({ url: new URL(made.url, window.location.origin).toString(), billId, answered: shown?.bill.answers.length ?? 0 });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <>
      <Drawer label="Trip bill" onClose={() => openBill(null)} bare>
        <BillDrawer
          key={billId}
          billId={billId}
          detail={shown}
          error={error}
          state={state}
          busy={busy}
          onClose={() => openBill(null)}
          onRetry={() => setRetry((n) => n + 1)}
          onDecide={async (action, note) => Boolean(await act("decide", (s) => api.decide(s, billId, action, note)))}
          onCall={call}
        />
      </Drawer>
      {ringing && shown && ringing.billId === billId && shown.bill.answers.length === ringing.answered && (
        <CallDialog
          url={ringing.url}
          village={shown.bill.village_name}
          attempt={shown.bill.answers.length + shown.bill.missed_calls + 1}
          onClose={() => setRinging(null)}
          onMissed={() => {
            setRinging(null);
            act("missed", (s) => api.missed(s, billId));
          }}
        />
      )}
    </>
  );
}
