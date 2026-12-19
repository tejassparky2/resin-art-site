"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Free, instant "on the base" preview: the design is cut out of its white
 * background in the browser and stood on a round plinth, with the customer's
 * base text engraved live as they type. Never spends an image credit.
 */
const SIZE = 900;
const PLINTH_TOP = 690;

type Cutout = { canvas: HTMLCanvasElement; width: number; height: number };

/** Flood-fill near-white pixels connected to the border → transparent. */
export function cutOutSubject(image: HTMLImageElement): Cutout | null {
  const scale = Math.min(1, 1024 / Math.max(image.naturalWidth || 1, image.naturalHeight || 1));
  const w = Math.max(1, Math.round((image.naturalWidth || 600) * scale));
  const h = Math.max(1, Math.round((image.naturalHeight || 600) * scale));
  const src = document.createElement("canvas");
  src.width = w;
  src.height = h;
  const ctx = src.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0, w, h);
  let data: ImageData;
  try {
    data = ctx.getImageData(0, 0, w, h);
  } catch {
    return null; // cross-origin without CORS: caller falls back to multiply blend
  }
  const px = data.data;
  const total = w * h;
  const seen = new Uint8Array(total);
  const stack = new Int32Array(total);
  let top = 0;
  const isPaper = (i: number) => {
    const o = i * 4;
    const r = px[o], g = px[o + 1], b = px[o + 2], a = px[o + 3];
    if (a < 16) return true;
    const lo = Math.min(r, g, b);
    return lo >= 230 && Math.max(r, g, b) - lo <= 24;
  };
  const push = (i: number) => {
    if (!seen[i] && isPaper(i)) {
      seen[i] = 1;
      stack[top++] = i;
    }
  };
  for (let x = 0; x < w; x++) {
    push(x);
    push((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    push(y * w);
    push(y * w + w - 1);
  }
  while (top > 0) {
    const i = stack[--top];
    const x = i % w;
    if (x > 0) push(i - 1);
    if (x < w - 1) push(i + 1);
    if (i >= w) push(i - w);
    if (i < total - w) push(i + w);
  }

  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let i = 0; i < total; i++) {
    if (seen[i]) {
      px[i * 4 + 3] = 0;
      continue;
    }
    // Feather pixels touching the removed background so edges aren't jaggy.
    const x = i % w;
    const y = (i - x) / w;
    const touches =
      (x > 0 && seen[i - 1]) || (x < w - 1 && seen[i + 1]) || (y > 0 && seen[i - w]) || (y < h - 1 && seen[i + w]);
    if (touches) {
      const o = i * 4;
      const lo = Math.min(px[o], px[o + 1], px[o + 2]);
      if (lo > 205) px[o + 3] = Math.max(0, Math.min(px[o + 3], (250 - lo) * 5.5));
    }
    if (px[i * 4 + 3] > 40) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < minX || maxY < minY) return null;
  ctx.putImageData(data, 0, 0);
  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;
  const out = document.createElement("canvas");
  out.width = cw;
  out.height = ch;
  out.getContext("2d")?.drawImage(src, minX, minY, cw, ch, 0, 0, cw, ch);
  return { canvas: out, width: cw, height: ch };
}

