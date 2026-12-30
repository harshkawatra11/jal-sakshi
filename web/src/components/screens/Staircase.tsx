"use client";

import { useRef } from "react";
import { useTip } from "@/components/ui/Tip";
import { kl } from "@/lib/ops";
import { localX } from "@/lib/pointer";
import { useSize } from "@/lib/useSize";

export interface Step {
  name: string;
  saves: number; // litres of unmet water this approval removes
}

/** Unmet water after each approval, in the order of the queue. Dragging the edge picks how many to approve. */
export function Staircase({ start, steps, pick, onPick }: { start: number; steps: Step[]; pick: number; onPick: (n: number) => void }) {
  const [ref, { w, h }] = useSize();
  const { over, tip } = useTip();
  const dragging = useRef(false);
  const n = steps.length;
  const left = steps.reduce<number[]>((a, s) => [...a, Math.max(0, a[a.length - 1] - s.saves)], [start]);
  const [T, B] = [13, 15];
  const cw = (w - 6) / (n + 1);
  const y = (l: number) => T + (1 - l / Math.max(1, start)) * (h - T - B);
  const at = (e: React.PointerEvent<SVGSVGElement>) => Math.max(0, Math.min(n, Math.round(localX(e) / cw - 0.5)));
  const word = (k: number) => (k === 0 ? "Approve nothing" : k === n ? "Approve the whole plan" : `Approve the first ${k}`);
  return (
    <div ref={ref} className="h-full min-w-0">
      {w > 0 && (
        <svg
          width={w}
          height={h}
          role="slider"
          tabIndex={0}
          aria-label="How many to approve"
          aria-valuemin={0}
          aria-valuemax={n}
          aria-valuenow={pick}
          aria-valuetext={`${word(pick)}, ${kl(left[pick])} unmet`}
          className="block cursor-ew-resize touch-none rounded-[4px] text-micro"
          onPointerDown={(e) => {
            dragging.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            onPick(at(e));
          }}
          onPointerMove={(e) => dragging.current && onPick(at(e))}
          onPointerUp={() => (dragging.current = false)}
          onPointerCancel={() => (dragging.current = false)}
          onKeyDown={(e) => {
            const to = { ArrowRight: pick + 1, ArrowUp: pick + 1, ArrowLeft: pick - 1, ArrowDown: pick - 1, Home: 0, End: n }[e.key];
            if (to === undefined) return;
            e.preventDefault();
            onPick(Math.max(0, Math.min(n, to)));
          }}
        >
          <line x1={0} x2={w} y1={h - B} y2={h - B} stroke="#c6cdd9" />
          {left.map((l, k) => {
            const on = k <= pick;
            return (
              <g key={k} {...over(k === 0 ? `Now: ${kl(start)} unmet in 72 h` : `${steps[k - 1].name} saves ${kl(steps[k - 1].saves)}. Then ${kl(l)} unmet`)}>
                <rect x={k * cw} y={0} width={cw} height={h} fill="transparent" />
                {k > 0 && <rect x={k * cw + 1} y={y(left[k - 1])} width={cw - 2} height={Math.max(0, y(l) - y(left[k - 1]))} rx={1.5} fill={on ? "#0f7c86" : "#cde6e8"} />}
                <rect x={k * cw + 1} y={y(l)} width={cw - 2} height={Math.max(0, h - B - y(l))} rx={1.5} fill={k === 0 ? "#b9484f" : on ? "#e6a9ab" : "#edf0f4"} />
              </g>
            );
          })}
          <g style={{ transform: `translateX(${(pick + 1) * cw}px)`, transition: "transform 150ms var(--ease-out)" }} pointerEvents="none">
            <line y1={2} y2={h - B} stroke="#182036" strokeWidth={1.5} x1={-0.75} x2={-0.75} />
            <circle cx={-0.75} cy={5} r={4.5} fill="#182036" stroke="#fff" strokeWidth={1.5} />
          </g>
          <text x={2} y={10} fill="#a62b32" fontWeight={500}>
            {kl(start)}
          </text>
          <text x={0} y={h - 2} fill="#596378">
            Now
          </text>
          <text x={w / 2} y={h - 2} textAnchor="middle" fill="#596378">
            Drag to choose how many to approve
          </text>
          <text x={w} y={h - 2} textAnchor="end" fill="#596378">
            Whole plan
          </text>
        </svg>
      )}
      {tip}
    </div>
  );
}
