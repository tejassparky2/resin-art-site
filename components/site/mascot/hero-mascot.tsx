"use client";

import { useEffect, useRef, useState } from "react";
import { Hand } from "lucide-react";
import { PrintStage } from "@/components/site/print-stage";
import { cn } from "@/lib/utils";
import type { Mascot } from "./scene";

/**
 * The hero's live 3D mascot. three.js loads after the page is interactive;
 * until then (or if WebGL isn't available) the CSS print stage shows, so the
 * hero never looks empty. The whole figure is one big button: tap / click /
 * Enter makes Yo do the next trick.
 */
export function HeroMascot({ className, brandName = "Yours3D" }: { className?: string; brandName?: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mascotRef = useRef<Mascot | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [ready, setReady] = useState(false);
  const [line, setLine] = useState("");
  const [pokes, setPokes] = useState(0);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;
    let disposed = false;
    let visible = true;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      mascotRef.current?.setActive(visible);
    });
    io.observe(host);

    // Start the 3D scene only once the page has loaded and the browser is idle,
    // so it never competes with the first paint (Core Web Vitals).
    const whenIdle = () =>
      new Promise<void>((resolve) => {
        const idle = () =>
          "requestIdleCallback" in window ? window.requestIdleCallback(() => resolve(), { timeout: 2500 }) : setTimeout(resolve, 600);
        if (document.readyState === "complete") idle();
        else window.addEventListener("load", idle, { once: true });
      });
    whenIdle()
      .then(() => (disposed || softwareGl() ? Promise.reject(new Error("skip")) : import("./scene")))
      .then(({ createMascot }) => {
        if (disposed) return;
        const mascot = createMascot(canvas, host, {
          reducedMotion,
          brand: brandName,
          onReady: () => setReady(true),
          onSay: (text, holdMs) => {
            setLine(text);
            if (hideTimer.current) clearTimeout(hideTimer.current);
            hideTimer.current = setTimeout(() => setLine(""), holdMs);
          },
        });
        mascotRef.current = mascot;
        mascot.setActive(visible);
      })
      .catch(() => {
        // No WebGL, software-only WebGL, or the chunk failed — the CSS print stage stays.
      });

    return () => {
      disposed = true;
      io.disconnect();
      if (hideTimer.current) clearTimeout(hideTimer.current);
      mascotRef.current?.dispose();
      mascotRef.current = null;
    };
  }, []);

  return (
    <div ref={hostRef} data-testid="hero-mascot" data-ready={ready ? "" : undefined} className={cn("relative mx-auto aspect-square w-full", className)}>
      {!ready && (
        <div className="absolute inset-0 flex items-center justify-center">
          <PrintStage />
        </div>
      )}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={cn("absolute inset-0 size-full transition-opacity duration-300", ready ? "opacity-100" : "opacity-0")}
      />
      {/* speech bubble */}
      <p
        aria-live="polite"
        className={cn(
          "pointer-events-none absolute top-[3%] left-1/2 z-10 max-w-[85%] -translate-x-1/2 rounded-2xl border border-gold/30 bg-[#1b1c20] px-3.5 py-2 text-center text-[13px] leading-snug font-semibold text-primary-foreground shadow-[0_12px_30px_-12px_rgb(0_0_0/0.8)] transition-all duration-300 sm:text-sm",
          "after:absolute after:top-full after:left-1/2 after:-translate-x-1/2 after:border-[7px] after:border-transparent after:border-t-[#1b1c20]",
          line ? "translate-y-0 scale-100 opacity-100" : "translate-y-2 scale-95 opacity-0",
        )}
      >
        {line}
      </p>
      {ready && (
        <button
          type="button"
          onClick={() => {
            mascotRef.current?.poke();
            setPokes((n) => n + 1);
          }}
          aria-label={`Play with Yo, the ${brandName} figurine — each tap is a new trick`}
          className="absolute inset-x-[12%] top-[14%] bottom-[2%] z-0 cursor-pointer touch-pan-y rounded-[40%] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold"
        />
      )}
      {ready && pokes === 0 && (
        <span className="pointer-events-none absolute top-[calc(100%-0.5rem)] left-1/2 z-10 inline-flex -translate-x-1/2 animate-pulse items-center gap-1.5 rounded-full border border-gold/40 bg-[#1b1c20] px-3 py-1.5 text-xs font-semibold text-gold-light">
          <Hand className="size-3.5" /> Tap Yo
        </span>
      )}
    </div>
  );
}

/**
 * True when WebGL is drawn on the CPU (no usable GPU: SwiftShader, llvmpipe…).
 * There, building Yo's scene freezes the page for seconds, so the CSS print
 * stage is the better experience.
 */
function softwareGl(): boolean {
  try {
    const gl = document.createElement("canvas").getContext("webgl");
    if (!gl) return true;
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /swiftshader|llvmpipe|software|basic render/i.test(name);
  } catch {
    return true;
  }
}
