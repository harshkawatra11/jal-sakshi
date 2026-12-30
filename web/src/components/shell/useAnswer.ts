"use client";

import { useCallback } from "react";
import { api } from "@/lib/api";
import { approved } from "@/lib/approve";
import { plural } from "@/lib/ops";
import type { Recommendation } from "@/lib/types";
import { useConsole } from "./Session";

/** The engineer's yes or no to one recommendation. Bills are opened, never settled from a list. */
export function useAnswer() {
  const { act, openBill, openRec, say } = useConsole();
  return useCallback(
    async (rec: Recommendation, action: "approve" | "reject", note = "") => {
      if (rec.bill_id) return openBill(rec.bill_id);
      // Approving trips shows at once. If the service refuses, the list goes back to what it was and says why.
      const quick = action === "approve" && rec.kind === "dispatch";
      if (quick) openRec(null);
      const after = await act(`rec-${rec.id}`, (s) => api.recommend(s, rec.id, action, note), quick ? (s) => approved(s, [rec]) : undefined);
      if (!after) return;
      if (!quick) openRec(null);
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
