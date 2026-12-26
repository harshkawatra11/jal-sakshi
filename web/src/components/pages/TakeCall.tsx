"use client";

import { PhoneCall } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, sessionEnded } from "@/lib/api";
import { SESSION_KEY } from "@/lib/useSession";

/** Opens the village's side of a call for a bill that is still waiting, in this tab's own session. */
export function TakeCall() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const open = async () => {
    setBusy(true);
    setProblem(null);
    try {
      let sid = sessionStorage.getItem(SESSION_KEY);
      let state = null;
      if (sid) {
        const reply = await api.poll(sid, -1).catch((e) => {
          if (sessionEnded(e)) return null;
          throw e;
        });
        state = reply && !("changed" in reply) ? reply : null;
      }
      if (!state) {
        const made = await api.createSession("storm");
        sid = made.sid;
        state = made.state;
        sessionStorage.setItem(SESSION_KEY, sid);
      }
      const waiting = state.bills.filter((b) => b.status === "waiting" && b.another_call);
      const bill = waiting.find((b) => b.village_id === "lanela") ?? waiting[0];
      if (!bill) {
        setProblem("No bill is waiting for a call right now. Open the control room to see them.");
        setBusy(false);
        return;
      }
      router.push((await api.startCall(sid!, bill.id)).url);
    } catch (e) {
      setProblem((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className="btn btn-quiet !min-h-11 !px-5 !text-base" disabled={busy} onClick={open}>
        <PhoneCall aria-hidden="true" weight="fill" />
        {busy ? "Ringing" : "Take a village call"}
      </button>
      <p role="status" className="basis-full text-sm text-madder-600 empty:hidden">
        {problem}
      </p>
    </>
  );
}
