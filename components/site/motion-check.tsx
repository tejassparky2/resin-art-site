"use client";

import { useEffect, useRef } from "react";

/**
 * /motion-check — shows what this phone tells websites about motion and 3D
 * support, plus live test animations. Free (no AI calls); not indexed.
 */
export function MotionCheck() {
  const out = useRef<HTMLDListElement>(null);

  useEffect(() => {
    const el = out.current;
    if (!el) return;
    let gyroEvents = 0;
    const onOrient = () => (gyroEvents += 1);
    window.addEventListener("deviceorientation", onOrient);
    const chrome = /Chrome\/(\d+)/.exec(navigator.userAgent)?.[1];
    const render = () => {
      const rows: [string, string, boolean][] = [
        ["Reduce motion is ON", matchMedia("(prefers-reduced-motion: reduce)").matches ? "YES — animations are switched off" : "no", !matchMedia("(prefers-reduced-motion: reduce)").matches],
        ["Scroll animations supported", CSS.supports("animation-timeline: view()") ? "yes" : "no", CSS.supports("animation-timeline: view()")],
        ["Touch screen", matchMedia("(hover: none) and (pointer: coarse)").matches ? "yes" : "no", true],
        ["Tilt sensor readings", gyroEvents > 0 ? `yes (${gyroEvents})` : "none yet — tilt your phone", gyroEvents > 0],
        ["Chrome version", chrome ?? "not Chrome", !chrome || Number(chrome) >= 115],
        ["Screen", `${innerWidth}×${innerHeight} @${devicePixelRatio}x`, true],
        ["Browser", navigator.userAgent, true],
      ];
      el.innerHTML = rows
        .map(([k, v, okay]) => `<dt class="text-xs text-muted-foreground">${k}</dt><dd class="mb-3 font-semibold break-words ${okay ? "" : "text-destructive"}">${v.replace(/</g, "&lt;")}</dd>`)
        .join("");
    };
    render();
    const t = window.setInterval(render, 800);
    return () => {
      window.clearInterval(t);
      window.removeEventListener("deviceorientation", onOrient);
    };
  }, []);

  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <h1 className="text-2xl font-semibold">Display check</h1>
      <p className="mt-1 text-sm text-muted-foreground">Take a screenshot of this page and send it to us.</p>
      <div className="mt-6 flex items-center gap-6 rounded-3xl border border-border bg-surface p-5">
        <div className="size-14 animate-spin rounded-xl bg-gold [animation-duration:2s]" />
        <p className="text-sm">If this gold square is <b>spinning</b>, animations work on this phone.</p>
      </div>
      <dl ref={out} className="mt-6 rounded-3xl border border-border bg-surface p-5 text-sm" />
    </div>
  );
}
