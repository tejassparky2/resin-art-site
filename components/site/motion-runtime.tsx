"use client";

import { useEffect } from "react";

/**
 * Page motion that works in every browser (no scroll-timeline needed):
 *  - .y3d-reveal   gets [data-in] the first time it scrolls into view (content is never hidden)
 *  - .y3d-spin     turns in 3D as its section scrolls by (--spin-p 0…1)
 *  - .y3d-parallax drifts against the scroll inside its frame (--par -1…1)
 * Everything is transform/opacity driven by a passive scroll + one rAF.
 * Re-runs on every page (mounted from the site template). Nothing happens
 * with reduced motion — content is simply shown.
 */
export function MotionRuntime() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const root = document.documentElement;
    root.classList.add("y3d-js");

    // 1) Reveal once in view
    const reveals = Array.from(document.querySelectorAll<HTMLElement>(".y3d-reveal:not([data-in])"));
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          (e.target as HTMLElement).dataset.in = "";
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
    );
    reveals.forEach((el) => io.observe(el));

    // 2) + 3) Scroll-linked spin and parallax
    const spins = Array.from(document.querySelectorAll<HTMLElement>(".y3d-spin"));
    const pars = Array.from(document.querySelectorAll<HTMLElement>(".y3d-parallax"));
    let frame = 0;
    const update = () => {
      frame = 0;
      const vh = window.innerHeight;
      for (const el of spins) {
        const box = (el.closest("section") ?? el).getBoundingClientRect();
        const p = Math.min(1, Math.max(0, -box.top / Math.max(1, box.height * 0.8)));
        el.style.setProperty("--spin-p", p.toFixed(3));
      }
      for (const el of pars) {
        const r = el.getBoundingClientRect();
        if (r.bottom < -100 || r.top > vh + 100) continue;
        const p = ((r.top + r.height / 2) - vh / 2) / (vh / 2 + r.height / 2);
        el.style.setProperty("--par", Math.max(-1, Math.min(1, p)).toFixed(3));
      }
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    if (spins.length || pars.length) {
      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("resize", onScroll, { passive: true });
    }
    return () => {
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return null;
}
