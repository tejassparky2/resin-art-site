"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarHeart, Check, Gift, MessageCircle, Minus, Plus, ShoppingBag, Trash2, Truck } from "lucide-react";
import { newMetaEventId, track } from "@/components/site/analytics";
import { cart, syncCart, useCart } from "@/components/site/cart";
import { OrderPhotos } from "@/components/site/order-photos";
import { Button, buttonClass } from "@/components/ui/button";
import { Input, PhoneInput, Spinner, Textarea } from "@/components/ui/primitives";
import { cn, formatInr, normalizePhone, waLink, withInches } from "@/lib/utils";
import { sizedSrc } from "@/lib/img";
import { INDIAN_STATES } from "@/lib/address";
import { bulkNote, hasBulk, unitPrice } from "@/lib/site-types";

type CatalogProduct = {
  id: string;
  name: string;
  imageUrl: string | null;
  sizes: { id: string; label: string; priceInr: number | null }[];
};

// A cart reopened from a WhatsApp follow-up link: closed too when this order is placed.
const RESTORED_KEY = "yours3d-cart-restored";
function restoredFrom(): string | undefined {
  try {
    return window.localStorage.getItem(RESTORED_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

const EMPTY_FORM = { name: "", phone: "", email: "", line1: "", line2: "", city: "", state: "", pincode: "", notes: "" };

export function CartView({ products, payMode, shippingInfo, arrives, referralInr, teamWhatsapp }: {
  products: CatalogProduct[];
  /** "upi" = pay by UPI on the next page; a gateway name = online checkout; null = confirm on WhatsApp. */
  payMode: string | null;
  shippingInfo: string;
  /** "Arrives by" window from the owner's production + delivery days. */
  arrives?: { label: string; latestIso: string; todayIso: string } | null;
  /** Referral reward in ₹ (0 = referral codes off). */
  referralInr?: number;
  /** Shop WhatsApp number, for "ask before you order". */
  teamWhatsapp?: string;
}) {
  const uid = useId();
  const router = useRouter();
  const lines = useCart();
  const [form, setForm] = useState(EMPTY_FORM);
  const [consent, setConsent] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [needBy, setNeedBy] = useState("");
  const [referralInput, setReferralInput] = useState("");
  const [referral, setReferral] = useState<{ code: string; discountInr: number } | null>(null);
  const [referralMsg, setReferralMsg] = useState("");
  const [checkingCode, setCheckingCode] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [photoUploads, setPhotoUploads] = useState(0);
  const [error, setError] = useState("");
  const params = useSearchParams();
  const restoreId = params.get("c");
  const [restoring, setRestoring] = useState(Boolean(restoreId));
  const checkoutSent = useRef(false);

  // "Restore my cart" link from a WhatsApp follow-up.
  useEffect(() => {
    if (!restoreId) return;
    let cancelled = false;
    fetch(`/api/cart?id=${encodeURIComponent(restoreId)}`)
      .then((r) => r.json())
      .then((d: { lines?: { productId: string; sizeId: string; qty: number; baseText: string; photos?: string[] }[] }) => {
        if (!cancelled && d.lines?.length) {
          cart.replace(d.lines);
          try {
            window.localStorage.setItem(RESTORED_KEY, restoreId);
          } catch {}
        }
      })
      .catch(() => {})
      .finally(() => {
        if (cancelled) return;
        setRestoring(false);
        router.replace("/cart");
      });
    return () => {
      cancelled = true;
    };
  }, [restoreId, router]);

  // Reaching checkout with items is a funnel step (counted once per cart).
  useEffect(() => {
    if (restoring || lines.length === 0 || checkoutSent.current) return;
    checkoutSent.current = true;
    void syncCart({ checkout: true });
  }, [restoring, lines.length]);

  const saveContact = () => {
    if (normalizePhone(form.phone)) void syncCart({ contact: { name: form.name, phone: form.phone } });
  };

  // Auto-save cart contact as soon as a valid WhatsApp number is typed so abandoned carts can be followed up.
  const lastSavedPhone = useRef("");
  useEffect(() => {
    const clean = normalizePhone(form.phone);
    if (!clean || clean === lastSavedPhone.current || lines.length === 0) return;
    const t = setTimeout(() => {
      lastSavedPhone.current = clean;
      void syncCart({ contact: { name: form.name, phone: clean } });
    }, 500);
    return () => clearTimeout(t);
  }, [form.phone, form.name, lines.length]);

  const catalog = new Map(products.map((p) => [p.id, p]));
  const rows = lines.map((line, index) => {
    const product = catalog.get(line.productId);
    const size = product?.sizes.find((s) => s.id === line.sizeId);
    // Bulk prices count every piece of the same size in the cart, like the server does.
    const sameSize = lines.reduce((n, l) => (l.productId === line.productId && l.sizeId === line.sizeId ? n + l.qty : n), 0);
    const each = size ? unitPrice(size, sameSize) : null;
    return { line, index, product, size, each, sameSize, available: Boolean(product && each) };
  });
  const total = rows.reduce((sum, r) => sum + (r.available ? r.each! * r.line.qty : 0), 0);
  const unavailable = rows.some((r) => !r.available);
  const discount = referral ? Math.min(referral.discountInr, Math.max(0, total - 1)) : 0;
  const payable = total - discount;
  const tight = Boolean(needBy && arrives && needBy < arrives.latestIso);

  const applyReferral = async () => {
    const code = referralInput.trim();
    if (!code || checkingCode) return;
    setCheckingCode(true);
    setReferralMsg("");
    try {
      const res = await fetch("/api/referral", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, phone: form.phone }),
      });
      const data = (await res.json().catch(() => null)) as { ok: boolean; code?: string; discountInr?: number; error?: string } | null;
      if (data?.ok && data.code && data.discountInr) setReferral({ code: data.code, discountInr: data.discountInr });
      else {
        setReferral(null);
        setReferralMsg(data?.error ?? "That code didn't work.");
      }
    } catch {
      setReferralMsg("Couldn't check the code. Please try again.");
    } finally {
      setCheckingCode(false);
    }
  };
  const field = (k: keyof typeof EMPTY_FORM) => ({
    id: `${uid}-${k}`,
    value: form[k],
    disabled: placing,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
      const value = e.currentTarget.value; // read now: the event is released before the update runs
      setForm((f) => ({ ...f, [k]: value }));
    },
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (placing) return;
    setError("");
    setPlacing(true);
    const metaEventId = newMetaEventId("checkout");
    track("begin_checkout", {
      currency: "INR",
      value: payable,
      items: rows.filter((r) => r.available).map((r) => ({ item_id: r.line.productId, item_name: r.product!.name, item_variant: r.size!.label, price: r.each!, quantity: r.line.qty })),
    }, { metaEventId });
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: rows.filter((r) => r.available).map((r) => r.line),
          shipping: form,
          consent,
          marketing,
          restoredFrom: restoredFrom(),
          ...(referral ? { referralCode: referral.code } : {}),
          ...(needBy ? { needBy } : {}),
          metaEventId,
        }),
      });
      const data = (await res.json().catch(() => null)) as { ok: boolean; error?: string; orderId?: string; paymentUrl?: string | null } | null;
      if (!data?.ok || !data.orderId) {
        setError(data?.error ?? "Something went wrong. Please try again.");
        setPlacing(false);
        return;
      }
      cart.clear();
      try {
        window.localStorage.removeItem(RESTORED_KEY);
      } catch {}
      if (data.paymentUrl) window.location.assign(data.paymentUrl);
      else router.push(`/order/${data.orderId}?placed=1`);
    } catch {
      setError("Couldn't reach us. Check your connection and try again.");
      setPlacing(false);
    }
  };

  if (restoring) {
    return (
      <div className="flex justify-center px-4 py-24">
        <Spinner className="size-6" />
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center sm:px-6">
        <ShoppingBag className="mx-auto size-10 text-accent" />
        <h1 className="mt-4 text-3xl font-semibold">Your cart is empty</h1>
        <p className="mt-2 text-muted-foreground">Pick something from the catalog, or design your own piece from a photo.</p>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href="/products" className={buttonClass("primary", "md")}>Browse catalog</Link>
          <Link href="/studio" className={buttonClass("outline", "md")}>Start designing</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 md:py-14">
      <h1 className="text-3xl font-semibold sm:text-4xl">Your cart</h1>
      <div className="mt-8 grid gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-start">
        <ul className="space-y-4" aria-label="Cart items">
          {rows.map(({ line, index, product, size, each, sameSize, available }) => (
            <li key={`${line.productId}-${line.sizeId}-${index}`} className="flex gap-4 rounded-3xl border border-border bg-surface p-4 shadow-[var(--shadow-soft)]" data-testid="cart-line">
              <Link href={product ? `/products/${product.id}` : "/products"} className="shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={product?.imageUrl ? sizedSrc(product.imageUrl, 160) : "/brand/mark.svg"} alt="" className="size-20 rounded-2xl border border-border bg-primary-soft object-cover sm:size-24" />
              </Link>
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold">{product?.name ?? "Unavailable product"}</p>
                    <p className="text-sm text-muted-foreground">{size ? withInches(size.label) : "This size is no longer available"}</p>
                  </div>
                  <button type="button" onClick={() => cart.remove(index)} aria-label={`Remove ${product?.name ?? "item"}`} className="rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-destructive">
                    <Trash2 className="size-4" />
                  </button>
                </div>
                {available ? (
                  <>
                    <div className="flex items-center justify-between gap-3">
                      <div className="inline-flex items-center rounded-full border border-border" role="group" aria-label="Quantity">
                        <button type="button" aria-label="Decrease quantity" disabled={line.qty <= 1} onClick={() => cart.setQty(index, line.qty - 1)} className="rounded-full p-2 hover:bg-muted disabled:opacity-40">
                          <Minus className="size-4" />
                        </button>
                        <span className="min-w-8 text-center text-sm font-semibold" aria-live="polite" data-testid="qty">{line.qty}</span>
                        <button type="button" aria-label="Increase quantity" disabled={line.qty >= 50} onClick={() => cart.setQty(index, line.qty + 1)} className="rounded-full p-2 hover:bg-muted disabled:opacity-40">
                          <Plus className="size-4" />
                        </button>
                      </div>
                      <span className="font-bold">{formatInr(each! * line.qty)}</span>
                    </div>
                    {size && hasBulk(size) && (
                      <p className="text-xs font-semibold text-mint" data-testid="cart-bulk">
                        {sameSize >= size.bulkMinQty
                          ? `Bulk price: ${formatInr(size.bulkPriceInr)} each (${sameSize} pieces)`
                          : `${bulkNote(size)}: add ${size.bulkMinQty - sameSize} more`}
                      </p>
                    )}
                    <div>
                      <label htmlFor={`${uid}-base-${index}`} className="text-xs font-semibold text-muted-foreground">{line.productId === "piggy-bank" ? "Name on the piggy bank" : "Text on the base (optional)"}</label>
                      <p className="text-[11px] text-muted-foreground">Free black base · white text · emoji print in colour</p>
                      <Input id={`${uid}-base-${index}`} value={line.baseText} maxLength={40} placeholder={line.productId === "piggy-bank" ? "e.g. Aarav" : "e.g. Happy Anniversary ❤️"} className="mt-1 h-10 text-sm" onChange={(e) => cart.setBaseText(index, e.currentTarget.value)} />
                    </div>
                    <div>
                      <p className="mb-1.5 text-xs font-semibold text-muted-foreground">
                        Your photos {line.photos.length ? `(${line.photos.length})` : "(optional, or send them on WhatsApp after ordering)"}
                      </p>
                      <OrderPhotos
                        compact
                        testId="cart-photos"
                        photos={line.photos}
                        onAdd={(url) => cart.addPhoto(index, url)}
                        onRemove={(url) => cart.removePhoto(index, url)}
                        onBusy={(b) => setPhotoUploads((n) => Math.max(0, n + (b ? 1 : -1)))}
                      />
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-destructive">No longer available. Please remove it.</p>
                )}
              </div>
            </li>
          ))}
          <li>
            <Link href="/products" className="text-sm font-semibold text-accent underline underline-offset-4">+ Add more from the catalog</Link>
          </li>
        </ul>

        <form onSubmit={submit} className="space-y-5 rounded-3xl border border-border bg-surface p-5 shadow-[var(--shadow-soft)] sm:p-6 lg:sticky lg:top-24" aria-label="Checkout">
          <div className="flex items-baseline justify-between">
            <span className="text-muted-foreground">Total</span>
            <span className="text-3xl font-bold" data-testid="cart-total">{formatInr(payable)}</span>
          </div>
          {discount > 0 && (
            <p className="-mt-3 flex items-center justify-between text-sm font-semibold text-mint" data-testid="cart-discount">
              <span>Referral {referral?.code}</span>
              <span>−{formatInr(discount)}</span>
            </p>
          )}
          {arrives ? (
            <p className="-mt-2 flex items-start gap-2 rounded-2xl bg-mint-soft px-3 py-2 text-sm text-[#0b5e43]" data-testid="cart-arrives">
              <Truck className="mt-0.5 size-4 shrink-0" />
              <span>
                Order today → arrives <span className="font-bold">{arrives.label}</span>
                <span className="block text-xs opacity-80">Free delivery across India · design approved by you first</span>
              </span>
            </p>
          ) : (
            <p className="-mt-3 text-xs text-muted-foreground">{shippingInfo || "Delivery details are confirmed with you on WhatsApp."}</p>
          )}
          {teamWhatsapp && rows.some((r) => r.available) && (
            // A question before paying (date, likeness, size) shouldn't end the visit: the shopper messages first, so we get the chat.
            <a
              href={waLink(
                teamWhatsapp,
                `Hi! I have a question before I order: ${rows
                  .filter((r) => r.available)
                  .map((r) => `${r.product!.name} (${r.size!.label}) × ${r.line.qty}`)
                  .join(", ")}.`,
              )}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="cart-whatsapp"
              className="-mt-1 flex items-center justify-center gap-2 rounded-2xl border border-whatsapp/40 bg-surface px-3 py-2.5 text-sm font-semibold text-[#0b7a5b] hover:bg-mint-soft"
            >
              <MessageCircle className="size-4" /> Questions before you order? Ask us on WhatsApp
            </a>
          )}

          <fieldset className="space-y-3">
            <legend className="mb-2 text-sm font-bold">Your details</legend>
            <Field label="WhatsApp number" htmlFor={`${uid}-phone`}>
              <PhoneInput {...field("phone")} required onBlur={saveContact} />
              <p className="mt-1 text-[11px] text-muted-foreground">We save your cart and send your design preview &amp; print photos here.</p>
            </Field>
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
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="mb-2 flex items-center gap-1.5 text-sm font-bold"><Gift className="size-4 text-accent" /> Is it a gift?</legend>
            <Field label="Need it by a date?" optional htmlFor={`${uid}-needby`}>
              <div className="relative">
                <CalendarHeart className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id={`${uid}-needby`}
                  type="date"
                  value={needBy}
                  min={arrives?.todayIso}
                  disabled={placing}
                  onChange={(e) => {
                    const value = e.currentTarget.value;
                    setNeedBy(value);
                  }}
                  className="pl-9"
                />
              </div>
            </Field>
            {needBy && (
              <p className={cn("rounded-2xl px-3 py-2 text-xs", tight ? "bg-sun-soft text-[#7a5200]" : "bg-mint-soft text-[#0b5e43]")} data-testid="needby-note">
                {tight
                  ? "That's before our usual delivery window. We'll tell you on WhatsApp right away whether we can make it in time."
                  : "Noted. We'll plan your order around that date. ♡"}
              </p>
            )}
            {(referralInr ?? 0) > 0 && (
              <Field label="Referral code" optional htmlFor={`${uid}-referral`}>
                {referral ? (
                  <p className="flex items-center justify-between gap-2 rounded-xl border border-mint/40 bg-mint-soft px-3 py-2.5 text-sm font-semibold text-[#0b5e43]">
                    <span className="inline-flex items-center gap-1.5"><Check className="size-4" /> {referral.code} applied: {formatInr(discount)} off</span>
                    <button type="button" className="text-xs underline" onClick={() => { setReferral(null); setReferralInput(""); }}>Remove</button>
                  </p>
                ) : (
                  <div className="flex gap-2">
                    <Input
                      id={`${uid}-referral`}
                      value={referralInput}
                      maxLength={20}
                      placeholder="e.g. Y3D00012"
                      autoCapitalize="characters"
                      disabled={placing}
                      onChange={(e) => {
                        const value = e.currentTarget.value;
                        setReferralInput(value);
                      }}
                    />
                    <Button type="button" variant="outline" disabled={!referralInput.trim() || checkingCode || placing} onClick={() => void applyReferral()}>
                      {checkingCode ? <Spinner className="size-4" /> : "Apply"}
                    </Button>
                  </div>
                )}
                {referralMsg && <p role="alert" className="mt-1 text-xs text-destructive">{referralMsg}</p>}
              </Field>
            )}
          </fieldset>

          <label className="-mx-2 flex cursor-pointer items-start gap-3 rounded-2xl p-2 text-sm text-muted-foreground transition-colors active:bg-muted">
            <input
              type="checkbox"
              checked={consent}
              disabled={placing}
              onChange={(e) => {
                const checked = e.currentTarget.checked;
                setConsent(checked);
              }}
              className="mt-0.5 size-6 shrink-0 cursor-pointer accent-[var(--primary)]"
            />
            I agree to receive WhatsApp messages about my order. After ordering, I&apos;ll send my photos on WhatsApp for the design.
          </label>

          <label className="-mx-2 -mt-3 flex cursor-pointer items-start gap-3 rounded-2xl p-2 text-sm text-muted-foreground transition-colors active:bg-muted">
            <input
              type="checkbox"
              checked={marketing}
              disabled={placing}
              onChange={(e) => {
                const checked = e.currentTarget.checked;
                setMarketing(checked);
              }}
              className="mt-0.5 size-6 shrink-0 cursor-pointer accent-[var(--primary)]"
            />
            <span>
              Send me new designs &amp; offers <span className="text-xs">(optional)</span>
            </span>
          </label>

          {error && <p role="alert" className="rounded-2xl bg-[#fdf1f1] px-4 py-3 text-sm text-destructive">{error}</p>}
          <Button type="submit" size="lg" className="w-full" disabled={placing || photoUploads > 0 || !consent || unavailable || total === 0}>
            {placing && <Spinner className="size-4" />}
            {payMode === "upi" ? `Place order & pay by UPI · ${formatInr(payable)}` : payMode ? `Place order & pay ${formatInr(payable)}` : `Place order · ${formatInr(payable)}`}
          </Button>
          {/* The button stays grey until the WhatsApp box is ticked; say so (CRO review, 2 Dec 2026). */}
          {!consent && !placing && total > 0 && (
            <p className="-mt-2 text-center text-sm font-semibold text-accent" data-testid="cart-consent-hint">
              Tick &ldquo;I agree to receive WhatsApp messages&rdquo; above to place your order.
            </p>
          )}
          <p className="text-center text-xs text-muted-foreground">
            {payMode === "upi"
              ? "Next: scan the QR or tap to open your UPI app (GPay, PhonePe, Paytm…)."
              : payMode
                ? "You'll pay securely with UPI or card on the next page. Ordering from outside India? Pay online or message us on WhatsApp. We deliver free anywhere in India."
                : "No payment now. We confirm your order and payment on WhatsApp."}
          </p>
        </form>
      </div>
    </div>
  );
}

function Field({ label, htmlFor, optional, children }: { label: string; htmlFor: string; optional?: boolean; children: React.ReactNode }) {
  return (
    <div className={cn("space-y-1.5")}>
      <label htmlFor={htmlFor} className="text-sm font-semibold">
        {label} {optional && <span className="font-normal text-muted-foreground">(optional)</span>}
      </label>
      {children}
    </div>
  );
}
