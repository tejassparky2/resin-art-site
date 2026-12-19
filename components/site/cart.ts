"use client";

import { useSyncExternalStore } from "react";
import { cleanPhotos, MAX_PHOTOS } from "@/lib/order-photos";

/**
 * The shopping cart lives in this browser (localStorage) — no login needed.
 * It only remembers *what* was chosen; prices always come from the catalog,
 * and the server re-prices everything at checkout.
 */
/** `photos`: the customer's photos for this piece (the team designs from them). */
export type CartLine = { productId: string; sizeId: string; qty: number; baseText: string; photos: string[] };

const KEY = "yours3d-cart-v1";
const MAX_QTY = 50;
const MAX_LINES = 20;
const EMPTY: CartLine[] = [];
const listeners = new Set<() => void>();
let cacheRaw: string | null = null;
let cache: CartLine[] = EMPTY;

function read(): CartLine[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    return cache; // storage blocked: keep the in-memory cart
  }
  if (raw === cacheRaw) return cache;
  cacheRaw = raw;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    cache = Array.isArray(parsed)
      ? parsed
          .filter((l): l is CartLine => typeof l?.productId === "string" && typeof l?.sizeId === "string")
          .map((l) => ({ ...l, qty: Math.min(MAX_QTY, Math.max(1, Math.floor(Number(l.qty) || 1))), baseText: String(l.baseText ?? "").slice(0, 40), photos: cleanPhotos(l.photos) }))
          .slice(0, MAX_LINES)
      : EMPTY;
  } catch {
    cache = EMPTY;
  }
  return cache;
}

function write(lines: CartLine[]) {
  cache = lines;
  cacheRaw = JSON.stringify(lines);
  try {
    window.localStorage.setItem(KEY, cacheRaw);
  } catch {
    // private mode / storage full: the cart still works for this page view
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => e.key === KEY && listener();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useCart(): CartLine[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

export function cartCount(lines: CartLine[]): number {
  return lines.reduce((n, l) => n + l.qty, 0);
}

export const cart = {
  /** With photos it's always its own line (a different person/design); without, it merges into a plain line. */
  add(productId: string, sizeId: string, photos: string[] = []) {
    const lines = read();
    const clean = cleanPhotos(photos);
    const i = clean.length ? -1 : lines.findIndex((l) => l.productId === productId && l.sizeId === sizeId && !l.baseText && !l.photos.length);
    if (i >= 0) {
      write(lines.map((l, j) => (j === i ? { ...l, qty: Math.min(MAX_QTY, l.qty + 1) } : l)));
    } else if (lines.length < MAX_LINES) {
      write([...lines, { productId, sizeId, qty: 1, baseText: "", photos: clean }]);
    }
  },
  /** Several of one plain design at once (bulk pages: "Add 10 keychains"); merges into a plain line like `add`. */
  addQty(productId: string, sizeId: string, qty: number) {
    const lines = read();
    const n = Math.min(MAX_QTY, Math.max(1, Math.floor(qty)));
    const i = lines.findIndex((l) => l.productId === productId && l.sizeId === sizeId && !l.baseText && !l.photos.length);
    if (i >= 0) {
      write(lines.map((l, j) => (j === i ? { ...l, qty: Math.min(MAX_QTY, Math.max(l.qty, n)) } : l)));
    } else if (lines.length < MAX_LINES) {
      write([...lines, { productId, sizeId, qty: n, baseText: "", photos: [] }]);
    }
  },
  addPhoto(index: number, url: string) {
    write(read().map((l, i) => (i === index ? { ...l, photos: cleanPhotos([...l.photos, url]).slice(0, MAX_PHOTOS) } : l)));
  },
  removePhoto(index: number, url: string) {
    write(read().map((l, i) => (i === index ? { ...l, photos: l.photos.filter((p) => p !== url) } : l)));
  },
  setQty(index: number, qty: number) {
    write(read().map((l, i) => (i === index ? { ...l, qty: Math.min(MAX_QTY, Math.max(1, qty)) } : l)));
  },
  setBaseText(index: number, baseText: string) {
    write(read().map((l, i) => (i === index ? { ...l, baseText: baseText.slice(0, 40) } : l)));
  },
  remove(index: number) {
    write(read().filter((_, i) => i !== index));
  },
  clear() {
    write([]);
  },
  replace(lines: (Omit<CartLine, "photos"> & { photos?: string[] })[]) {
    write(lines.slice(0, MAX_LINES).map((l) => ({ ...l, photos: cleanPhotos(l.photos) })));
  },
};

/** Tell the server about this cart (funnel stats, abandoned-cart follow-up). Never throws. */
let lastSynced: string | null = null;
export async function syncCart(extra: { checkout?: boolean; contact?: { name: string; phone: string } } = {}): Promise<void> {
  const lines = read();
  const body = JSON.stringify({ lines, ...extra });
  if (!extra.checkout && !extra.contact) {
    const json = JSON.stringify(lines);
    if (json === (lastSynced ?? "[]")) return;
    lastSynced = json;
  }
  try {
    await fetch("/api/cart", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true });
  } catch {
    // offline — the next change syncs again
  }
}
