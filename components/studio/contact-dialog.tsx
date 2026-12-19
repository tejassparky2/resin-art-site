"use client";

import { useState, type FormEvent } from "react";
import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input, PhoneInput, Spinner } from "@/components/ui/primitives";
import { normalizePhone } from "@/lib/utils";

/**
 * Asked once, right before the first photo upload: previews take a couple of
 * minutes, and with a number the team can help if the customer wanders off.
 */
export function ContactDialog({
  open,
  brandName,
  onSave,
  onCancel,
}: {
  open: boolean;
  brandName: string;
  onSave: (whatsapp: string, name: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [consent, setConsent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const phone = normalizePhone(whatsapp);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!phone || !consent || saving) return;
    setSaving(true);
    setError(null);
    try {
      await onSave(phone, name.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your number.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && onCancel()}>
      <DialogContent>
        <form onSubmit={submit} className="space-y-3.5">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-mint-soft text-mint">
              <MessageCircle className="size-5" />
            </div>
            <div className="space-y-1">
              <DialogTitle className="font-display text-lg font-bold leading-snug sm:text-xl">Where should we send your design?</DialogTitle>
              <DialogDescription className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                Free preview in ~1–2 min. We save it to your WhatsApp so the {brandName} team can help any time. No spam.
              </DialogDescription>
            </div>
          </div>
          <div className="space-y-2.5">
            <div className="space-y-1">
              <label htmlFor="lead-whatsapp" className="text-sm font-semibold">WhatsApp number</label>
              <PhoneInput
                id="lead-whatsapp"
                autoFocus
                value={whatsapp}
                disabled={saving}
                onChange={(e) => setWhatsapp(e.currentTarget.value)}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="lead-name" className="text-sm font-semibold">
                Name <span className="font-normal text-muted-foreground">(optional)</span>
              </label>
              <Input id="lead-name" autoComplete="name" maxLength={60} value={name} disabled={saving} onChange={(e) => setName(e.currentTarget.value)} />
            </div>
          </div>
          <label className="-mx-2 flex cursor-pointer items-start gap-3 rounded-2xl p-2 text-xs leading-relaxed text-muted-foreground transition-colors active:bg-muted">
            <input
              type="checkbox"
              aria-label="I agree to receive WhatsApp messages about this design and my order"
              className="mt-0.5 size-6 shrink-0 cursor-pointer accent-[var(--primary)]"
              checked={consent}
              disabled={saving}
              onChange={(e) => setConsent(e.currentTarget.checked)}
            />
            <span>
              I agree to receive WhatsApp messages about this design and my order. No spam, ever.{" "}
              <a href="/privacy" target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2" onClick={(e) => e.stopPropagation()}>
                Privacy policy
              </a>
            </span>
          </label>
          {error && <p className="text-sm text-destructive">{error}</p>}
          {/* "Continue" stays grey until the box is ticked; say so (CRO review, 2 Dec 2026). */}
          {phone && !consent && !saving && (
            <p className="text-xs font-semibold text-accent" data-testid="consent-hint">
              Tick the box above to continue.
            </p>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" onClick={onCancel} disabled={saving}>Cancel</Button>
            <Button type="submit" disabled={!phone || !consent || saving}>
              {saving && <Spinner className="size-4" />} Continue to my preview
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
