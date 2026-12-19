"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { Check, Copy, Link2, MessageCircle } from "lucide-react";
import { createPaymentLinkAction, type PaymentLinkState } from "@/app/admin/actions";
import { ImageField } from "@/components/admin/image-field";
import { Button, buttonClass } from "@/components/ui/button";
import { Input, Select, Spinner, Textarea } from "@/components/ui/primitives";
import { unitPrice, type Product } from "@/lib/site-types";
import { formatInr, orderNo, waLink } from "@/lib/utils";

type LinkProduct = Pick<Product, "id" | "name" | "sizes">;

/** Filled in from the price calculator ("Make payment link with this price"). */
export type LinkPrefill = { amount: number; description: string; productId?: string; sizeId?: string; qty?: number };

function Submit({ uploading }: { uploading: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending || uploading}>
      {pending ? <Spinner className="size-4" /> : <Link2 />} Create payment link
    </Button>
  );
}

/** Admin → Orders: make a payment link for a deal agreed on WhatsApp. */
export function PaymentLinkForm({ products, brandName, prefill }: { products: LinkProduct[]; brandName: string; prefill?: LinkPrefill }) {
  const [state, action] = useActionState<PaymentLinkState, FormData>(createPaymentLinkAction, undefined);
  const [productId, setProductId] = useState(prefill?.productId ?? "");
  const [sizeId, setSizeId] = useState(prefill?.sizeId ?? "");
  const [qty, setQty] = useState(String(prefill?.qty ?? 1));
  const [amount, setAmount] = useState(prefill ? String(prefill.amount) : "");
  // A calculator quote keeps its own total (family, pet, corporate prices aren't catalog sizes).
  const [amountEdited, setAmountEdited] = useState(Boolean(prefill));
  const [copied, setCopied] = useState(false);

  const product = products.find((p) => p.id === productId);
  const size = product?.sizes.find((s) => s.id === sizeId);
  const pieces = Math.max(1, Math.min(500, Number(qty) || 1));
  const each = size ? unitPrice(size, pieces) : null;
  const catalogPrice = each ? each * pieces : null;

  // Until the owner types their own amount, the amount follows the catalog price.
  const shownAmount = amountEdited ? amount : catalogPrice ? String(catalogPrice) : amount;

  const pickProduct = (id: string) => {
    setProductId(id);
    const p = products.find((x) => x.id === id);
    setSizeId(p?.sizes.find((s) => s.priceInr)?.id ?? p?.sizes[0]?.id ?? "");
    setAmountEdited(false);
  };

  const done = state && "url" in state ? state : null;
  const [uploading, setUploading] = useState(false);
  // A new link starts with an empty photo, so one customer's design never lands on the next order.
  const [photoKey, setPhotoKey] = useState(0);
  if (done && done.orderNumber !== photoKey) setPhotoKey(done.orderNumber);
  const message = done
    ? `Hi ${done.customerName}! Here's the secure payment link for your ${brandName} order ${orderNo(done.orderNumber)} — ${done.title}, ${formatInr(done.amountInr)}:\n${done.url}\n\nOpen it, fill in your delivery address, then pay by UPI, card or net banking. Free delivery across India in 7–10 days.`
    : "";

  return (
    <div className="space-y-4">
      <form action={action} className="grid gap-3 sm:grid-cols-2" data-testid="payment-link-form">
        <label className="text-sm font-semibold sm:col-span-2">
          What are they buying?
          <Select name="productId" value={productId} onChange={(e) => pickProduct(e.target.value)} className="mt-1" aria-label="Product">
            <option value="">Custom item — I&apos;ll describe it</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </label>
        {product && (
          <>
            <label className="text-sm font-semibold">
              Size
              <Select
                name="sizeId"
                value={sizeId}
                onChange={(e) => {
                  setSizeId(e.target.value);
                  setAmountEdited(false);
                }}
                className="mt-1"
                aria-label="Size"
              >
                {product.sizes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                    {s.priceInr ? ` — ${formatInr(s.priceInr)}` : " — price on request"}
                  </option>
                ))}
              </Select>
            </label>
            <label className="text-sm font-semibold">
              Quantity
              <Input
                name="qty"
                inputMode="numeric"
                value={qty}
                onChange={(e) => {
                  setQty(e.target.value.replace(/\D/g, "").slice(0, 3));
                  setAmountEdited(false);
                }}
                className="mt-1"
                aria-label="Quantity"
              />
            </label>
          </>
        )}
        <label className="text-sm font-semibold sm:col-span-2">
          {product ? "Description (optional — shown to the customer)" : "Description (shown to the customer)"}
          <Input
            name="description"
            maxLength={120}
            defaultValue={prefill?.description}
            placeholder={product ? `${product.name}${pieces > 1 ? ` ×${pieces}` : ""}` : "e.g. Couple figurine with their dog, 15 cm"}
            className="mt-1"
            aria-label="Description"
          />
        </label>
        <label className="text-sm font-semibold">
          Amount (₹)
          <Input
            name="amount"
            inputMode="numeric"
            value={shownAmount}
            onChange={(e) => {
              setAmount(e.target.value.replace(/[^\d]/g, "").slice(0, 7));
              setAmountEdited(true);
            }}
            placeholder="e.g. 5999"
            required={!catalogPrice}
            className="mt-1"
            aria-label="Amount"
          />
          {catalogPrice && amountEdited && Number(amount) !== catalogPrice && (
            <span className="mt-1 block text-xs font-normal text-muted-foreground">Catalog price would be {formatInr(catalogPrice)}.</span>
          )}
          {each && pieces >= 2 && size?.bulkMinQty && pieces >= size.bulkMinQty && !amountEdited && (
            <span className="mt-1 block text-xs font-normal text-mint">Bulk price {formatInr(each)} each applied.</span>
          )}
        </label>
        <label className="text-sm font-semibold">
          Customer name
          <Input name="customerName" required maxLength={80} placeholder="e.g. Priya" className="mt-1" aria-label="Customer name" />
        </label>
        <label className="text-sm font-semibold">
          Customer WhatsApp
          <Input name="whatsapp" required inputMode="tel" maxLength={20} placeholder="10-digit number" className="mt-1" aria-label="Customer WhatsApp" />
        </label>
        <label className="text-sm font-semibold">
          Note for you (optional, not shown to them)
          <Textarea name="note" maxLength={500} rows={1} placeholder="e.g. agreed on WhatsApp 4 Nov, ₹500 off" className="mt-1" aria-label="Note" />
        </label>
        <label className="text-sm font-semibold sm:col-span-2">
          Text on the base (optional, the customer can fill it in too)
          <Input name="baseText" maxLength={40} placeholder="e.g. Happy Anniversary!" className="mt-1" aria-label="Base text" />
        </label>
        <div className="sm:col-span-2">
          <ImageField key={photoKey} name="approvedImage" isPrivate aspect="aspect-square max-w-56" label="Approved design photo (optional, shown to the customer)" onBusy={setUploading} />
          <p className="mt-1 text-xs text-muted-foreground">The order card shows this instead of the product picture. The customer can add their own photos on the payment page too.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <Submit uploading={uploading} />
          {state && "error" in state && (
            <p className="text-sm font-medium text-destructive" role="alert">
              {state.error}
            </p>
          )}
        </div>
      </form>

      {done && (
        <div className="space-y-3 rounded-3xl border border-mint/40 bg-mint-soft p-4" data-testid="payment-link-result">
          <p className="font-semibold">
            <Check className="mr-1 inline size-4" /> Order {orderNo(done.orderNumber)} created · {formatInr(done.amountInr)}
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input readOnly value={done.url} className="font-mono text-xs" aria-label="Payment link" onFocus={(e) => e.currentTarget.select()} />
            <Button
              type="button"
              variant="outline"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(done.url);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                } catch {
                  /* the field is selectable as a fallback */
                }
              }}
            >
              {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy link"}
            </Button>
            <a href={waLink(done.whatsapp, message)} target="_blank" rel="noopener noreferrer" className={buttonClass("whatsapp")} data-testid="payment-link-whatsapp">
              <MessageCircle /> Send on WhatsApp
            </a>
          </div>
          <p className="text-xs text-muted-foreground">
            The page asks for their delivery address and photos first, then opens the payment. It&apos;s marked paid automatically when they pay. Opening the link yourself while logged in to admin won&apos;t change where the sale is credited.
          </p>
        </div>
      )}
    </div>
  );
}
