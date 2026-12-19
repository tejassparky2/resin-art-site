"use client";

import { useEffect } from "react";
import { syncCart, useCart } from "@/components/site/cart";

/** Mirrors cart changes to the server a moment after they happen. */
export function CartSync() {
  const lines = useCart();
  useEffect(() => {
    const t = window.setTimeout(() => void syncCart(), 700);
    return () => window.clearTimeout(t);
  }, [lines]);
  return null;
}
