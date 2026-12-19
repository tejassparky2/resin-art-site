"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { Check, GripVertical, Plus, Trash2 } from "lucide-react";
import {
  addCustomerReviewAction,
  addGalleryAction,
  addOrderProgressAction,
  setApprovedImageAction,
  setBaseTextAction,
  checkPaymentAction,
  saveFalAdminKeyAction,
  detectTelegramChatAction,
  savePolicyAction,
  saveTelegramTokenAction,
  sendTestAlertAction,
  sendTestOrderEmailAction,
  setOrderEmailsAction,
  setNotifyLeadsAction,
  loginAction,
  replyReviewAction,
  reviewProofAction,
  saveUpiSettingsAction,
  saveFaqAction,
  saveProductAction,
  saveSettingsAction,
  updateGalleryAction,
  updateOrderAction,
  saveCostsAction,
  type FormState,
  saveMetaSettingsAction,
  saveMetaSpendAction,
  refreshMetaSpendAction,
  saveGaSecretAction,
  saveAdsLeadTagAction,
  importPastVisitsAction,
  addAdSpendAction,
  sendMetaTestAction,
} from "@/app/admin/actions";
import { ImageField, ImagesField } from "@/components/admin/image-field";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Input, Label, Select, Spinner, Textarea } from "@/components/ui/primitives";
import type { OrderStatus } from "@/lib/db/schema";
import { ORDER_STATUS_LABEL, policyRefund } from "@/lib/order-status";
import type { Faq, Product, SiteSettings } from "@/lib/site-types";
import type { CostSettings } from "@/lib/profit";
import { cn } from "@/lib/utils";

export function SubmitButton({ children, ...props }: ButtonProps) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" {...props} disabled={pending || props.disabled}>
      {pending && <Spinner className="size-4" />}
      {children}
    </Button>
  );
}

export function Feedback({ state }: { state: FormState }) {
  if (!state) return null;
  if (state.error) return <p className="text-sm font-medium text-destructive" role="alert">{state.error}</p>;
  if (state.ok) {
    return (
      <p className="inline-flex items-center gap-1 text-sm font-medium text-mint" role="status">
        <Check className="size-4" /> {state.message ?? "Saved"}
      </p>
    );
  }
  return null;
}

/** Runs a server action after a browser confirm() — for destructive actions. */
export function ConfirmAction({
  action,
  confirm,
  children,
  variant = "ghost",
  className,
}: {
  action: () => Promise<void>;
  confirm: string;
  children: React.ReactNode;
  variant?: ButtonProps["variant"];
  className?: string;
}) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm(confirm)) e.preventDefault();
      }}
    >
      <SubmitButton variant={variant} size="sm" className={className}>
        {children}
      </SubmitButton>
    </form>
  );
}

export function LoginForm() {
  const [state, action] = useActionState(loginAction, undefined);
  return (
    <form action={action} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="password">Admin password</Label>
        <Input id="password" name="password" type="password" autoComplete="current-password" required autoFocus />
      </div>
      <Feedback state={state} />
      <SubmitButton className="w-full">Sign in</SubmitButton>
    </form>
  );
}

export function ReviewReplyForm({ id, reply }: { id: string; reply: string }) {
  const [state, action] = useActionState(replyReviewAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-2 sm:flex-row sm:items-start">
      <input type="hidden" name="id" value={id} />
      <Textarea name="reply" defaultValue={reply} rows={2} maxLength={1000} placeholder="Public reply (optional) — e.g. Thank you so much!" aria-label="Your reply" className="flex-1 text-sm" />
      <div className="flex items-center gap-2">
        <SubmitButton size="sm" variant="outline">Save reply</SubmitButton>
        <Feedback state={state} />
      </div>
    </form>
  );
}

/** Admin → Reviews: attach a screenshot of the customer's own WhatsApp message under their review. */
export function ReviewProofForm({ id, proofUrl }: { id: string; proofUrl: string | null }) {
  const [state, action] = useActionState(reviewProofAction, undefined);
  if (proofUrl) {
    return (
      <form action={action} className="flex flex-wrap items-center gap-2 text-sm">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="proofUrl" value="" />
        <span className="font-semibold text-[#0b7a5b]">✓ WhatsApp proof shown under this review</span>
        <SubmitButton size="sm" variant="ghost">Remove proof</SubmitButton>
        <Feedback state={state} />
      </form>
    );
  }
  return (
    <details className="rounded-2xl border border-border p-3 text-sm">
      <summary className="cursor-pointer font-semibold">📎 Add proof: screenshot of their WhatsApp message</summary>
      <form action={action} className="mt-3 space-y-3">
        <input type="hidden" name="id" value={id} />
        <div className="max-w-[12rem]">
          <ImageField name="proofUrl" label="Screenshot" aspect="aspect-[9/16]" />
        </div>
        <label className="flex items-start gap-2">
          <input type="checkbox" name="consent" className="mt-0.5 size-5 accent-[var(--primary)]" />
          <span>This is the customer&apos;s own message and they are happy for it to be shown.</span>
        </label>
        <div className="flex items-center gap-2">
          <SubmitButton size="sm">Save proof</SubmitButton>
          <Feedback state={state} />
        </div>
      </form>
    </details>
  );
}

