"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Smartphone } from "lucide-react";

/**
 * Phone tilt → 3D. One shared deviceorientation listener writes --tilt-x /
 * --tilt-y (about -10…10) onto the few elements that use them (.y3d-tilt,
 * .y3d-gyro), at most once per frame — never on <html>, which would restyle
 * the whole page every frame.
 *
 * We listen right away on every touch phone. Android sends readings without
 * asking; iOS sends nothing until the visitor allows motion, so if no reading
 * arrives shortly, a "Tilt to explore" button asks (needs a tap).
 */
type PermissionApi = { requestPermission?: () => Promise<"granted" | "denied"> };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const subscribers = new Set<() => void>();
const notify = () => subscribers.forEach((fn) => fn());
let started = false;
let receiving = false;
let waitedForReadings = false;

function wantsMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    "DeviceOrientationEvent" in window &&
    window.matchMedia("(hover: none) and (pointer: coarse)").matches &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function start() {
  if (started) return;
  started = true;
  let rest: number | null = null; // how the phone is usually held (beta)
  let tx = 0;
  let ty = 0;
  let x = 0;
  let y = 0;
  let frame = 0;
  const paint = () => {
    frame = 0;
    x += (tx - x) * 0.35;
    y += (ty - y) * 0.35;
    document.querySelectorAll<HTMLElement>(".y3d-tilt, .y3d-gyro").forEach((el) => {
      el.style.setProperty("--tilt-x", x.toFixed(2));
      el.style.setProperty("--tilt-y", y.toFixed(2));
    });
    if (Math.abs(tx - x) > 0.05 || Math.abs(ty - y) > 0.05) frame = requestAnimationFrame(paint);
  };
  window.addEventListener(
    "deviceorientation",
    (e) => {
      if (e.beta == null || e.gamma == null) return;
      if (!receiving) {
        receiving = true;
        document.documentElement.dataset.gyro = "";
        notify();
      }
      rest = rest == null ? e.beta : rest * 0.98 + e.beta * 0.02; // slowly follows posture
      tx = clamp(e.gamma / 3, -10, 10);
      ty = clamp((rest - e.beta) / 3, -10, 10);
      if (!frame) frame = requestAnimationFrame(paint);
    },
    { passive: true },
  );
  window.setTimeout(() => {
    waitedForReadings = true;
    notify();
  }, 1200);
}

/** Starts listening on touch phones (no-op elsewhere or with reduced motion). */
export function GyroAuto() {
  useEffect(() => {
    if (wantsMotion()) start();
  }, []);
  return null;
}

function subscribe(fn: () => void) {
  subscribers.add(fn);
  return () => subscribers.delete(fn);
}

/** Shown only where motion needs permission (iPhone): one tap, then the 3D follows the phone. */
export function TiltButton({ className }: { className?: string }) {
  const show = useSyncExternalStore(
    subscribe,
    () => waitedForReadings && !receiving && wantsMotion() && typeof (window.DeviceOrientationEvent as unknown as PermissionApi).requestPermission === "function",
    () => false,
  );
  if (!show) return null;
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        try {
          await (window.DeviceOrientationEvent as unknown as PermissionApi).requestPermission?.();
        } catch {
          // dismissed — nothing to do
        }
      }}
    >
      <Smartphone className="size-3.5" /> Tilt to explore
    </button>
  );
}
