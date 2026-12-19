import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { LandingStickyBar } from "@/components/site/landing-sticky-bar";
import { PriceDeliveryCalculator } from "@/components/site/price-delivery-calculator";
import { ShortAnswer } from "@/components/site/short-answer";
import { calculatorAnswer } from "@/lib/answer-blocks";
import { getSettings, listProducts, productUpdatedAt } from "@/lib/data/site";
import { arrivalWindow } from "@/lib/delivery";
import { pageUpdatedAt } from "@/lib/page-dates";
import { CALCULATOR_PATH, CALCULATOR_TITLE, calculatorDescription } from "@/lib/price-calculator";
import { pageShareMeta } from "@/lib/seo";
import { DEFAULT_PRICE_LIST, DEFAULT_SETTINGS } from "@/lib/site-types";
import { breadcrumbLd, faqLd, guidePageLd, jsonLd } from "@/lib/structured-data";
import { isSparky } from "@/lib/theme";
import { formatInr } from "@/lib/utils";

export const dynamic = "force-dynamic";

/**
 * Yours3D-only live Price & Delivery Calculator (Round 2 Exp 3, 7 Dec 2026).
 * Uses quotePrice(), arrivalWindow(), live catalog products and settings.priceList —
 * zero hard-coded prices or dates. Hidden/redirected on Sparky3D Craft Co.
 */
export async function generateMetadata(): Promise<Metadata> {
  if (isSparky()) return { title: "Page not found", robots: { index: false } };
  const [products, settings] = await Promise.all([listProducts().catch(() => []), getSettings().catch(() => DEFAULT_SETTINGS)]);
  const description = calculatorDescription(products, arrivalWindow(settings));
  return {
    title: CALCULATOR_TITLE,
    description,
    alternates: { canonical: CALCULATOR_PATH },
    ...pageShareMeta({ title: CALCULATOR_TITLE, description, url: CALCULATOR_PATH, siteName: settings.brandName }),
  };
}

export default async function PriceCalculatorPage() {
  if (isSparky()) notFound();
  const [products, settings, productDates] = await Promise.all([
    listProducts(),
    getSettings(),
    productUpdatedAt().catch(() => new Map<string, Date>()),
  ]);
  const window = arrivalWindow(settings);
  const city = settings.city || "Bengaluru";
  const pl = settings.priceList ?? DEFAULT_PRICE_LIST;
  const description = calculatorDescription(products, window);
  const updated = pageUpdatedAt(CALCULATOR_PATH, productDates.values());

  const faqs = [
    {
      question: "Are the calculator prices the exact prices I pay?",
      answer: "Yes. Every price in the calculator comes straight from our live catalog and price list, the same ones the design studio and cart use. Free delivery across India and the free 3–4 cm black name base (on figurines) are already included.",
    },
    {
      question: "How is the delivery date worked out?",
      answer: window
        ? `It adds our current design approval time (${settings.designDays} ${settings.designDays === 1 ? "day" : "days"}), multi-colour printing (${settings.productionDaysMin}–${settings.productionDaysMax} days) and pan-India courier transit (${settings.deliveryDaysMin}–${settings.deliveryDaysMax} days). That comes to ${window.minDays}–${window.maxDays} days in total, often sooner.`
        : "Every piece is made to order in Bengaluru and shipped free anywhere in India.",
    },
    {
      question: "Do I pay to see my design preview?",
      answer: "No. Uploading your photo and seeing the AI design preview is free, and you can ask for changes before deciding. Full payment is taken only when you approve and place the order.",
    },
    {
      question: "What if I need a size bigger than 20 cm or a bulk order of 50+?",
      answer: `Pieces up to 15 inches (about 38 cm), combinations not listed in the calculator, and team orders of ${pl.corporateMinQty}+ pieces (${formatInr(pl.corporateEach)} each for mini-mes) or 50+ keychains can be sent straight to WhatsApp from the calculator for a quick confirmation.`,
    },
  ];

  const ld = [
    breadcrumbLd([
      { name: "Home", path: "/" },
      { name: "Prices in India", path: "/3d-miniature-price-in-india" },
      { name: "Price & delivery calculator", path: CALCULATOR_PATH },
    ]),
    faqLd(faqs),
    guidePageLd({
      name: CALCULATOR_TITLE,
      description,
      path: CALCULATOR_PATH,
      products,
      dateModified: updated,
    }),
  ].filter(Boolean);

  return (
    <article className="pb-24 sm:pb-16">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <header className="relative overflow-hidden bg-primary text-primary-foreground">
        <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(ellipse_at_80%_20%,rgb(201_169_110/0.25),transparent_60%)]" />
        <div className="relative mx-auto max-w-4xl px-4 py-10 sm:px-6 md:py-14">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-xs text-primary-foreground/70">
            <Link href="/" className="hover:text-gold-light">Home</Link>
            <ChevronRight className="size-3" />
            <Link href="/3d-miniature-price-in-india" className="hover:text-gold-light">Prices in India</Link>
            <ChevronRight className="size-3" />
            <span className="text-gold-light">Price &amp; delivery calculator</span>
          </nav>
          <h1 className="mt-4 text-3xl leading-tight font-semibold text-balance sm:text-5xl">
            3D miniature price &amp; delivery calculator (India)
          </h1>
          <p className="mt-4 max-w-2xl text-base text-pretty text-primary-foreground/80 sm:text-lg" data-testid="calc-page-summary">
            Pick who&apos;s in your miniature, choose the height and enter your event date to see the live price and pan-India delivery window from {settings.brandName} ({city}). Free preview before paying; free delivery anywhere in India.
          </p>
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-12 px-4 pt-10 sm:px-6">
        <PriceDeliveryCalculator
          products={products}
          priceList={pl}
          timing={{
            designDays: settings.designDays,
            productionDaysMin: settings.productionDaysMin,
            productionDaysMax: settings.productionDaysMax,
            deliveryDaysMin: settings.deliveryDaysMin,
            deliveryDaysMax: settings.deliveryDaysMax,
          }}
          whatsapp={settings.whatsapp}
        />

        <ShortAnswer answer={calculatorAnswer({ brand: settings.brandName, city, products, window }, pl)} />

        <section>
          <h2 className="text-2xl font-semibold">Questions about pricing and delivery</h2>
          <div className="mt-4 space-y-3">
            {faqs.map((f) => (
              <details key={f.question} className="group rounded-2xl border border-border bg-background px-5 open:bg-surface">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold [&::-webkit-details-marker]:hidden">
                  {f.question}
                  <ChevronRight className="size-5 shrink-0 text-muted-foreground transition group-open:rotate-90" />
                </summary>
                <p className="pb-5 text-sm leading-relaxed text-muted-foreground">{f.answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-lg font-semibold">Next</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            <li><Link href="/3d-miniature-price-in-india" className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">Full price guide &amp; comparison</Link></li>
            <li><Link href="/3d-miniature-from-photo" className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">How a 3D miniature is made</Link></li>
            <li><Link href="/products" className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">Shop the catalog</Link></li>
            <li><Link href="/gifts" className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">Gift ideas by occasion</Link></li>
          </ul>
        </section>
      </div>

      <LandingStickyBar
        previewHref="/studio"
        whatsapp={settings.whatsapp}
        waText="Hi! I used the 3D miniature price calculator and want to start with a free preview."
      />
    </article>
  );
}
