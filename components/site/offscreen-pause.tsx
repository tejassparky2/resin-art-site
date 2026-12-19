"use client";

import { useEffect, useRef } from "react";

/**
 * Pauses every CSS animation inside while the block is off screen (Chrome
 * keeps ticking infinite animations that nobody can see). See
 * [data-offscreen] in globals.css.
 */
export function OffscreenPause({ children, className }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) delete el.dataset.offscreen;
      else el.dataset.offscreen = "";
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
