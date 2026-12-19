"use client";

import { useState } from "react";
import { Check, Copy, MessageCircle, Smartphone } from "lucide-react";
import { Button, buttonClass } from "@/components/ui/button";
import { Input, Spinner } from "@/components/ui/primitives";
import { cn, waLink } from "@/lib/utils";

/** Pay by UPI (QR or UPI app), then send the transaction ID + screenshot on WhatsApp. */
export function UpiPay({ orderId, orderShort, summary, amountLabel, qrSvg, payUri, upiId, payeeName, teamWhatsapp, claimedUtr }: {
  orderId: string;
  orderShort: string;
  summary: string;
  amountLabel: string;
  qrSvg: string;
  payUri: string;
  upiId: string;
  payeeName: string;
  teamWhatsapp?: string;
  claimedUtr?: string;
}) {
  const [copied, setCopied] = useState(false);
  const [utr, setUtr] = useState(claimedUtr ?? "");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const proofMessage = (ref: string) =>
    [
      `Hi! I've paid ${amountLabel} by UPI for order #${orderShort} (${summary}).`,
      ref ? `UPI transaction ID (UTR): ${ref}` : "",
      `Paid to: ${upiId}`,
      "Attaching the payment screenshot.",
    ]
      .filter(Boolean)
      .join("\n");

  const sendProof = async () => {
    if (sending) return;
    setError("");
    const ref = utr.trim();
    if (ref) {
      setSending(true);
      try {
        const res = await fetch(`/api/orders/${orderId}/upi-claim`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ utr: ref }),
        });
        const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; utr?: string } | null;
        if (!res.ok || !data?.ok) {
          setError(data?.error ?? "Couldn't save the transaction ID. You can still send it on WhatsApp.");
          setSending(false);
          return;
        }
      } catch {
        // offline: still let them send it on WhatsApp
      }
    }
    if (teamWhatsapp) window.location.assign(waLink(teamWhatsapp, proofMessage(ref.replace(/\s+/g, "").toUpperCase())));
    setSending(false);
  };

  return (
    <div className="mt-6 space-y-5 text-left" data-testid="upi-pay">
      <div className="rounded-3xl border border-border bg-surface p-5 text-center shadow-[var(--shadow-soft)]">
        <p className="text-sm font-semibold">Scan with any UPI app</p>
        <div
          className="mx-auto mt-3 w-56 max-w-full rounded-2xl border-4 border-gold bg-white p-2 [&_svg]:h-auto [&_svg]:w-full"
          role="img"
          aria-label={`UPI QR code to pay ${amountLabel} to ${upiId}`}
          data-testid="upi-qr"
          dangerouslySetInnerHTML={{ __html: qrSvg }}
        />
        <p className="mt-3 text-2xl font-bold">{amountLabel}</p>
        <p className="text-xs text-muted-foreground">to {payeeName}</p>
        <div className="mt-3 flex items-center justify-center gap-2">
          <code className="rounded-lg bg-muted px-3 py-1.5 text-sm font-semibold" data-testid="upi-id">{upiId}</code>
          <button
            type="button"
            aria-label="Copy UPI ID"
            onClick={() => {
              void navigator.clipboard?.writeText(upiId).then(() => {
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1800);
              });
            }}
            className="rounded-full p-2 hover:bg-muted"
          >
            {copied ? <Check className="size-4 text-mint" /> : <Copy className="size-4" />}
          </button>
        </div>
        <a href={payUri} className={cn(buttonClass("primary", "lg"), "mt-4 w-full")} data-testid="upi-app-link">
          <Smartphone /> Open UPI app &amp; pay {amountLabel}
        </a>
        <p className="mt-2 text-xs text-muted-foreground">On a phone this opens GPay / PhonePe / Paytm with the amount filled in.</p>
      </div>

      <div className="rounded-3xl border border-whatsapp/30 bg-surface p-5 shadow-[var(--shadow-soft)]">
        <p className="font-semibold">After paying</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Enter the UPI transaction ID (UTR, the 12-digit number on your payment receipt), then send us the payment screenshot on WhatsApp.
        </p>
        <div className="mt-3 space-y-1.5">
          <label htmlFor="upi-utr" className="text-sm font-semibold">
            UPI transaction ID (UTR) <span className="font-normal text-muted-foreground">(recommended)</span>
          </label>
          <Input
            id="upi-utr"
            value={utr}
            inputMode="numeric"
            maxLength={40}
            placeholder="e.g. 427812345678"
            onChange={(e) => {
              const v = e.currentTarget.value;
              setUtr(v);
            }}
          />
        </div>
        {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
        <Button variant="whatsapp" size="lg" className="mt-4 w-full" disabled={sending} onClick={() => void sendProof()}>
          {sending ? <Spinner className="size-4" /> : <MessageCircle />} Send payment proof on WhatsApp
        </Button>
        <p className="mt-2 text-xs text-muted-foreground">We confirm your payment and start your order as soon as we see it.</p>
      </div>
    </div>
  );
}
