"use client";

import { useCallback, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

type At = { x: number; y: number; body: ReactNode } | null;

/** One floating note for a chart. Give `over(...)` to every mark; it also follows keyboard focus. */
export function useTip() {
  const [at, setAt] = useState<At>(null);
  const over = useCallback(
    (body: ReactNode) => ({
      onPointerMove: (e: React.PointerEvent) => setAt({ x: e.clientX, y: e.clientY, body }),
      onPointerLeave: () => setAt(null),
      onFocus: (e: React.FocusEvent) => {
        const r = e.currentTarget.getBoundingClientRect();
        setAt({ x: r.left + r.width / 2, y: r.top, body });
      },
      onBlur: () => setAt(null),
    }),
    [],
  );
  const tip =
    at &&
    createPortal(
      <div
        role="tooltip"
        className="pointer-events-none fixed z-[70] max-w-64 rounded-md bg-indigo-900 px-2.5 py-1.5 text-[12.5px] leading-snug text-white shadow-lift"
        style={{
          left: Math.min(at.x + 14, window.innerWidth - 268),
          top: at.y > window.innerHeight - 130 ? undefined : at.y + 14,
          bottom: at.y > window.innerHeight - 130 ? window.innerHeight - at.y + 10 : undefined,
        }}
      >
        {at.body}
      </div>,
      document.body,
    );
  return { over, tip, hide: () => setAt(null) };
}
