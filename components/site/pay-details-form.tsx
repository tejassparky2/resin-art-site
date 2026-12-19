"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input, PhoneInput, Spinner, Textarea } from "@/components/ui/primitives";
import { OrderPhotos } from "@/components/site/order-photos";
import { INDIAN_STATES } from "@/lib/address";

/**
 * Asks a payment-link customer for the same details as the cart checkout
 * (contact, address, notes, need-by date, base text, photos) before the payment opens.
 */
export function PayDetailsForm({ orderId, name, phone, amountLabel, todayIso, savedBaseText, savedPhotos, hasDesign }: {
  orderId: string;
  name: string;
  phone: string;
  amountLabel: string;
  todayIso: string;
  /** Text for the base, if the owner or the customer already gave it. */
  savedBaseText: string;
  /** Photos already saved on this order. */
  savedPhotos: string[];
  /** The owner already added the design this customer approved. */
  hasDesign: boolean;
}) {
  const uid = useId();
  const router = useRouter();
  const [form, setForm] = useState({ name, phone, email: "", line1: "", line2: "", city: "", state: "", pincode: "", notes: "" });
  const [baseText, setBaseText] = useState(savedBaseText);
  const [photos, setPhotos] = useState(savedPhotos);
  const [uploading, setUploading] = useState(false);
  const [needBy, setNeedBy] = useState("");
  const [consent, setConsent] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const field = (k: keyof typeof form) => ({
    id: `${uid}-${k}`,
    value: form[k],
    disabled: saving,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
      const value = e.currentTarget.value;
      setForm((f) => ({ ...f, [k]: value }));
    },
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || uploading) return;
    setError("");
    setSaving(true);
    try {
      const res = await fetch(`/api/orders/${orderId}/details`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shipping: form, consent, marketing, photos, baseText, ...(needBy ? { needBy } : {}) }),
      });
      const data = (await res.json().catch(() => null)) as { ok: boolean; error?: string } | null;
      if (!data?.ok) {
        setError(data?.error ?? "Something went wrong. Please try again.");
        setSaving(false);
        return;
      }
      // The same page, now with the address saved, shows the payment.
      // Back to the top: the form is long, and the payment is shown at the top of the page.
      window.scrollTo({ top: 0, behavior: "instant" });
      router.replace(`/order/${orderId}/pay`);
      router.refresh();
    } catch {
      setError("Couldn't reach us. Check your connection and try again.");
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-8 space-y-5 rounded-3xl border border-border bg-surface p-5 text-left shadow-[var(--shadow-soft)] sm:p-6" aria-label="Delivery details" data-testid="pay-details">
      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-bold">Your details</legend>
        <Field label="WhatsApp number" htmlFor={`${uid}-phone`}><PhoneInput {...field("phone")} required /></Field>
        <Field label="Full name" htmlFor={`${uid}-name`}><Input {...field("name")} autoComplete="name" required maxLength={80} /></Field>
        <Field label="Email" optional htmlFor={`${uid}-email`}><Input {...field("email")} type="email" autoComplete="email" maxLength={120} /></Field>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-bold">Delivery address</legend>
        <Field label="House / flat, street" htmlFor={`${uid}-line1`}><Input {...field("line1")} autoComplete="address-line1" required maxLength={160} /></Field>
        <Field label="Area, landmark" optional htmlFor={`${uid}-line2`}><Input {...field("line2")} autoComplete="address-line2" maxLength={160} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="City" htmlFor={`${uid}-city`}><Input {...field("city")} autoComplete="address-level2" required maxLength={60} /></Field>
          <Field label="PIN code" htmlFor={`${uid}-pincode`}>
            <Input {...field("pincode")} autoComplete="postal-code" inputMode="numeric" pattern="[1-9][0-9]{5}" maxLength={6} required />
          </Field>
        </div>
        <Field label="State" htmlFor={`${uid}-state`}>
          <select
            {...field("state")}
            autoComplete="address-level1"
            required
            className="h-11 w-full rounded-xl border border-border bg-surface px-3 text-[15px] outline-none focus:border-primary focus:ring-4 focus:ring-primary/15"
          >
            <option value="">Choose your state</option>
            {INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Notes for us" optional htmlFor={`${uid}-notes`}><Textarea {...field("notes")} rows={2} maxLength={500} placeholder="Gift wrap, a message for them…" /></Field>
        <Field label="Need it by a date?" optional htmlFor={`${uid}-needby`}>
          <Input
            id={`${uid}-needby`}
            type="date"
            value={needBy}
            min={todayIso}
            disabled={saving}
            onChange={(e) => {
              const value = e.currentTarget.value;
              setNeedBy(value);
            }}
          />
          {needBy && <p className="mt-1 text-xs text-muted-foreground">We&apos;ll tell you on WhatsApp whether we can make it by then.</p>}
        </Field>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-bold">Your piece</legend>
        <Field label="Text on the base" optional htmlFor={`${uid}-base`}>
          <Input
            id={`${uid}-base`}
            value={baseText}
            maxLength={40}
            disabled={saving}
            placeholder="e.g. Happy Anniversary!"
            onChange={(e) => {
              const value = e.currentTarget.value;
              setBaseText(value);
            }}
          />
          <p className="mt-1 text-xs text-muted-foreground">Free black base · white text · emoji print in colour</p>
        </Field>
      </fieldset>

      <fieldset>
        <legend className="mb-1 text-sm font-bold">Your photos <span className="font-normal text-muted-foreground">(optional)</span></legend>
        <p className="mb-3 text-sm text-muted-foreground">
          {hasDesign
            ? "We already have your approved design. Add photos only if you want to send more."
            : "Add the photos for your piece, or the design you approved. You can also send them on WhatsApp."}
        </p>
        <OrderPhotos
          photos={photos}
          onAdd={(url) => setPhotos((p) => (p.includes(url) ? p : [...p, url]))}
          onRemove={(url) => setPhotos((p) => p.filter((x) => x !== url))}
          onBusy={setUploading}
          testId="pay-photos"
        />
      </fieldset>

      <Tick checked={consent} disabled={saving} onChange={setConsent}>I agree to receive WhatsApp messages about my order.</Tick>
      <div className="-mt-3">
        <Tick checked={marketing} disabled={saving} onChange={setMarketing}>
          Send me new designs &amp; offers <span className="text-xs">(optional)</span>
        </Tick>
      </div>

      {error && <p role="alert" className="rounded-2xl bg-[#fdf1f1] px-4 py-3 text-sm text-destructive">{error}</p>}
      <Button type="submit" size="lg" className="w-full" disabled={saving || uploading || !consent}>
        {(saving || uploading) && <Spinner className="size-4" />} {uploading ? "Uploading your photo…" : `Continue to pay ${amountLabel}`}
      </Button>
      {!consent && !saving && (
        <p className="-mt-2 text-center text-sm font-semibold text-accent">Tick &ldquo;I agree to receive WhatsApp messages&rdquo; above to continue.</p>
      )}
    </form>
  );
}

function Tick({ checked, disabled, onChange, children }: { checked: boolean; disabled: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="-mx-2 flex cursor-pointer items-start gap-3 rounded-2xl p-2 text-sm text-muted-foreground transition-colors active:bg-muted">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.currentTarget.checked)}
        className="mt-0.5 size-6 shrink-0 cursor-pointer accent-[var(--primary)]"
      />
      <span>{children}</span>
    </label>
  );
}

function Field({ label, htmlFor, optional, children }: { label: string; htmlFor: string; optional?: boolean; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="text-sm font-semibold">
        {label} {optional && <span className="font-normal text-muted-foreground">(optional)</span>}
      </label>
      {children}
    </div>
  );
}