export function OrderForm({
  id,
  status,
  adminNotes,
  paidInr = null,
  refundedInr = null,
  sparky = false,
}: {
  id: string;
  status: OrderStatus;
  adminNotes: string;
  /** What the customer paid (null = not paid: can't be refunded). */
  paidInr?: number | null;
  refundedInr?: number | null;
  /** Sparky3D Craft Co keeps its flat ₹1,499 refund charge; Yours3D refunds 70% before printing starts. */
  sparky?: boolean;
}) {
  const [state, action] = useActionState(updateOrderAction, undefined);
  const [picked, setPicked] = useState<OrderStatus>(status);
  // Refund policy: Yours3D 70% back before printing starts; Sparky3D paid amount minus ₹1,499.
  const suggested = paidInr != null ? policyRefund(paidInr, sparky) : 0;
  return (
    <form action={action} className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-start">
      <input type="hidden" name="id" value={id} />
      <Select name="status" value={picked} onChange={(e) => setPicked(e.target.value as OrderStatus)} aria-label="Order status" className="sm:w-44">
        {Object.entries(ORDER_STATUS_LABEL)
          .filter(([v]) => v !== "refunded" || paidInr != null || status === "refunded")
          .map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
      </Select>
      {picked === "refunded" && (
        <div className="flex flex-col gap-1 sm:w-56">
          <Input
            name="refundedInr"
            type="number"
            inputMode="numeric"
            min={1}
            max={paidInr ?? undefined}
            required
            defaultValue={refundedInr ?? suggested}
            aria-label="Amount refunded (₹)"
            className="h-10 text-sm"
          />
          <p className="text-xs text-muted-foreground">
            Refunded ₹ · paid {paidInr != null ? `₹${paidInr.toLocaleString("en-IN")}` : "—"}, policy refund ₹{suggested.toLocaleString("en-IN")}{sparky ? "" : " (70%, before printing starts)"}
          </p>
        </div>
      )}
      <Input name="adminNotes" defaultValue={adminNotes} placeholder="Internal notes (tracking no., etc.)" className="h-10 shrink-0 text-sm sm:flex-1" />
      <div className="flex items-center gap-2">
        <SubmitButton size="sm" variant="outline">Save</SubmitButton>
        <Feedback state={state} />
      </div>
    </form>
  );
}

export function CheckPaymentButton({ id }: { id: string }) {
  const [state, action] = useActionState(checkPaymentAction, undefined);
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <SubmitButton size="sm" variant="soft">Check payment</SubmitButton>
      <Feedback state={state} />
    </form>
  );
}

type SizeRow = { key: string; id: string; label: string; price: string; bulkQty: string; bulkPrice: string };

