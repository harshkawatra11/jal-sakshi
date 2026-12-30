"use client";

import { CaretLeft, CaretRight } from "@phosphor-icons/react";
import { useState, type ReactNode } from "react";
import { useSize } from "@/lib/useSize";
import { Empty } from "./Panel";

const FOOT = 26;

/** A list that never scrolls: it shows as many whole rows as fit, and pages through the rest. */
export function Paged<T>({
  items,
  row,
  label,
  empty,
  children,
  className = "",
  foot,
}: {
  items: T[];
  row: number; // height of one row in pixels
  label: string;
  empty: ReactNode;
  children: (item: T, index: number) => ReactNode;
  className?: string;
  foot?: ReactNode;
}) {
  const [ref, { h }] = useSize();
  const [page, setPage] = useState(0);
  const all = Math.max(1, Math.floor(h / row));
  const many = items.length > all || Boolean(foot);
  const fit = many ? Math.max(1, Math.floor((h - FOOT) / row)) : all;
  const pages = Math.max(1, Math.ceil(items.length / fit));
  const at = Math.min(page, pages - 1);
  const from = at * fit;
  // Full pages share out the space that is left, so the block has no hole at its foot.
  const tall = items.length >= fit ? Math.min(row * 1.3, Math.floor((h - (many ? FOOT : 0)) / fit)) : row;
  return (
    <div ref={ref} className={`relative min-h-0 flex-1 ${className}`}>
      {h > 0 && (
        <div className="absolute inset-0 flex flex-col">
          {items.length === 0 ? (
            <Empty>{empty}</Empty>
          ) : (
            <ul aria-label={label} className="min-h-0 flex-1">
              {items.slice(from, from + fit).map((item, i) => (
                <li key={from + i} style={{ height: tall }} className="border-b border-line last:border-0">
                  {children(item, from + i)}
                </li>
              ))}
            </ul>
          )}
          {many && items.length > 0 && (
            <div className="flex h-[26px] shrink-0 items-center justify-between gap-2 text-note text-ink-500">
              <span className="min-w-0 truncate">{foot}</span>
              {pages > 1 && (
                <span className="ml-auto flex items-center gap-1">
                  <span className="mr-0.5 whitespace-nowrap">{from + 1} to {Math.min(items.length, from + fit)} of {items.length}</span>
                  {(
                    [
                      ["Previous", CaretLeft, at - 1, at === 0],
                      ["Next", CaretRight, at + 1, at === pages - 1],
                    ] as const
                  ).map(([name, Icon, to, off]) => (
                    <button
                      key={name}
                      type="button"
                      aria-label={`${name}: ${label}`}
                      disabled={off}
                      onClick={() => setPage(to)}
                      className="grid size-6 place-items-center rounded-[6px] text-indigo-900 hover:bg-cloth-50 disabled:opacity-35"
                    >
                      <Icon aria-hidden="true" size={12} weight="bold" />
                    </button>
                  ))}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
