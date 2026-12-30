"use client";

import { useCallback } from "react";
import { api } from "@/lib/api";
import { plural } from "@/lib/ops";
import type { Recommendation } from "@/lib/types";
import { useConsole } from "./Session";

/** The engineer's yes or no to one recommendation. Bills are opened, never settled from a list. */
export function useAnswer() {
  const { act, openBill, openRec, say } = useConsole();
  return useCallback(
    async (rec: Recommendation, action: "approve" | "reject", note = "") => {
      if (rec.bill_id) return openBill(rec.bill_id);
      const after = await act(`rec-${rec.id}`, (s) => api.recommend(s, rec.id, action, note));
      if (!after) return;
      openRec(null);
      say(
        action === "reject"
          ? "Set aside. The plan stays as it was."
          : rec.kind === "dispatch"
            ? `${plural(rec.trip_ids.length, "trip")} approved.`
            : rec.kind === "replan"
              ? "The new plan is in force."
              : "Done.",
      );
    },
    [act, openBill, openRec, say],
  );
}
