"use client";

import { useState, useTransition } from "react";

/** Runs an admin action and keeps its error next to the button that was pressed. */
export function useAdminAction() {
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const run = (fn: () => Promise<{ error?: string }>, done?: () => void) =>
    start(async () => {
      setError("");
      const r = await fn().catch(() => ({ error: "Not saved. Check your connection and try again." }));
      if (r.error) setError(r.error);
      else done?.();
    });
  return { run, busy, error };
}
