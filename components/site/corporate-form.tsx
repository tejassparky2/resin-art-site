"use client";

import { useId, useState } from "react";
import { CheckCircle2, MessageCircle } from "lucide-react";
import { newMetaEventId, track } from "@/components/site/analytics";
import { Button, buttonClass } from "@/components/ui/button";
import { Input, PhoneInput, Select, Spinner, Textarea } from "@/components/ui/primitives";
import { cn, normalizePhone, waLink } from "@/lib/utils";

/** The /corporate-gifts choices (no trademarked style names). Bulk pages pass their own list. */
export const CORPORATE_KINDS = [
  "Mini-me figurines of the team",
  "Bobblehead-style figurines",
  "Personalised name plates",
  "Pen stands with a mini-me",
  "Trophies and awards",
  "Award figurines of the winners",
  "Photo keychains",
  "Mascot or custom 3D model",
  "Mix of these",
];

/**
 * Corporate and bulk enquiry: saved + alerted to the owner, then the customer
 * continues on WhatsApp with the details pre-filled (their message opens the
 * free 24-hour reply window). Used on /corporate-gifts and on the bulk pages,
 * which pass their own choices, the page path (saved with the message) and
 * `bulk` (company optional, "Bulk enquiry" on WhatsApp).
 */
export function CorporateForm({
  teamWhatsapp,
  kinds = CORPORATE_KINDS,
  page = "/corporate-gifts",
  bulk = false,
}: {
  teamWhatsapp?: string;
  kinds?: string[];
  page?: string;
  bulk?: boolean;
}) {
  const uid = useId();
  const [form, setForm] = useState({ company: "", name: "", phone: "", email: "", kind: kinds[0] ?? "", quantity: "", needBy: "", message: "" });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const value = e.currentTarget.value;
    setForm((f) => ({ ...f, [k]: value }));
  };
  const field = (k: keyof typeof form) => ({ id: `${uid}-${k}`, value: form[k], onChange: set(k), disabled: sending });

  const opening = bulk || !form.company.trim() ? `Hi! Bulk enquiry${form.company.trim() ? ` from ${form.company.trim()}` : ""}` : `Hi! Corporate enquiry from ${form.company.trim()}`;
  const summary = `${opening}: ${form.quantity || "?"} × ${form.kind}${form.needBy ? `, needed by ${form.needBy}` : ""}. ${form.message}`.trim();
  const wa = teamWhatsapp ? waLink(teamWhatsapp, summary) : null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending) return;
    setError("");
    if (!normalizePhone(form.phone)) {
      setError("Please add a WhatsApp number we can reply to.");
      return;
    }
    setSending(true);
    const metaEventId = newMetaEventId("lead");
    try {
      const res = await fetch("/api/corporate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, page, metaEventId }) });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!data?.ok) {
        setError(data?.error ?? "Something went wrong. Please try again or message us on WhatsApp.");
        return;
      }
      track("generate_lead", { lead_type: "corporate", currency: "INR" }, { metaEventId });
      setDone(true);
    } catch {
      setError("Network problem. Please try again or message us on WhatsApp.");
    } finally {
      setSending(false);
    }
  };

  if (done) {
    return (
      <div className="rounded-3xl border border-mint/40 bg-mint-soft p-6 text-center" data-testid="corporate-done">
        <CheckCircle2 className="mx-auto size-8 text-[#0b7a5b]" />
        <p className="mt-2 text-lg font-semibold">Got it, {form.name.split(" ")[0]}. We&apos;ll reply on WhatsApp with a quote and timeline.</p>
        <p className="mt-1 text-sm text-muted-foreground">Want it faster? Send us the same details on WhatsApp now and we can start right away.</p>
        {wa && (
          <a href={wa} target="_blank" rel="noopener noreferrer" className={cn(buttonClass("whatsapp", "lg"), "mt-4")}>
            <MessageCircle /> Continue on WhatsApp
          </a>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-3xl border border-border bg-surface p-5 shadow-[var(--shadow-soft)] sm:p-6" data-testid="corporate-form">
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor={`${uid}-company`} className="text-sm font-semibold">
            {bulk ? (
              <>Company, team or event <span className="font-normal text-muted-foreground">(optional)</span></>
            ) : (
              "Company / team"
            )}
          </label>
          <Input {...field("company")} required={!bulk} maxLength={120} autoComplete="organization" />
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${uid}-name`} className="text-sm font-semibold">Your name</label>
          <Input {...field("name")} required maxLength={60} autoComplete="name" />
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${uid}-phone`} className="text-sm font-semibold">WhatsApp number</label>
          <PhoneInput {...field("phone")} required />
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${uid}-email`} className="text-sm font-semibold">Work email <span className="font-normal text-muted-foreground">(optional)</span></label>
          <Input {...field("email")} type="email" maxLength={120} autoComplete="email" />
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${uid}-kind`} className="text-sm font-semibold">What do you need?</label>
          <Select {...field("kind")}>
            {kinds.map((k) => (
              <option key={k} value={k}>{k}</option>
            ))}
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor={`${uid}-quantity`} className="text-sm font-semibold">How many?</label>
            <Input {...field("quantity")} type="number" min={1} max={100000} inputMode="numeric" required placeholder="e.g. 25" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor={`${uid}-needBy`} className="text-sm font-semibold">Needed by</label>
            <Input {...field("needBy")} type="date" />
          </div>
        </div>
      </div>
      <div className="space-y-1.5">
        <label htmlFor={`${uid}-message`} className="text-sm font-semibold">Anything else <span className="font-normal text-muted-foreground">({bulk ? "occasion, names, delivery city" : "occasion, logo, delivery city"})</span></label>
        <Textarea {...field("message")} rows={3} maxLength={2000} />
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Button type="submit" size="lg" disabled={sending}>
          {sending && <Spinner className="size-4" />} Get a quote
        </Button>
        {wa && (
          <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0b7a5b] underline underline-offset-4">
            <MessageCircle className="size-4" /> Or message us on WhatsApp
          </a>
        )}
      </div>
      <p className="text-xs text-muted-foreground">We reply within one working day with a per-piece price and a delivery date. No spam, ever.</p>
    </form>
  );
}
