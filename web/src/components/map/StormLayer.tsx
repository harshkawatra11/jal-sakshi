"use client";

import { useEffect, useRef } from "react";

/** Sand moving with the real wind direction. Density follows the storm risk of the hour shown. */
export function StormLayer({ risk, from }: { risk: number; from: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const { clientWidth: w, clientHeight: h } = canvas;
    canvas.width = w;
    canvas.height = h;
    const count = risk < 0.1 ? 0 : Math.round(risk * risk * 420);
    if (!count || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // Wind direction is where it comes from; the sand travels the other way.
    const to = ((from + 180) * Math.PI) / 180;
    const vx = Math.sin(to);
    const vy = -Math.cos(to);
    const grains = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      s: 0.6 + Math.random() * 1.4,
    }));
    let frame = 0;
    let last = performance.now();
    const draw = (t: number) => {
      const step = Math.min(50, t - last) * 0.06 * (0.8 + risk * 2);
      last = t;
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = "rgba(168, 118, 32, 0.45)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (const g of grains) {
        g.x = (g.x + vx * step * g.s + w) % w;
        g.y = (g.y + vy * step * g.s + h) % h;
        ctx.moveTo(g.x, g.y);
        ctx.lineTo(g.x - vx * 7 * g.s, g.y - vy * 7 * g.s);
      }
      ctx.stroke();
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      ctx.clearRect(0, 0, w, h);
    };
  }, [risk, from]);

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[2]">
      <div className="absolute inset-0 bg-stone-400 transition-opacity duration-200" style={{ opacity: risk * 0.14 }} />
      <div className="storm-hatch absolute inset-0" style={{ opacity: risk >= 0.1 ? risk : 0 }} />
      <canvas ref={ref} className="storm-canvas absolute inset-0 h-full w-full" />
    </div>
  );
}