function draw(canvas: HTMLCanvasElement, image: HTMLImageElement, cutout: Cutout | null, baseText: string) {
  canvas.width = SIZE;
  canvas.height = SIZE;
  const c = canvas.getContext("2d");
  if (!c) return;

  const bg = c.createRadialGradient(450, 320, 40, 450, 420, 720);
  bg.addColorStop(0, "#ffffff");
  bg.addColorStop(0.6, "#f7f2e9");
  bg.addColorStop(1, "#ebe2d1");
  c.fillStyle = bg;
  c.fillRect(0, 0, SIZE, SIZE);

  const cx = 450;
  const rx = 290;
  const ry = 52;
  const depth = 96;

  // Floor shadow
  c.save();
  c.filter = "blur(18px)";
  c.fillStyle = "rgba(17,18,20,0.24)";
  c.beginPath();
  c.ellipse(cx, PLINTH_TOP + depth + 18, rx + 20, ry, 0, 0, Math.PI * 2);
  c.fill();
  c.restore();

  // Plinth side (cylinder wall)
  const side = c.createLinearGradient(cx - rx, 0, cx + rx, 0);
  side.addColorStop(0, "#0d0e10");
  side.addColorStop(0.45, "#2a2c31");
  side.addColorStop(1, "#0b0c0d");
  c.fillStyle = side;
  c.beginPath();
  c.moveTo(cx - rx, PLINTH_TOP);
  c.lineTo(cx - rx, PLINTH_TOP + depth);
  c.ellipse(cx, PLINTH_TOP + depth, rx, ry, 0, Math.PI, 0, true);
  c.lineTo(cx + rx, PLINTH_TOP);
  c.closePath();
  c.fill();

  // Top face
  const topFace = c.createLinearGradient(0, PLINTH_TOP - ry, 0, PLINTH_TOP + ry);
  topFace.addColorStop(0, "#3a3c42");
  topFace.addColorStop(1, "#1d1e21");
  c.fillStyle = topFace;
  c.beginPath();
  c.ellipse(cx, PLINTH_TOP, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = "rgba(201,169,110,0.35)";
  c.lineWidth = 3;
  c.beginPath();
  c.ellipse(cx, PLINTH_TOP, rx - 14, ry - 8, 0, 0, Math.PI * 2);
  c.stroke();

  // Figure
  c.save();
  c.shadowColor = "rgba(17,18,20,0.28)";
  c.shadowBlur = 18;
  c.shadowOffsetY = 8;
  const feetY = PLINTH_TOP + 10;
  if (cutout) {
    let fh = 610;
    let fw = (cutout.width / cutout.height) * fh;
    if (fw > 700) {
      fw = 700;
      fh = (cutout.height / cutout.width) * fw;
    }
    c.drawImage(cutout.canvas, cx - fw / 2, feetY - fh, fw, fh);
  } else {
    // Can't read pixels: multiply blend makes the white background vanish.
    const fh = 690;
    const fw = ((image.naturalWidth || 1) / (image.naturalHeight || 1)) * fh;
    c.globalCompositeOperation = "multiply";
    c.drawImage(image, cx - fw / 2, feetY - fh, fw, fh);
  }
  c.restore();

  // Engraved base text on the front of the plinth
  const text = baseText.trim();
  if (text) {
    let size = 50;
    do {
      c.font = `700 ${size}px ui-rounded, "Segoe UI", "Helvetica Neue", Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"`;
      if (c.measureText(text).width <= rx * 1.55) break;
      size -= 2;
    } while (size > 22);
    c.textAlign = "center";
    c.textBaseline = "middle";
    const ty = PLINTH_TOP + depth / 2 + ry * 0.45;
    c.fillStyle = "rgba(0,0,0,0.55)";
    c.fillText(text, cx, ty + 3);
    // Black base, white lettering — emoji keep their own colours.
    c.fillStyle = "#ffffff";
    c.fillText(text, cx, ty);
  }
}

export function BasePreview({
  imageUrl,
  baseText = "",
  className,
}: {
  imageUrl: string;
  baseText?: string;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [source, setSource] = useState<{ url: string; image: HTMLImageElement; cutout: Cutout | null } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (!cancelled) setSource({ url: imageUrl, image: img, cutout: cutOutSubject(img) });
    };
    img.onerror = () => {
      const plain = new window.Image();
      plain.onload = () => {
        if (!cancelled) setSource({ url: imageUrl, image: plain, cutout: null });
      };
      plain.src = imageUrl;
    };
    img.src = imageUrl;
    return () => {
      cancelled = true;
    };
  }, [imageUrl]);

  const ready = source?.url === imageUrl ? source : null;
  useEffect(() => {
    if (ref.current && ready) draw(ref.current, ready.image, ready.cutout, baseText);
  }, [ready, baseText]);

  return (
    <div className={cn("relative aspect-square overflow-hidden bg-[#f7f2e9]", className)}>
      <canvas
        ref={ref}
        role="img"
        aria-label={`Figurine on its base${baseText.trim() ? ` engraved “${baseText.trim()}”` : ""}`}
        data-testid="base-preview"
        className={cn("size-full transition-opacity duration-300", ready ? "opacity-100" : "opacity-0")}
      />
      {!ready && <div className="skeleton absolute inset-0" aria-hidden="true" />}
    </div>
  );
}
