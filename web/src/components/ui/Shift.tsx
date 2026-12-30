import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import type { ReactNode } from "react";

/** A number a decision would move: what it is now, and what it becomes. */
export function Shift({ from, to, good = true, size = "body" }: { from: ReactNode; to: ReactNode; good?: boolean; size?: "body" | "title" | "figure" }) {
  const text = { body: "text-body font-medium", title: "text-title font-semibold", figure: "text-figure font-medium tracking-[-0.02em]" }[size];
  return (
    <span className={`inline-flex items-center whitespace-nowrap ${size === "figure" ? "gap-2" : "gap-1"} ${text}`}>
      <span className="text-ink-500">{from}</span>
      <ArrowRight aria-label="to" size={size === "figure" ? 16 : 11} weight="bold" className="text-ink-500" />
      <span className={good ? "text-water-700" : "text-madder-600"}>{to}</span>
    </span>
  );
}
