"use client";

import { useState } from "react";
import { ExternalLink, Plus, Truck } from "lucide-react";
import { removeCourierAction, saveCourierAction, saveShippingAction } from "@/app/admin/shipping-actions";
import { Button, buttonClass } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/primitives";
import { trackUrl, type Courier } from "@/lib/couriers";
import { useAdminAction } from "@/lib/use-admin-action";
import { cn } from "@/lib/utils";

const Problem = ({ text }: { text: string }) => (text ? <p className="text-sm font-medium text-destructive" role="alert">{text}</p> : null);
const FIELD = "mt-1 h-11 text-base font-normal sm:h-10 sm:text-sm";

/** Opens the courier's own page with the number in it. The number is copied too, for sites that ask for it again. */
export function TrackButton({ courier, trackingId }: { courier: Courier | undefined; trackingId: string | null }) {
  const [copied, setCopied] = useState(false);
  const url = trackUrl(courier, trackingId);
  if (!url || !trackingId || !courier) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {copied && <span className="text-xs text-muted-foreground" role="status">Number copied</span>}
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => void navigator.clipboard?.writeText(trackingId).then(() => setCopied(true), () => undefined)}
        aria-label={`Track ${trackingId} on ${courier.name}`}
        className={cn(buttonClass("primary", "sm"), "h-11 px-5 text-base sm:h-9 sm:px-4 sm:text-sm")}
        data-testid="track"
      >
        <ExternalLink /> {courier.link.includes("{id}") ? "Track" : "Copy number and open site"}
      </a>
    </span>
  );
}

export function ShippingForm({ orderId, label, couriers, value, today, ship }: {
  orderId: string;
  label: string;
  couriers: string[];
  value: { courier: string | null; trackingId: string | null; sentOn: string | null };
  today: string;
  /** Saving also marks the order shipped. */
  ship: boolean;
}) {
  const { run, busy, error } = useAdminAction();
  const [form, setForm] = useState({ courier: value.courier ?? "", trackingId: value.trackingId ?? "", sentOn: value.sentOn ?? today });
  const names = value.courier && !couriers.includes(value.courier) ? [...couriers, value.courier] : couriers;
  return (
    <form
      className="grid gap-3 sm:grid-cols-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveShippingAction(orderId, form, ship));
      }}
    >
      <label className="text-sm font-semibold">
        Courier
        <Select value={form.courier} onChange={(e) => setForm({ ...form, courier: e.currentTarget.value })} required aria-label={`Courier for ${label}`} className={cn(FIELD, "w-full")}>
          <option value="">Pick one</option>
          {names.map((n) => <option key={n}>{n}</option>)}
        </Select>
      </label>
      <label className="text-sm font-semibold">
        Tracking number
        <Input value={form.trackingId} onChange={(e) => setForm({ ...form, trackingId: e.currentTarget.value })} maxLength={50} autoComplete="off" autoCapitalize="characters" aria-label={`Tracking number for ${label}`} className={FIELD} />
      </label>
      <label className="text-sm font-semibold">
        Sent on
        <Input type="date" value={form.sentOn} max={today} onChange={(e) => setForm({ ...form, sentOn: e.currentTarget.value })} required aria-label={`Sent on, ${label}`} className={FIELD} />
      </label>
      <div className="space-y-2 sm:col-span-3">
        <Button type="submit" size="sm" className="h-11 px-5 sm:h-9" disabled={busy}><Truck /> {ship ? "Save and mark shipped" : "Save shipping"}</Button>
        {ship && <p className="text-xs text-muted-foreground">The customer&apos;s order page will say it&apos;s on its way. It doesn&apos;t show the tracking number.</p>}
        <Problem text={error} />
      </div>
    </form>
  );
}

export function CourierList({ couriers }: { couriers: Courier[] }) {
  const { run, busy, error } = useAdminAction();
  const [name, setName] = useState("");
  const [link, setLink] = useState("");
  return (
    <div className="space-y-4">
      <ul className="divide-y divide-border text-sm">
        {couriers.map((c) => (
          <li key={c.name} className="flex flex-wrap items-start justify-between gap-2 py-2.5" data-testid="courier">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{c.name}</p>
              <p className="text-xs break-all text-muted-foreground">{c.link || "No tracking link"}</p>
            </div>
            <button type="button" disabled={busy} aria-label={`Remove ${c.name}`} onClick={() => window.confirm(`Remove ${c.name}? Orders already sent with it keep their number.`) && run(() => removeCourierAction(c.name))} className="cursor-pointer py-1 text-muted-foreground underline underline-offset-4">
              Remove
            </button>
          </li>
        ))}
      </ul>
      <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); run(() => saveCourierAction(name, link), () => { setName(""); setLink(""); }); }}>
        <Input value={name} onChange={(e) => setName(e.currentTarget.value)} placeholder="Courier name" maxLength={40} required aria-label="Courier name" className="h-11 text-base sm:h-10 sm:text-sm" />
        <Input value={link} onChange={(e) => setLink(e.currentTarget.value)} placeholder="https://… tracking page" maxLength={300} inputMode="url" aria-label="Tracking link" className="h-11 text-base sm:h-10 sm:text-sm" />
        <p className="text-xs text-muted-foreground">In the link, write {"{id}"} where the tracking number goes. Leave the link empty if there isn&apos;t one. Using a name from the list changes its link.</p>
        <Button type="submit" size="sm" variant="outline" disabled={busy}><Plus /> Save courier</Button>
        <Problem text={error} />
      </form>
    </div>
  );
}
