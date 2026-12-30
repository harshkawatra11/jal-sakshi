"use client";

import { X } from "@phosphor-icons/react";
import { useEffect, useRef, type ReactNode } from "react";

/** Detail over the screen, from the right. Focus goes in and comes back; Escape closes it. */
export function Drawer({
  label,
  onClose,
  children,
  bare = false,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
  bare?: boolean; // the content brings its own heading and close button
}) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    if (!bare) ref.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) close.current();
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      from?.focus();
    };
  }, [bare]);
  return (
    <>
      <div aria-hidden="true" className="fixed inset-0 z-40 bg-indigo-900/20" onClick={onClose} />
      <div
        ref={ref}
        {...(bare ? {} : { role: "dialog", "aria-label": label, tabIndex: -1 })}
        className="slide-in fixed inset-y-0 right-0 z-50 flex w-[min(480px,100vw)] flex-col bg-white shadow-lift outline-none"
      >
        {!bare && (
          <button type="button" aria-label="Close" onClick={onClose} className="btn absolute right-3 top-3 z-10 w-8 !px-0 text-ink-500 hover:bg-cloth-50">
            <X aria-hidden="true" />
          </button>
        )}
        {children}
      </div>
    </>
  );
}
