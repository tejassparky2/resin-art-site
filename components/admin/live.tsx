"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, BellRing } from "lucide-react";

/**
 * Keeps the follow-up queue fresh (refresh every 30s) and, when allowed,
 * raises a browser notification when a new lead/order/handoff appears.
 */
export function AdminLive({ keys }: { keys: string[] }) {
  const router = useRouter();
  const previous = useRef<Set<string> | null>(null);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported" | "loading">("loading");

  useEffect(() => {
    const t = setTimeout(() => setPermission("Notification" in window ? Notification.permission : "unsupported"), 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    // Not while the page is in the background, unless it has to raise notifications from there.
    const idle = () => document.hidden && permission !== "granted";
    let last = Date.now();
    const refresh = () => {
      if (idle() || Date.now() - last < 30_000) return;
      last = Date.now();
      router.refresh();
    };
    const t = setInterval(refresh, 31_000);
    document.addEventListener("visibilitychange", refresh); // back on the page: fresh at once
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router, permission]);

  useEffect(() => {
    const next = new Set(keys);
    const prev = previous.current;
    if (prev && permission === "granted") {
      const fresh = keys.filter((k) => !prev.has(k)).length;
      if (fresh > 0) {
        new Notification(fresh === 1 ? "New customer to follow up" : `${fresh} customers to follow up`, {
          body: "Open the admin dashboard to see who needs a message.",
          icon: "/android-chrome-192x192.png",
        });
      }
    }
    previous.current = next;
  }, [keys, permission]);

  if (permission === "default") {
    return (
      <button
        type="button"
        onClick={async () => setPermission(await Notification.requestPermission())}
        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 text-xs font-semibold hover:bg-muted"
      >
        <Bell className="size-3.5" /> Enable alerts
      </button>
    );
  }
  if (permission === "granted") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-mint">
        <BellRing className="size-3.5" /> Alerts on · refreshes every 30s
      </span>
    );
  }
  return <span className="text-xs text-muted-foreground">Refreshes every 30s</span>;
}
