"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarClock, CheckCircle2, MessageCircle, Minus, Plus, Sparkles, Truck } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { arrivalWindow, formatDay, indiaToday, isoDay } from "@/lib/delivery";
import { CALCULATOR_PATH, calculatorUsesBulkTiming, calculatorWhatsappText, evaluateBulkTargetDate, evaluateTargetDate, studioHrefForType } from "@/lib/price-calculator";
import { BULK_LONG_MIN_QTY, bulkShipDays } from "@/lib/bulk-timing";
import { FAMILY_MAX_PEOPLE, PERSON_PET_MAX_PETS, QUOTE_SIZES, QUOTE_TYPES, quotePrice, type QuoteType } from "@/lib/quote";
import type { PriceList, Product, SiteSettings } from "@/lib/site-types";
import { cn, formatInr, waLink, withInches } from "@/lib/utils";

type CalcProduct = Pick<Product, "id" | "name" | "sizes">;
type Timing = Pick<SiteSettings, "designDays" | "productionDaysMin" | "productionDaysMax" | "deliveryDaysMin" | "deliveryDaysMax">;

export function PriceDeliveryCalculator({
  products,
  priceList,
  timing,
  whatsapp,
  showFullPageLink = false,
}: {
  products: CalcProduct[];
  priceList: PriceList;
  timing: Timing;
  whatsapp?: string | null;
  showFullPageLink?: boolean;
}) {
  // Show only quote types that work with the live catalog + price list.
  const availableTypes = useMemo(
    () =>
      QUOTE_TYPES.filter((t) =>
        quotePrice(
          { type: t.id, sizeStep: 0, people: 3, qty: t.id === "corporate" ? priceList.corporateMinQty : 1, pets: 1 },
          products,
          priceList,
        ).ok,
      ),
    [products, priceList],
  );

  const [type, setType] = useState<QuoteType>(availableTypes[0]?.id ?? "solo");
  const [sizeStep, setSizeStep] = useState(0);
  const [people, setPeople] = useState(3);
  const [pets, setPets] = useState(1);
  const [qty, setQty] = useState(1);
  const [needBy, setNeedBy] = useState("");

  const window = useMemo(() => arrivalWindow(timing), [timing]);
  const todayIso = useMemo(() => isoDay(indiaToday()), []);
  const quote = useMemo(
    () => quotePrice({ type, sizeStep, people, qty, pets }, products, priceList),
    [type, sizeStep, people, qty, pets, products, priceList],
  );
  // Owner, 7 Dec 2026: 40 or more figurines take about 18–20 days to ship after all designs are approved.
  const bulkTiming = calculatorUsesBulkTiming(type, qty);
  const verdict = useMemo(
    () => (bulkTiming ? evaluateBulkTargetDate(needBy, timing.deliveryDaysMax) : evaluateTargetDate(needBy, window)),
    [bulkTiming, needBy, window, timing.deliveryDaysMax],
  );

  const onTypeChange = (next: QuoteType) => {
    setType(next);
    if (next === "corporate") setQty(Math.max(priceList.corporateMinQty, 10));
    else if (type === "corporate") setQty(1);
    if (next === "keychain" || next === "corporate") setSizeStep(0);
  };

  const hasSizes = type !== "keychain" && type !== "corporate";
  const arrivalRange = window && !bulkTiming ? `${formatDay(window.from)} – ${formatDay(window.to)}` : null;
  const studioHref = studioHrefForType(type, products);
  const waHref =
    whatsapp && quote.ok
      ? waLink(
          whatsapp,
          calculatorWhatsappText({
            title: quote.title,
            totalInr: quote.total,
            needBy: needBy || undefined,
            arrivalRange,
          }),
        )
      : null;

  const inclusions =
    type === "keychain"
      ? ["Free design preview before paying", "Multi-colour PLA+ 3D print (no paint)", "Free delivery anywhere in India"]
      : ["Free design preview before paying", "Free 3–4 cm black name base", "Pose & chunky props included", "Free delivery anywhere in India"];

  return (
    <section
      id="calculator"
      data-testid="price-calculator"
      className="scroll-mt-20 rounded-3xl border border-border bg-surface p-5 shadow-[var(--shadow-soft)] sm:p-7"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-xs font-semibold tracking-[0.18em] text-accent uppercase">Live calculator</p>
          <h2 className="mt-1 text-2xl font-semibold">Check your exact price &amp; delivery date</h2>
        </div>
        {showFullPageLink && (
          <Link href={CALCULATOR_PATH} className="text-sm font-semibold text-accent underline underline-offset-4">
            Open full calculator page →
          </Link>
        )}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="space-y-5">
          {/* 1. Piece type */}
          <fieldset>
            <legend className="text-sm font-semibold">1. What are you making?</legend>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {availableTypes.map((t) => {
                const active = t.id === type;
                return (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={active}
                    data-testid={`calc-type-${t.id}`}
                    onClick={() => onTypeChange(t.id)}
                    className={cn(
                      "rounded-full border px-3.5 py-2 text-sm font-medium transition",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background text-foreground hover:border-primary",
                    )}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* 2. Size */}
          {hasSizes && (
            <fieldset>
              <legend className="text-sm font-semibold">2. Pick a size (figure height; free base adds 3–4 cm)</legend>
              <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {QUOTE_SIZES.map((s) => {
                  const active = s.step === sizeStep;
                  const preview = quotePrice({ type, sizeStep: s.step, people, qty: 1, pets }, products, priceList);
                  return (
                    <button
                      key={s.step}
                      type="button"
                      aria-pressed={active}
                      data-testid={`calc-size-${s.step}`}
                      onClick={() => setSizeStep(s.step)}
                      className={cn(
                        "flex flex-col rounded-2xl border p-3 text-left transition",
                        active ? "border-primary bg-background ring-2 ring-primary/25" : "border-border bg-background hover:border-primary/60",
                      )}
                    >
                      <span className="text-sm font-semibold">{withInches(s.label)}</span>
                      {preview.ok && <span className="mt-1 text-sm font-bold text-accent">{formatInr(preview.each)}</span>}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}

          {/* 3. People / Pets / Quantity */}
          <div className="grid gap-4 sm:grid-cols-2">
            {type === "family" && (
              <div className="rounded-2xl border border-border bg-background p-3.5">
                <label htmlFor="calc-people" className="block text-sm font-semibold">People on the base (3–{FAMILY_MAX_PEOPLE})</label>
                <div className="mt-2 flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Fewer people"
                    onClick={() => setPeople((n) => Math.max(3, n - 1))}
                    className="flex size-9 items-center justify-center rounded-xl border border-border bg-surface hover:border-primary"
                  >
                    <Minus className="size-4" />
                  </button>
                  <input
                    id="calc-people"
                    data-testid="calc-people"
                    type="number"
                    min={3}
                    max={FAMILY_MAX_PEOPLE}
                    value={people}
                    onChange={(e) => setPeople(Math.min(FAMILY_MAX_PEOPLE, Math.max(3, Number(e.target.value) || 3)))}
                    className="h-9 w-16 rounded-xl border border-border bg-surface text-center text-sm font-semibold"
                  />
                  <button
                    type="button"
                    aria-label="More people"
                    onClick={() => setPeople((n) => Math.min(FAMILY_MAX_PEOPLE, n + 1))}
                    className="flex size-9 items-center justify-center rounded-xl border border-border bg-surface hover:border-primary"
                  >
                    <Plus className="size-4" />
                  </button>
                </div>
              </div>
            )}

            {type === "personPet" && (
              <div className="rounded-2xl border border-border bg-background p-3.5">
                <label htmlFor="calc-pets" className="block text-sm font-semibold">Number of pets (1–{PERSON_PET_MAX_PETS})</label>
                <div className="mt-2 flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Fewer pets"
                    onClick={() => setPets((n) => Math.max(1, n - 1))}
                    className="flex size-9 items-center justify-center rounded-xl border border-border bg-surface hover:border-primary"
                  >
                    <Minus className="size-4" />
                  </button>
                  <input
                    id="calc-pets"
                    data-testid="calc-pets"
                    type="number"
                    min={1}
                    max={PERSON_PET_MAX_PETS}
                    value={pets}
                    onChange={(e) => setPets(Math.min(PERSON_PET_MAX_PETS, Math.max(1, Number(e.target.value) || 1)))}
                    className="h-9 w-16 rounded-xl border border-border bg-surface text-center text-sm font-semibold"
                  />
                  <button
                    type="button"
                    aria-label="More pets"
                    onClick={() => setPets((n) => Math.min(PERSON_PET_MAX_PETS, n + 1))}
                    className="flex size-9 items-center justify-center rounded-xl border border-border bg-surface hover:border-primary"
                  >
                    <Plus className="size-4" />
                  </button>
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-border bg-background p-3.5">
              <label htmlFor="calc-qty" className="block text-sm font-semibold">Quantity</label>
              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  onClick={() => setQty((n) => Math.max(1, n - 1))}
                  className="flex size-9 items-center justify-center rounded-xl border border-border bg-surface hover:border-primary"
                >
                  <Minus className="size-4" />
                </button>
                <input
                  id="calc-qty"
                  data-testid="calc-qty"
                  type="number"
                  min={1}
                  max={200}
                  value={qty}
                  onChange={(e) => setQty(Math.min(200, Math.max(1, Number(e.target.value) || 1)))}
                  className="h-9 w-20 rounded-xl border border-border bg-surface text-center text-sm font-semibold"
                />
                <button
                  type="button"
                  aria-label="Increase quantity"
                  onClick={() => setQty((n) => Math.min(200, n + 1))}
                  className="flex size-9 items-center justify-center rounded-xl border border-border bg-surface hover:border-primary"
                >
                  <Plus className="size-4" />
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-background p-3.5">
              <label htmlFor="calc-need-by" className="flex items-center gap-1.5 text-sm font-semibold">
                <CalendarClock className="size-4 text-accent" /> Need it by? <span className="font-normal text-muted-foreground">(optional)</span>
              </label>
              <input
                id="calc-need-by"
                data-testid="calc-need-by"
                type="date"
                min={todayIso}
                value={needBy}
                onChange={(e) => setNeedBy(e.target.value)}
                className="mt-2 h-9 w-full rounded-xl border border-border bg-surface px-3 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Result box */}
        <div className="flex flex-col justify-between rounded-3xl border border-primary/20 bg-background p-5" data-testid="calc-result">
          <div>
            {quote.ok ? (
              <>
                <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">{quote.title}</p>
                <p className="mt-1 text-3xl font-bold tracking-tight" data-testid="calc-total">
                  {formatInr(quote.total)}
                </p>
                <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
                  {quote.lines.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                {quote.note && (
                  <p className="mt-2.5 rounded-xl bg-accent-soft px-3 py-2 text-xs font-medium text-foreground">
                    {quote.note}
                  </p>
                )}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">{quote.error}</p>
            )}

            {bulkTiming && (
              <div className="mt-4 rounded-2xl border border-border bg-surface p-3.5 text-sm" data-testid="calc-delivery">
                <p className="flex items-center gap-1.5 font-semibold">
                  <Truck className="size-4 shrink-0 text-mint" /> Ready to ship in about {bulkShipDays()} after you approve all the designs
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  For {BULK_LONG_MIN_QTY} or more pieces, then by courier. Free pan-India delivery. We confirm the date with your quote.
                </p>
              </div>
            )}

            {window && arrivalRange && (
              <div className="mt-4 rounded-2xl border border-border bg-surface p-3.5 text-sm" data-testid="calc-delivery">
                <p className="flex items-center gap-1.5 font-semibold">
                  <Truck className="size-4 shrink-0 text-mint" /> Order today → arrives {arrivalRange}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Typically {window.minDays}–{window.maxDays} days across India, often sooner. Free pan-India delivery.
                </p>
              </div>
            )}

            {verdict && (
              <p
                data-testid="calc-date-verdict"
                className={cn(
                  "mt-3 rounded-2xl border px-3.5 py-2.5 text-xs font-medium",
                  verdict.status === "safe"
                    ? "border-mint/40 bg-mint/10 text-foreground"
                    : "border-sun/60 bg-sun-soft text-foreground",
                )}
              >
                {verdict.text}
              </p>
            )}

            <ul className="mt-4 space-y-1.5 text-xs text-muted-foreground">
              {inclusions.map((item) => (
                <li key={item} className="flex items-center gap-1.5">
                  <CheckCircle2 className="size-3.5 shrink-0 text-mint" /> {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-5 flex flex-col gap-2.5">
            <Link
              href={studioHref}
              data-testid="calc-preview"
              className={cn(buttonClass("primary", "lg"), "w-full bg-gold text-primary hover:bg-gold-light")}
            >
              <Sparkles className="size-4" /> Get a free preview <ArrowRight className="size-4" />
            </Link>
            {waHref && (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="calc-whatsapp"
                className={cn(buttonClass("whatsapp", "md"), "w-full")}
              >
                <MessageCircle className="size-4" /> Send this quote on WhatsApp
              </a>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