export function ProductForm({ product }: { product?: Product }) {
  const [state, action] = useActionState(saveProductAction, undefined);
  const [rows, setRows] = useState<SizeRow[]>(
    (product?.sizes ?? [{ id: "", label: "Standard", priceInr: null }]).map((s, i) => ({
      key: `${i}-${s.id}`,
      id: s.id,
      label: s.label,
      price: s.priceInr ? String(s.priceInr) : "",
      bulkQty: s.bulkMinQty ? String(s.bulkMinQty) : "",
      bulkPrice: s.bulkPriceInr ? String(s.bulkPriceInr) : "",
    })),
  );
  const update = (key: string, patch: Partial<SizeRow>) => setRows((r) => r.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  return (
    <form action={action} className="grid gap-8 lg:grid-cols-[1fr_320px]">
      <input type="hidden" name="originalId" value={product?.id ?? ""} />
      <div className="space-y-5">
        <div className="space-y-1.5">
          <Label htmlFor="name">Product name</Label>
          <Input id="name" name="name" defaultValue={product?.name} required maxLength={80} placeholder="e.g. Couple figurine" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="tagline">Tagline</Label>
          <Input id="tagline" name="tagline" defaultValue={product?.tagline} maxLength={120} placeholder="Short line shown under the name" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="description">Description</Label>
          <Textarea id="description" name="description" rows={8} defaultValue={product?.description} maxLength={10000} />
          <p className="text-xs text-muted-foreground">Shown in full on the product page — line breaks are kept. Cards show the first 3 lines.</p>
        </div>

        <fieldset className="space-y-3 rounded-3xl border border-border bg-background p-4">
          <legend className="px-1 text-sm font-semibold">Sizes & prices</legend>
          <p className="text-xs text-muted-foreground">Leave the price empty for sizes your team quotes on WhatsApp. Prices are in ₹, taxes as you set them.</p>
          {rows.map((r) => (
            <div key={r.key} className="space-y-1.5">
            <div className="flex items-center gap-2">
              <GripVertical className="size-4 shrink-0 text-muted-foreground/50" />
              <input type="hidden" name="sizeId" value={r.id} />
              <Input name="sizeLabel" aria-label="Size name" value={r.label} onChange={(e) => update(r.key, { label: e.currentTarget.value })} placeholder="e.g. Large · 15 cm" className="h-10 flex-1" />
              <div className="relative w-32">
                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">₹</span>
                <Input name="sizePrice" aria-label="Price" inputMode="numeric" value={r.price} onChange={(e) => update(r.key, { price: e.currentTarget.value.replace(/[^\d]/g, "") })} placeholder="Quote" className="h-10 pl-7" />
              </div>
              <button type="button" aria-label="Remove size" disabled={rows.length === 1} onClick={() => setRows((x) => x.filter((y) => y.key !== r.key))} className="rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-destructive disabled:opacity-30">
                <Trash2 className="size-4" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2 pl-6 text-xs text-muted-foreground">
              Bulk price (optional): from
              <Input name="sizeBulkQty" aria-label="Bulk from how many pieces" inputMode="numeric" value={r.bulkQty} onChange={(e) => update(r.key, { bulkQty: e.currentTarget.value.replace(/[^\d]/g, "") })} placeholder="10" className="h-8 w-16 text-xs" />
              pieces, ₹
              <Input name="sizeBulkPrice" aria-label="Bulk price each" inputMode="numeric" value={r.bulkPrice} onChange={(e) => update(r.key, { bulkPrice: e.currentTarget.value.replace(/[^\d]/g, "") })} placeholder="each" className="h-8 w-24 text-xs" />
              each
            </div>
            </div>
          ))}
          <Button type="button" variant="soft" size="sm" disabled={rows.length >= 8} onClick={() => setRows((r) => [...r, { key: crypto.randomUUID(), id: "", label: "", price: "", bulkQty: "", bulkPrice: "" }])}>
            <Plus /> Add size
          </Button>
        </fieldset>

        <div className="space-y-1.5">
          <Label htmlFor="aiNotes">When should the assistant suggest this?</Label>
          <Textarea id="aiNotes" name="aiNotes" rows={2} defaultValue={product?.aiNotes} maxLength={500} placeholder="e.g. Two people, or one person with their bike." />
          <p className="text-xs text-muted-foreground">Only the AI sees this — it helps it pick the right product for each customer.</p>
        </div>
      </div>

      <div className="space-y-5">
        <ImageField name="imageUrl" defaultValue={product?.imageUrl} label="Main product photo" />
        <ImagesField name="images" defaultValue={product?.images} />
        <div className="space-y-1.5">
          <Label htmlFor="sortOrder">Display order</Label>
          <Input id="sortOrder" name="sortOrder" type="number" min={0} max={9999} defaultValue={product?.sortOrder ?? 10} className="w-32" />
        </div>
        <label className="flex items-center gap-2.5 text-sm font-semibold">
          <input type="checkbox" name="active" defaultChecked={product?.active ?? true} className="size-4 accent-[var(--primary)]" />
          Visible on the website & in the studio
        </label>
        <Feedback state={state} />
        <SubmitButton className="w-full">{product ? "Save changes" : "Create product"}</SubmitButton>
      </div>
    </form>
  );
}

const SETTING_FIELDS: { name: keyof SiteSettings; label: string; hint?: string; multiline?: boolean; placeholder?: string }[] = [
  { name: "brandName", label: "Brand name" },
  { name: "tagline", label: "Tagline", placeholder: "3D PRINTING STUDIO · INDIA" },
  { name: "whatsapp", label: "WhatsApp number", hint: "Customers get a one-tap WhatsApp button everywhere. Add the country code, or a 10-digit Indian number.", placeholder: "98765 43210" },
  { name: "email", label: "Email", placeholder: "hello@yours3dindia.com" },
  { name: "phone", label: "Phone (optional)" },
  { name: "instagram", label: "Instagram handle", placeholder: "@yours3d" },
  { name: "facebook", label: "Facebook page URL (optional)", placeholder: "https://www.facebook.com/yourpage" },
  { name: "youtube", label: "YouTube channel URL (optional)", placeholder: "https://www.youtube.com/@yourchannel" },
  { name: "linkedin", label: "LinkedIn URL (optional)", placeholder: "https://www.linkedin.com/in/your-profile" },
  { name: "city", label: "City you make & ship from", placeholder: "e.g. Pune" },
  { name: "address", label: "Address (optional, shown in footer)", hint: "Area and PIN are enough, e.g. Nagpura, Bengaluru 560086.", multiline: true },
  { name: "founderName", label: "Your name (optional)", hint: "Shown as “Made by … in <city>” on the About page and footer — a real person builds trust.", placeholder: "e.g. Tejas" },
  { name: "shippingInfo", label: "Production & delivery", hint: "Told to customers by the assistant exactly as written.", multiline: true, placeholder: "e.g. Ships within 5 days of design approval; delivery in 3–7 days across India." },
  { name: "materials", label: "Materials & finish", multiline: true, placeholder: "e.g. Printed in premium PLA, hand-painted." },
  { name: "aiFacts", label: "Extra facts for the assistant", hint: "Policies and answers the assistant may use (returns, bulk orders, gift wrapping…). It never invents anything that isn't here.", multiline: true },
  { name: "announcement", label: "Announcement bar (optional)", placeholder: "e.g. Diwali orders close on 25 Oct!" },
  { name: "legalName", label: "Business / legal name", hint: "Shown on the contact page and footer — Indian e-commerce rules ask online sellers to show who they are.", placeholder: "e.g. Yours3D (proprietor: Your Name)" },
  { name: "registrationNo", label: "Registration number (optional)", hint: "Udyam or GSTIN — shown with the business details so customers and partners can verify you.", placeholder: "e.g. UDYAM-KA-00-0000000" },
  { name: "grievanceName", label: "Grievance officer name", hint: "The person who handles complaints (can be you). We show: acknowledged within 48 hours, resolved within 30 days." },
  { name: "grievanceEmail", label: "Grievance officer email", placeholder: "support@yours3dindia.com" },
  { name: "designDays", label: "Days to approve the design", hint: "Delivery promise: “Arrives by” = today + these days + production + courier. Err on the safe side.", placeholder: "1" },
  { name: "productionDaysMin", label: "Production days — fastest", placeholder: "7" },
  { name: "productionDaysMax", label: "Production days — slowest", placeholder: "10" },
  { name: "deliveryDaysMin", label: "Courier days — fastest", placeholder: "2" },
  { name: "deliveryDaysMax", label: "Courier days — slowest", placeholder: "5" },
  { name: "referralDiscountInr", label: "Referral reward (₹)", hint: "A friend's first order gets this much off with a customer's code (e.g. Y3D00012); you then send the same reward to the referrer. 0 turns referrals off.", placeholder: "300" },
  { name: "guarantees", label: "Promises shown next to Add to cart", hint: "One per line. Only promise what you'll always honour. Empty = hidden.", multiline: true },
  { name: "googleReviewUrl", label: "Google review link (optional)", hint: "Business Profile → Ask for reviews → copy the link (g.page/r/…). Shown on the order page once the piece has shipped, and used in the review message.", placeholder: "https://g.page/r/XXXX/review" },
  { name: "ga4Id", label: "Google Analytics 4 measurement ID (optional)", hint: "From analytics.google.com → Admin → Data streams. Turns on page views and events (preview, add to cart, checkout, purchase, WhatsApp clicks).", placeholder: "G-XXXXXXXXXX" },
];

export function SettingsForm({ settings }: { settings: SiteSettings }) {
  const [state, action] = useActionState(saveSettingsAction, undefined);
  return (
    <form action={action} className="space-y-5">
      <div className="grid gap-5 md:grid-cols-2">
        {SETTING_FIELDS.map((f) => (
          <div key={f.name} className={cn("space-y-1.5", f.multiline && "md:col-span-2")}>
            <Label htmlFor={f.name}>{f.label}</Label>
            {f.multiline ? (
              <Textarea id={f.name} name={f.name} rows={f.name === "aiFacts" ? 5 : 3} defaultValue={String(settings[f.name] ?? "")} placeholder={f.placeholder} />
            ) : (
              <Input id={f.name} name={f.name} defaultValue={String(settings[f.name] ?? "")} placeholder={f.placeholder} />
            )}
            {f.hint && <p className="text-xs text-muted-foreground">{f.hint}</p>}
          </div>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <SubmitButton>Save settings</SubmitButton>
        <Feedback state={state} />
      </div>
    </form>
  );
}

/** True when the UPI ID is phone-number based (98765…@bank) but not the WhatsApp number. */
function upiUsesOtherNumber(s: SiteSettings): boolean {
  const local = s.upiId.split("@")[0] ?? "";
  if (!/^\d{10,12}$/.test(local) || !s.whatsapp) return false;
  return local.slice(-10) !== s.whatsapp.replace(/\D/g, "").slice(-10);
}

export function UpiSettingsForm({ settings }: { settings: SiteSettings }) {
  const [state, action] = useActionState(saveUpiSettingsAction, undefined);
  return (
    <form action={action} className="space-y-5">
      <div className="grid gap-5 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="upiId">UPI ID</Label>
          <Input id="upiId" name="upiId" defaultValue={settings.upiId} placeholder="9876543210@ptyes" autoComplete="off" />
          {upiUsesOtherNumber(settings) && (
            <p className="text-xs font-semibold text-destructive" data-testid="upi-number-hint">
              This UPI ID uses a different number than your WhatsApp. If your UPI moved to the new number too, update it here — UPI IDs don&apos;t change on their own.
            </p>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="upiName">Name shown in the customer&apos;s UPI app</Label>
          <Input id="upiName" name="upiName" defaultValue={settings.upiName} placeholder="Account holder name" />
        </div>
      </div>
      <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border p-4">
        <input type="checkbox" name="upiEnabled" defaultChecked={settings.upiEnabled} className="mt-0.5 size-5 shrink-0 accent-[var(--primary)]" />
        <span className="text-sm">
          <span className="font-semibold">Collect payments by UPI</span>
          <span className="block text-muted-foreground">
            Checkout shows a QR (with the amount filled in) and an &quot;Open UPI app&quot; button instead of the payment gateway. Customers then send
            their transaction ID and screenshot on WhatsApp, and you mark the order Paid. Turn this off once Cashfree is approved.
          </span>
        </span>
      </label>
      <div className="flex items-center gap-3">
        <SubmitButton>Save UPI settings</SubmitButton>
        <Feedback state={state} />
      </div>
    </form>
  );
}

export function FaqForm({ faq }: { faq?: Faq }) {
  const [state, action] = useActionState(saveFaqAction, undefined);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={faq?.id ?? ""} />
      <Input name="question" defaultValue={faq?.question} placeholder="Question" aria-label="Question" required />
      <Textarea name="answer" defaultValue={faq?.answer} rows={3} placeholder="Answer" aria-label="Answer" required />
      <div className="flex items-center gap-3">
        <Input name="sortOrder" type="number" defaultValue={faq?.sortOrder ?? 10} aria-label="Order" className="h-9 w-20" />
        <SubmitButton size="sm">{faq ? "Save" : "Add question"}</SubmitButton>
        <Feedback state={state} />
      </div>
    </form>
  );
}

export function GalleryAddForm({ products = [] }: { products?: { id: string; name: string }[] }) {
  // Count successful adds so the form (and its photo picker) resets after each.
  const [state, action] = useActionState<FormState, FormData>(async (prev, form) => {
    const result = await addGalleryAction(prev, form);
    return { ...result, n: (prev?.n ?? 0) + (result?.ok ? 1 : 0) };
  }, undefined);
  return (
    <form key={state?.n ?? 0} action={action} className="space-y-3">
      <ImageField name="imageUrl" label="Photo of a finished piece" aspect="aspect-square" />
      <Input name="title" placeholder="Title (optional)" aria-label="Title" />
      <Input name="caption" placeholder="Caption (optional)" aria-label="Caption" />
      <Input name="city" placeholder="City it went to (optional)" aria-label="City" maxLength={60} />
      {products.length > 0 && (
        <Select name="productId" defaultValue="" aria-label="Product">
          <option value="">Product (optional)</option>
          {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
      )}
      <Input name="sortOrder" type="number" defaultValue={10} aria-label="Order" className="w-24" />
      <ConsentCheckbox />
      <div className="flex items-center gap-3">
        <SubmitButton size="sm">Add to gallery</SubmitButton>
        <Feedback state={state} />
      </div>
    </form>
  );
}

/** A customer's piece is shown only with their OK (owner, 10 Nov 2026). */
function ConsentCheckbox() {
  return (
    <label className="flex items-start gap-2 text-xs text-muted-foreground">
      <input type="checkbox" name="consent" required className="mt-0.5 size-4 accent-[var(--primary)]" />
      <span>The customer agreed to show this photo on the website (or it&apos;s our own piece).</span>
    </label>
  );
}

/**
 * "Add to Recent orders" on an order card: pick one of the progress photos
 * already posted (or upload the finished piece), with the city and product
 * filled in from the order.
 */
export function RecentOrderForm({
  orderId,
  productId,
  title,
  city,
  photos,
}: {
  orderId: string;
  productId: string;
  title: string;
  city: string;
  photos: string[];
}) {
  const [state, action] = useActionState(addGalleryAction, undefined);
  const [picked, setPicked] = useState(photos.at(-1) ?? "");
  const [uploaded, setUploaded] = useState("");
  if (state?.ok) return <p className="text-sm font-semibold text-mint" data-testid="recent-order-added">✓ Added to Recent orders</p>;
  return (
    <form action={action} className="space-y-3 rounded-2xl border border-dashed border-border p-3" data-testid="recent-order-form">
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="imageUrl" value={uploaded || picked} />
      {photos.length > 0 && (
        <fieldset className="space-y-1.5">
          <legend className="text-xs font-semibold">Photo of the finished piece</legend>
          <div className="flex flex-wrap gap-2">
            {photos.map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => (setPicked(u), setUploaded(""))}
                aria-pressed={!uploaded && picked === u}
                className={`overflow-hidden rounded-xl border-2 ${!uploaded && picked === u ? "border-primary" : "border-transparent"}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`${u}?w=160`} alt="Progress photo" className="size-16 object-cover" />
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <ImageField name="uploadUrl" label={photos.length ? "…or upload another photo" : "Photo of the finished piece"} aspect="aspect-square" onUploaded={setUploaded} />
      <Input name="title" defaultValue={title} placeholder="Title, e.g. Couple figurine" aria-label="Title" maxLength={80} className="h-10 text-sm" />
      <Input name="city" defaultValue={city} placeholder="City it went to" aria-label="City" maxLength={60} className="h-10 text-sm" />
      <Input name="caption" placeholder="Short caption (optional), e.g. Anniversary gift, 13 cm" aria-label="Caption" maxLength={200} className="h-10 text-sm" />
      <ConsentCheckbox />
      <div className="flex items-center gap-2">
        <SubmitButton size="sm" variant="outline">Add to Recent orders</SubmitButton>
        <Feedback state={state} />
      </div>
    </form>
  );
}

export function GalleryItemForm({ id, title, caption, sortOrder, city }: { id: string; title: string; caption: string; sortOrder: number; city: string }) {
  const [state, action] = useActionState(updateGalleryAction, undefined);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <Input name="title" defaultValue={title} placeholder="Title" aria-label="Title" className="h-9 text-sm" />
      <Input name="caption" defaultValue={caption} placeholder="Caption" aria-label="Caption" className="h-9 text-sm" />
      <Input name="city" defaultValue={city} placeholder="City" aria-label="City" maxLength={60} className="h-9 text-sm" />
      <div className="flex items-center gap-2">
        <Input name="sortOrder" type="number" defaultValue={sortOrder} aria-label="Order" className="h-9 w-20 text-sm" />
        <SubmitButton size="sm" variant="outline">Save</SubmitButton>
        <Feedback state={state} />
      </div>
    </form>
  );
}

export function PolicyForm({
  slug,
  title,
  initialBody,
  initialPublished,
  draft,
}: {
  slug: string;
  title: string;
  initialBody: string;
  initialPublished: boolean;
  draft: string;
}) {
  const [state, action] = useActionState(savePolicyAction, undefined);
  const [body, setBody] = useState(initialBody);
  const placeholders = [...new Set(body.match(/\[\[[^\]]*\]\]/g) ?? [])];
  return (
    <form action={action} className="space-y-3" data-testid={`policy-${slug}`}>
      <input type="hidden" name="slug" value={slug} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">{title}</h2>
        <div className="flex items-center gap-2">
          <a href={`/${slug}`} target="_blank" className="text-sm font-semibold text-primary underline underline-offset-2">
            View page
          </a>
          <Button
            type="button"
            variant="soft"
            size="sm"
            onClick={() => {
              if (!body.trim() || window.confirm("Replace the current text with the starter draft?")) setBody(draft);
            }}
          >
            Insert starter draft
          </Button>
        </div>
      </div>
      <Textarea
        name="body"
        aria-label={`${title} text`}
        rows={12}
        value={body}
        onChange={(e) => setBody(e.currentTarget.value)}
        placeholder="Write this page in plain text. Use ## for headings and - for bullet points."
        className="font-mono text-sm leading-relaxed"
      />
      {placeholders.length > 0 && (
        <p className="rounded-xl bg-sun-soft px-3 py-2 text-xs text-[#8a5a00]">
          {placeholders.length} placeholder{placeholders.length === 1 ? "" : "s"} to fill in before publishing — replace every [[…]] with your own policy.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" name="published" defaultChecked={initialPublished} className="size-4 accent-[var(--primary)]" />
          Published on the website
        </label>
        <SubmitButton size="sm">Save</SubmitButton>
        <Feedback state={state} />
      </div>
    </form>
  );
}

export function TelegramTokenForm({ connectedAs }: { connectedAs: string }) {
  const [state, action] = useActionState(saveTelegramTokenAction, undefined);
  return (
    <form action={action} className="space-y-2">
      <Label htmlFor="tg-token">Bot token from @BotFather</Label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input id="tg-token" name="token" autoComplete="off" spellCheck={false} placeholder={connectedAs ? `Connected to @${connectedAs} — paste a new token to change` : "123456789:AAE…"} />
        <SubmitButton size="sm" className="sm:h-11">Save & verify</SubmitButton>
      </div>
      <Feedback state={state} />
    </form>
  );
}

export function DetectChatButton() {
  const [state, action] = useActionState(detectTelegramChatAction, undefined);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <SubmitButton size="sm">I&apos;ve pressed Start — connect</SubmitButton>
      <Feedback state={state} />
    </form>
  );
}

export function TestAlertButton() {
  const [state, action] = useActionState(sendTestAlertAction, undefined);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <SubmitButton size="sm" variant="outline">Send a test alert</SubmitButton>
      <Feedback state={state} />
    </form>
  );
}

export function NotifyLeadsForm({ notifyLeads }: { notifyLeads: boolean }) {
  const [state, action] = useActionState(setNotifyLeadsAction, undefined);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <label className="flex items-center gap-2 text-sm font-semibold">
        <input type="checkbox" name="notifyLeads" defaultChecked={notifyLeads} className="size-4 accent-[var(--primary)]" />
        Also alert me for every new lead (a customer shares their WhatsApp)
      </label>
      <SubmitButton size="sm" variant="outline">Save</SubmitButton>
      <Feedback state={state} />
    </form>
  );
}

/** What to print on the base: one box per piece (owner, 17 Dec 2026). */
export function BaseTextForm({ id, texts }: { id: string; texts: { label: string; value: string }[] }) {
  const [state, action] = useActionState(setBaseTextAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end" data-testid="base-text-form">
      <input type="hidden" name="id" value={id} />
      {texts.map((t, i) => (
        <label key={i} className="text-sm font-semibold sm:min-w-64 sm:flex-1">
          Base text{texts.length > 1 ? ` · ${t.label}` : ""}
          <Input name="baseText" key={t.value} defaultValue={t.value} maxLength={40} placeholder="e.g. Happy Anniversary!" className="mt-1 h-10 text-sm font-normal" />
        </label>
      ))}
      <div className="flex h-10 items-center gap-2">
        <SubmitButton size="sm" variant="outline">Save base text</SubmitButton>
        <Feedback state={state} />
      </div>
    </form>
  );
}

/** Add, replace or remove the design the customer approved, shown on the order card and their order page. */
export function ApprovedImageForm({ id, url }: { id: string; url: string | null }) {
  const [state, action] = useActionState(setApprovedImageAction, undefined);
  const [uploading, setUploading] = useState(false);
  return (
    <form action={action} className="space-y-3 rounded-2xl border border-dashed border-border p-3" data-testid="approved-image-form">
      <input type="hidden" name="id" value={id} />
      <ImageField name="approvedImage" defaultValue={url} isPrivate aspect="aspect-square max-w-56" label="Approved design (the customer sees it too)" onBusy={setUploading} />
      <div className="flex items-center gap-2">
        <SubmitButton size="sm" variant="outline" disabled={uploading}>Save photo</SubmitButton>
        <Feedback state={state} />
      </div>
    </form>
  );
}

/** Post a workshop progress photo on an order. */
export function OrderProgressForm({ id }: { id: string }) {
  const [state, action] = useActionState(addOrderProgressAction, undefined);
  return (
    <form action={action} className="space-y-3 rounded-2xl border border-dashed border-border p-3">
      <input type="hidden" name="id" value={id} />
      <ImageField name="url" label="Progress photo (customer sees it on their order page)" />
      <Input name="caption" placeholder="e.g. Printing your figurine layer by layer!" maxLength={120} className="h-10 text-sm" />
      <div className="flex items-center gap-2">
        <SubmitButton size="sm" variant="outline">Post update</SubmitButton>
        <Feedback state={state} />
      </div>
    </form>
  );
}

/** Add a real customer's review from WhatsApp / Instagram / in person (with consent). */
export function CustomerReviewForm({ products }: { products: { id: string; name: string }[] }) {
  const [state, action] = useActionState(addCustomerReviewAction, undefined);
  return (
    <form action={action} className="space-y-4" data-testid="customer-review-form">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5"><Label htmlFor="cr-name">Customer name</Label><Input id="cr-name" name="name" placeholder="e.g. Hemanth" maxLength={60} required minLength={2} /></div>
        <div className="space-y-1.5"><Label htmlFor="cr-city">City (optional)</Label><Input id="cr-city" name="city" placeholder="e.g. Bangalore" maxLength={60} /></div>
        <div className="space-y-1.5">
          <Label htmlFor="cr-product">Product</Label>
          <Select id="cr-product" name="productId" defaultValue="">
            <option value="">The shop in general</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cr-rating">Stars they gave</Label>
          <Select id="cr-rating" name="rating" defaultValue="5">
            {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{"★".repeat(n)} ({n})</option>)}
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cr-source">Where they said it</Label>
          <Select id="cr-source" name="source" defaultValue="whatsapp">
            <option value="whatsapp">WhatsApp</option>
            <option value="instagram">Instagram</option>
            <option value="in_person">In person</option>
          </Select>
        </div>
        <div className="space-y-1.5"><Label htmlFor="cr-note">When (optional)</Label><Input id="cr-note" name="sourceNote" placeholder="e.g. Sept 2026" maxLength={120} /></div>
      </div>
      <div className="space-y-1.5"><Label htmlFor="cr-body">Their words</Label><Textarea id="cr-body" name="body" rows={3} maxLength={1500} required minLength={10} placeholder="Paste exactly what the customer wrote" /></div>
      <ImageField name="photoUrl" label="Their photo with the figurine (optional, with permission)" />
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="consent" required className="mt-0.5 size-5 accent-[var(--primary)]" />
        <span>This is a real customer&apos;s own words and I have their permission to publish it. <span className="text-muted-foreground">(Made-up reviews are illegal under India&apos;s e-commerce rules.)</span></span>
      </label>
      <div className="flex items-center gap-2">
        <SubmitButton size="sm">Add review</SubmitButton>
        <Feedback state={state} />
      </div>
    </form>
  );
}

export function FalAdminKeyForm() {
  const [state, action] = useActionState(saveFalAdminKeyAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-2 sm:flex-row sm:items-start">
      <div className="flex-1 space-y-1">
        <Label htmlFor="falAdminKey" className="sr-only">fal.ai admin key</Label>
        <Input id="falAdminKey" name="falAdminKey" type="password" autoComplete="off" placeholder="Paste your fal.ai ADMIN key" required />
        <Feedback state={state} />
      </div>
      <SubmitButton size="sm" className="shrink-0">Connect</SubmitButton>
    </form>
  );
}

export function MetaSettingsForm({ pixelId, hasToken, testEventCode, domainVerification }: { pixelId: string; hasToken: boolean; testEventCode: string; domainVerification: string }) {
  const [state, action] = useActionState(saveMetaSettingsAction, undefined);
  return (
    <form action={action} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="meta-pixel">Pixel (dataset) ID</Label>
        <Input id="meta-pixel" name="pixelId" defaultValue={pixelId} inputMode="numeric" autoComplete="off" placeholder="e.g. 123456789012345" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="meta-token">Conversions API access token</Label>
        <Input id="meta-token" name="capiToken" type="password" autoComplete="off" spellCheck={false} placeholder={hasToken ? "Saved — paste a new token to replace it" : "EAA…"} />
        <p className="text-xs text-muted-foreground">Stored on the server only; never shown again or sent to visitors. Leave empty to keep the saved one.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="meta-test">Test event code (optional)</Label>
          <Input id="meta-test" name="testEventCode" defaultValue={testEventCode} autoComplete="off" placeholder="TEST12345 — clear it after testing" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="meta-domain">Domain verification code (optional)</Label>
          <Input id="meta-domain" name="domainVerification" defaultValue={domainVerification} autoComplete="off" placeholder="the content=&quot;…&quot; part of the meta tag" />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton>Save</SubmitButton>
        <Feedback state={state} />
      </div>
    </form>
  );
}

/** Admin → Meta setup → Ad spend: Marketing API key (ads_read) + ad account. */
export function MetaSpendForm({ hasKey, adAccountId }: { hasKey: boolean; adAccountId: string }) {
  const [state, action] = useActionState(saveMetaSpendAction, undefined);
  return (
    <form action={action} className="space-y-4" data-testid="meta-spend-form">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="meta-ads-token">Access key with &ldquo;ads_read&rdquo;</Label>
          <Input id="meta-ads-token" name="adsToken" type="password" autoComplete="off" spellCheck={false} placeholder={hasKey ? "Saved — paste a new key to replace it" : "EAA…"} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="meta-ad-account">Ad account ID</Label>
          <Input id="meta-ad-account" name="adAccountId" defaultValue={adAccountId} inputMode="numeric" autoComplete="off" placeholder="the number after act= in Ads Manager" />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">Kept on the server only; never shown again. Leave the key box empty to keep the current one.</p>
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton>Save and read spend</SubmitButton>
        <Feedback state={state} />
      </div>
    </form>
  );
}

/** Admin → Ads: GA4 Measurement Protocol secret (sales paid in another browser → Google Ads). */
export function GaSecretForm({ hasSecret }: { hasSecret: boolean }) {
  const [state, action] = useActionState(saveGaSecretAction, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2" data-testid="ga-secret-form">
      <div className="min-w-64 flex-1 space-y-1.5">
        <Label htmlFor="ga-mp-secret">Measurement Protocol API secret</Label>
        <Input id="ga-mp-secret" name="mpSecret" type="password" autoComplete="off" spellCheck={false} placeholder={hasSecret ? "Saved — paste a new one to replace it" : "the Secret value"} />
      </div>
      <SubmitButton size="sm">Save</SubmitButton>
      <Feedback state={state} />
    </form>
  );
}

export function AdsLeadTagForm({ sendTo }: { sendTo: string }) {
  const [state, action] = useActionState(saveAdsLeadTagAction, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2" data-testid="ads-lead-tag-form">
      <div className="min-w-64 flex-1 space-y-1.5">
        <Label htmlFor="ads-lead-send-to">Google Ads lead conversion (send_to)</Label>
        <Input id="ads-lead-send-to" name="sendTo" autoComplete="off" spellCheck={false} defaultValue={sendTo} placeholder="AW-123456789/AbCdEfGhIj" />
      </div>
      <SubmitButton size="sm">Save</SubmitButton>
      <Feedback state={state} />
    </form>
  );
}

export function RefreshMetaSpendButton() {
  const [state, action] = useActionState(refreshMetaSpendAction, undefined);
  return (
    <form action={action} className="inline-flex flex-wrap items-center gap-2">
      <SubmitButton size="sm" variant="outline">Read Meta now</SubmitButton>
      <Feedback state={state} />
    </form>
  );
}

export function MetaTestButton() {
  const [state, action] = useActionState(sendMetaTestAction, undefined);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <SubmitButton size="sm" variant="outline">Send a server test event</SubmitButton>
      <Feedback state={state} />
    </form>
  );
}

export function ImportVisitsButton({ hits }: { hits: number }) {
  const [state, action] = useActionState(importPastVisitsAction, undefined);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <SubmitButton size="sm">Import {hits.toLocaleString("en-IN")} past visits</SubmitButton>
      <Feedback state={state} />
    </form>
  );
}

/** Admin → Ads: type in what Google / Meta charged (one row per day or per week). */
export function AdSpendForm({ today }: { today: string }) {
  const [state, action] = useActionState(addAdSpendAction, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2" data-testid="ad-spend-form">
      <label className="text-xs font-semibold text-muted-foreground">
        Channel
        <Select name="channel" defaultValue="Google" className="mt-1 h-10">
          <option value="Google">Google Ads</option>
          <option value="Meta">Meta ads</option>
        </Select>
      </label>
      <label className="text-xs font-semibold text-muted-foreground">
        Date
        <Input name="day" type="date" defaultValue={today} required className="mt-1 h-10 w-40" />
      </label>
      <label className="text-xs font-semibold text-muted-foreground">
        Amount (₹)
        <Input name="amount" inputMode="numeric" placeholder="e.g. 300" required className="mt-1 h-10 w-28" />
      </label>
      <label className="text-xs font-semibold text-muted-foreground">
        Note (optional)
        <Input name="note" maxLength={80} placeholder="e.g. 4–10 Nov" className="mt-1 h-10 w-40" />
      </label>
      <SubmitButton size="sm">Add spend</SubmitButton>
      <Feedback state={state} />
    </form>
  );
}

/** The running costs behind the profit card (Admin → Analytics). */
export function CostsForm({ costs }: { costs: CostSettings }) {
  const [state, action] = useActionState(saveCostsAction, undefined);
  const field = (name: keyof CostSettings, label: string, hint: string, step = "1") => (
    <div className="space-y-1">
      <Label htmlFor={`cost-${name}`}>{label}</Label>
      <Input id={`cost-${name}`} name={name} type="number" inputMode="decimal" min={0} step={step} required defaultValue={String(costs[name])} className="h-10 text-sm" />
      <p className="text-[11px] text-muted-foreground">{hint}</p>
    </div>
  );
  return (
    <form action={action} className="space-y-4" data-testid="costs-form">
      <div className="grid gap-3 sm:grid-cols-2">
        {field("productionPct", "Printing, % of the order price", "₹1,000 on a ₹3,499 solo = 28.6%", "0.1")}
        {field("shippingInr", "Courier per order (₹)", "Every order that ships")}
        {field("cashfreeFeePct", "Cashfree fee, % (GST included)", "₹161.05 on ₹6,999 = 2.3%. UPI to you is free", "0.01")}
        {field("usdToInr", "₹ per US$ (for AI spend)", "fal bills in dollars", "0.1")}
        {field("monthlyToolsInr", "Paid every month (₹)", "Total of all monthly tools")}
        <div className="space-y-1">
          <Label htmlFor="cost-monthlyToolsNote">Monthly tools</Label>
          <Input id="cost-monthlyToolsNote" name="monthlyToolsNote" defaultValue={costs.monthlyToolsNote} maxLength={120} className="h-10 text-sm" />
        </div>
        {field("yearlyToolsInr", "Paid every year (₹)", "Total of all yearly tools — add the 3rd Tripo account here")}
        <div className="space-y-1">
          <Label htmlFor="cost-yearlyToolsNote">Yearly tools</Label>
          <Input id="cost-yearlyToolsNote" name="yearlyToolsNote" defaultValue={costs.yearlyToolsNote} maxLength={120} className="h-10 text-sm" />
        </div>
      </div>
      <div className="flex items-center gap-2">
        <SubmitButton size="sm" variant="outline">Save costs</SubmitButton>
        <Feedback state={state} />
      </div>
    </form>
  );
}

/** Customer order update emails (owner, 18 Dec 2026): on/off. */
export function OrderEmailsForm({ enabled }: { enabled: boolean }) {
  const [state, action] = useActionState(setOrderEmailsAction, undefined);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3" data-testid="order-emails-form">
      <label className="flex items-center gap-2 text-sm font-semibold">
        <input type="checkbox" name="enabled" defaultChecked={enabled} className="size-4 accent-[var(--primary)]" />
        Email customers at every step (paid, printing, shipped, delivered)
      </label>
      <SubmitButton size="sm" variant="outline">Save</SubmitButton>
      <Feedback state={state} />
    </form>
  );
}

/** Sends a sample update email to any address, to see how it looks. */
export function TestOrderEmailForm() {
  const [state, action] = useActionState(sendTestOrderEmailAction, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2" data-testid="order-email-test">
      <label className="text-sm font-semibold">
        Send a test to
        <Input name="to" type="email" required maxLength={120} placeholder="you@example.com" className="mt-1 h-10 w-64 text-sm font-normal" />
      </label>
      <label className="text-sm font-semibold">
        Email
        <select name="kind" defaultValue="shipped" className="mt-1 block h-10 rounded-xl border border-border bg-surface px-3 text-sm font-normal">
          <option value="paid">Payment received</option>
          <option value="in_production">Printing started</option>
          <option value="shipped">Shipped</option>
          <option value="tracking">Tracking number</option>
          <option value="delivered">Delivered</option>
        </select>
      </label>
      <SubmitButton size="sm" variant="outline">Send test</SubmitButton>
      <Feedback state={state} />
    </form>
  );
}
