"use client";

import { useRef, useState } from "react";
import { Calculator, Link2 } from "lucide-react";
import { PaymentLinkForm, type LinkPrefill } from "@/components/admin/payment-link-form";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/primitives";
import { PERSON_PET_MAX_PETS, QUOTE_FREE, QUOTE_SIZES, QUOTE_TYPES, quotePrice, type QuoteType } from "@/lib/quote";
import type { PriceList, Product } from "@/lib/site-types";
import { formatInr } from "@/lib/utils";

type ToolProduct = Pick<Product, "id" | "name" | "sizes">;

const NO_SIZE: QuoteType[] = ["keychain", "corporate"];

/** Admin → Orders: price calculator, then a payment link with that price. */
export function OrderTools({ products, brandName, priceList }: { products: ToolProduct[]; brandName: string; priceList: PriceList }) {
  const [type, setType] = useState<QuoteType>("couple");
  const [sizeStep, setSizeStep] = useState(0);
  const [people, setPeople] = useState("3");
  const [pets, setPets] = useState("1");
  const [qty, setQty] = useState("1");
  const [linkOpen, setLinkOpen] = useState(false);
  const [prefill, setPrefill] = useState<{ key: number; value: LinkPrefill } | null>(null);
  const linkRef = useRef<HTMLDetailsElement>(null);

  const quote = quotePrice({ type, sizeStep, people: Number(people) || 3, pets: Number(pets) || 1, qty: Number(qty) || 1 }, products, priceList);

  const useQuote = () => {
    if (!quote.ok) return;
    setPrefill({
      key: Date.now(),
      value: { amount: quote.total, description: quote.title, productId: quote.productId, sizeId: quote.sizeId, qty: quote.qty },
    });
    setLinkOpen(true);
    requestAnimationFrame(() => linkRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  return (
    <div className="space-y-4">
      <details className="rounded-3xl border border-border bg-surface p-5 shadow-[var(--shadow-soft)]" data-testid="price-calculator">
        <summary className="cursor-pointer text-base font-bold">
          <Calculator className="mr-1.5 inline size-4 text-primary" /> Price calculator
          <span className="ml-2 text-sm font-normal text-muted-foreground">quote any piece from your price list</span>
        </summary>
        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          <label className="text-sm font-semibold sm:col-span-2">
            What
            <Select value={type} onChange={(e) => setType(e.target.value as QuoteType)} className="mt-1" aria-label="Figurine type">
              {QUOTE_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </Select>
          </label>
          {!NO_SIZE.includes(type) && (
            <label className="text-sm font-semibold">
              Size
              <Select value={sizeStep} onChange={(e) => setSizeStep(Number(e.target.value))} className="mt-1" aria-label="Quote size">
                {QUOTE_SIZES.map((s) => (
                  <option key={s.step} value={s.step}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </label>
          )}
          {type === "family" && (
            <label className="text-sm font-semibold">
              People
              <Input inputMode="numeric" value={people} onChange={(e) => setPeople(e.target.value.replace(/\D/g, "").slice(0, 2))} className="mt-1" aria-label="People" />
            </label>
          )}
          {type === "personPet" && (
            <label className="text-sm font-semibold">
              Pets (up to {PERSON_PET_MAX_PETS})
              <Input inputMode="numeric" value={pets} onChange={(e) => setPets(e.target.value.replace(/\D/g, "").slice(0, 1))} className="mt-1" aria-label="Pets" />
            </label>
          )}
          <label className="text-sm font-semibold">
            {type === "corporate" ? "Pieces (people)" : "How many"}
            <Input inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, "").slice(0, 3))} className="mt-1" aria-label="How many" />
          </label>
        </div>

        <div className="mt-4 rounded-2xl bg-muted p-4" data-testid="quote-result" aria-live="polite">
          {quote.ok ? (
            <>
              <p className="text-2xl font-extrabold" data-testid="quote-total">
                {formatInr(quote.total)}
                {quote.qty > 1 && <span className="ml-2 text-sm font-semibold text-muted-foreground">({formatInr(quote.each)} each)</span>}
              </p>
              <ul className="mt-2 space-y-0.5 text-sm">
                {quote.lines.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
              {quote.note && <p className="mt-2 text-sm font-semibold text-accent">{quote.note}</p>}
              <p className="mt-2 text-xs text-muted-foreground">Free: {QUOTE_FREE.join(", ")}.</p>
              <Button type="button" size="sm" className="mt-3" onClick={useQuote}>
                <Link2 /> Make payment link with this price
              </Button>
            </>
          ) : (
            <p className="text-sm font-medium text-destructive">{quote.error}</p>
          )}
        </div>
      </details>

      <details
        ref={linkRef}
        open={linkOpen}
        onToggle={(e) => setLinkOpen(e.currentTarget.open)}
        className="rounded-3xl border border-border bg-surface p-5 shadow-[var(--shadow-soft)]"
        data-testid="new-payment-link"
      >
        <summary className="cursor-pointer text-base font-bold">
          <Link2 className="mr-1.5 inline size-4 text-primary" /> New payment link
          <span className="ml-2 text-sm font-normal text-muted-foreground">for a price agreed on WhatsApp — becomes a real order, marked paid automatically</span>
        </summary>
        <div className="mt-4">
          <PaymentLinkForm key={prefill?.key ?? 0} products={products} brandName={brandName} prefill={prefill?.value} />
        </div>
      </details>
    </div>
  );
}
