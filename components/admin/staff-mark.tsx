"use client";

import { useEffect } from "react";

/**
 * Browsers signed in to Admin before the staff cookie existed (7 Dec 2026)
 * get it on their next admin page, so they stay uncounted after the 30-day
 * login ends.
 */
export function StaffMark() {
  useEffect(() => {
    if (/(?:^|;\s*)y3d_staff=/.test(document.cookie)) return;
    fetch("/staff-device", { method: "PUT" }).catch(() => {});
  }, []);
  return null;
}
