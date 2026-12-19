"use client";

import { useId, useState, useTransition } from "react";
import { ChevronDown, Pencil } from "lucide-react";
import { Badge, Spinner } from "@/components/ui/primitives";
import { cleanShipBy, shipByNote } from "@/lib/ship-by";
import { cn } from "@/lib/utils";

/**
 * One order in Admin → Orders: a short row, and everything else in a box that
 * opens with "Edit" (owner, 17 Dec 2026). The box (forms, photos, links) is only
 * built the first time it's opened, so the list stays quick; after that it stays
 * in the page while it's closed, so half-typed notes survive closing it.
 */
export function OrderRow({ thumb, number, badge, title, summary, plan, children }: {
  thumb: string;
  number: string;
  badge: React.ReactNode;
  title: string;
  summary: string;
  /** Ship-by date, for orders not sent yet. */
  plan?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(false);
  const box = useId();
  const toggle = () => {
    setSeen(true);
    setOpen((v) => !v);
  };
  return (
    <article className="rounded-2xl border border-border bg-surface shadow-[var(--shadow-soft)]" data-testid="admin-order">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3">
        <div className="flex min-w-0 flex-1 basis-72 items-center gap-3">
          <button type="button" onClick={toggle} tabIndex={-1} aria-hidden className="shrink-0 cursor-pointer">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={thumb} alt="" loading="lazy" className="size-14 rounded-xl border border-border bg-white object-contain" />
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-mono text-sm font-bold" data-testid="admin-order-number">{number}</span>
              {badge}
            </div>
            <p className={cn("text-sm font-semibold", !open && "truncate")}>{title}</p>
            <p className={cn("text-xs text-muted-foreground", !open && "truncate")} data-testid="admin-order-summary">{summary}</p>
          </div>
          <button
            type="button"
            onClick={toggle}
            aria-expanded={open}
            aria-controls={box}
            aria-label={`${open ? "Close" : "Edit"} order ${number}`}
            data-testid="order-edit"
            className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-border px-3.5 text-sm font-semibold hover:bg-muted"
          >
            {open ? <ChevronDown className="size-4 rotate-180" /> : <Pencil className="size-4" />} {open ? "Close" : "Edit"}
          </button>
        </div>
        {plan}
      </div>
      <div id={box} hidden={!open} className="border-t border-border p-4 sm:p-5">
        {seen && children}
      </div>
    </article>
  );
}

/** Pick the day to ship: saved as soon as it's chosen. */
export function ShipByField({ save: send, label, value, fallback = "", today, toShip }: { save: (day: string) => Promise<{ error?: string }>; label: string; value: string | null; /** The default date, back again when the field is cleared. */ fallback?: string; today: string; toShip: boolean }) {
  const [day, setDay] = useState(value ?? "");
  const [saved, setSaved] = useState(value ?? "");
  const [error, setError] = useState("");
  const [saving, start] = useTransition();

  const save = (next: string) => {
    if (next === saved) return;
    setError("");
    start(async () => {
      const r = await send(next).catch(() => ({ error: "Not saved. Check your connection and try again." }));
      if (r?.error) setError(r.error);
      else {
        setSaved(next || fallback);
        if (!next) setDay(fallback);
      }
    });
  };
  const note = saved ? shipByNote(saved, today) : null;

  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="ship-by">
      <label className="flex items-center gap-2 text-sm font-semibold whitespace-nowrap">
        Ship by
        <input
          type="date"
          value={day}
          aria-label={`Ship by date for ${label}`}
          onChange={(e) => {
            const next = e.currentTarget.value;
            setDay(next);
            if (cleanShipBy(next)) save(next); // a half-typed year isn't saved
          }}
          onBlur={() => {
            if (!day) save(""); // cleared
          }}
          className="h-10 w-38 rounded-xl border border-border bg-surface px-2.5 text-sm font-normal outline-none focus:border-primary focus:ring-4 focus:ring-primary/15"
        />
      </label>
      {saving ? (
        <Spinner className="size-4" />
      ) : note ? (
        <Badge tone={note.tone} data-testid="ship-by-note">{note.text}</Badge>
      ) : (
        toShip && <span className="text-xs text-muted-foreground" data-testid="ship-by-note">No date yet</span>
      )}
      {error && <span className="text-xs font-medium text-destructive" role="alert">{error}</span>}
    </div>
  );
}
