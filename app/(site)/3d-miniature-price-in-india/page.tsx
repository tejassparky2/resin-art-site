import type { Metadata } from "next";
import { ShortAnswer } from "@/components/site/short-answer";
import { Showcase } from "@/components/site/showcase";
import { showcaseFor } from "@/lib/showcase";
import { MiniaturePricePicker } from "@/components/site/miniature-price-picker";
import { LandingStickyBar } from "@/components/site/landing-sticky-bar";
import { PanIndiaDeliveryStrip } from "@/components/site/pan-india-strip";
import { priceAnswer } from "@/lib/answer-blocks";
import { SparkyPriceGuide, sparkyGuideMetadata } from "@/components/site/sparky-guides";
import { isSparky } from "@/lib/theme";
import { localCity, localPagePath } from "@/lib/city";
import Link from "next/link";
import { ArrowRight, CheckCircle2, ChevronRight, Sparkles } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { getSettings, listProducts, listPublicGallery, productUpdatedAt } from "@/lib/data/site";
import { formatUpdated, isoUpdated, pageUpdatedAt } from "@/lib/page-dates";
import { arrivalWindow } from "@/lib/delivery";
import { breadcrumbLd, faqLd, guidePageLd, jsonLd } from "@/lib/structured-data";
import { cn, formatInr, withInches } from "@/lib/utils";
import { DEFAULT_PRICE_LIST, DEFAULT_SETTINGS, figurineRange } from "@/lib/site-types";
import { fitDescription, pageShareMeta } from "@/lib/seo";
import { fitSentences } from "@/lib/meta-text";

export const dynamic = "force-dynamic";

const YOURS_META: Metadata = {
  title: "3D Miniature Price in India (2026): Every Size, Compared",
  description:
    "What a custom 3D miniature statue from a photo costs in India: every size and price at Yours3D, what changes the price, and how studios, marketplaces and hand-painted figurines compare. Free delivery, free preview.",
  alternates: { canonical: "/3d-miniature-price-in-india" },
};

/**
 * "3d miniature price in india" / "3d miniature statue cost" are the price
 * queries Indians type (Google autocomplete, Oct 2026) and no studio answers
 * them on a page of their own. Our prices come from the live catalog; the
 * market ranges below are what public listings showed when we checked, and
 * the page says so.
 */
export async function generateMetadata(): Promise<Metadata> {
  if (isSparky()) return sparkyGuideMetadata("/3d-miniature-price-in-india");
  // The live price range in the title (Search Console, 27 Nov 2026: position 6.5, 51 impressions, 0 clicks).
  // It's the same figurine range as the page's answer box: lowest (a pet piece) to highest, from the catalog.
  const [products, settings] = await Promise.all([listProducts(), getSettings().catch(() => DEFAULT_SETTINGS)]);
  const range = figurineRange(products);
  const meta = range
    ? {
        ...YOURS_META,
        title: `3D Miniature Price in India 2026: ${formatInr(range.min)} to ${formatInr(range.max)}`,
        description: priceGuideDescription(range),
      }
    : YOURS_META;
  // Its own share card, so a shared link doesn't show the home page's title (GEO audit, 2 Dec 2026).
  return {
    ...meta,
    ...pageShareMeta({ title: meta.title as string, description: meta.description!, url: "/3d-miniature-price-in-india", siteName: settings.brandName }),
  };
}

/** The price guide's description with the live figurine range (meta tag and WebPage markup). */
function priceGuideDescription(range: { min: number; max: number }): string {
  return fitSentences([
    `Every size and price for a custom 3D miniature from your photo: ${formatInr(range.min)} to ${formatInr(range.max)} by product and size.`,
    "Free delivery across India and a free design preview.",
    "How studios, marketplaces and hand-painted figurines compare.",
  ]);
}

// Market ranges below were checked 2 Dec 2026 on sellers' own sites, IndiaMART and Amazon.in
// (sources: docs/ai-context/reports/Competitor profiles 2026-12-02.md). Re-check before changing a number.
export default async function PriceGuide() {
  if (isSparky()) return <SparkyPriceGuide />;
  const [products, settings, productDates, gallery] = await Promise.all([
    listProducts(),
    getSettings(),
    productUpdatedAt().catch(() => new Map<string, Date>()),
    listPublicGallery().catch(() => []),
  ]);
  // The page's last real change: its own text or the latest product (price) save, the same date as the sitemap.
  const updated = pageUpdatedAt("/3d-miniature-price-in-india", productDates.values());
  const window = arrivalWindow(settings);
  const rows = products.flatMap((p) => p.sizes.filter((z) => z.priceInr).map((z) => ({ product: p.name, id: p.id, size: withInches(z.label), price: z.priceInr! })));
  // The headline range is for figurines; keychains are listed in the table with their own price.
  const range = figurineRange(products);
  const pickerOptions = products
    .filter((p) => ["solo-figurine", "couple-figurine", "family-figurine", "pet-figurine"].includes(p.id))
    .map((p) => ({
      id: p.id,
      name: p.name,
      sizes: p.sizes.flatMap((size) => typeof size.priceInr === "number" && size.priceInr > 0
        ? [{ id: size.id, label: withInches(size.label), priceInr: size.priceInr }]
        : []),
    }))
    .filter((p) => p.sizes.length > 0);
  const min = range?.min ?? null;
  const max = range?.max ?? null;
  const quoted = products.filter((p) => !p.sizes.some((z) => z.priceInr));
  const city = settings.city || "Bengaluru";
  const pl = settings.priceList ?? DEFAULT_PRICE_LIST;

  const faqs = [
    {
      question: "How much does a 3D miniature cost in India?",
      answer: min
        ? `At ${settings.brandName}, a custom 3D miniature made from your photo costs ${formatInr(min)} to ${formatInr(max!)} depending on the product and size, with free delivery across India and a free name base. Across India, other studios that design from your photo charge about ₹3,200–₹4,500 for one figure at their smallest size (public prices checked 2 December 2026); marketplace listings on Amazon.in cost about ₹700–₹3,000 but are mostly small, about 13 cm (5 in).`
        : "Prices depend on the product and size and are shown on each product page.",
    },
    {
      question: "What is included in the price?",
      answer: "The design work from your photo, a free AI design preview with changes until you approve, the 3D print in coloured filament, a free black name base with your text, photos of the finished piece before shipping, and free delivery anywhere in India. There are no hidden charges.",
    },
    {
      question: "Why do couple miniatures cost more than a single figure?",
      answer: "Two faces, two outfits and two poses mean roughly double the design and printing work, and the piece is wider, so it uses more material and print time.",
    },
    {
      question: "Is there a cheaper option?",
      answer: `The Small size is the lowest price for each product. Marketplace listings can be cheaper, but check whether the listing is designed from your photo with a preview you approve, or a ready-made model. ${settings.brandName} prints every piece to order from your photo.`,
    },
    {
      question: "Do I pay before or after seeing the design?",
      answer: "You see the free design preview first. Payment comes when you order; printing starts only after payment and after you approve the final design.",
    },
    {
      question: "Is delivery really free everywhere in India?",
      answer: window
        ? `Yes. Delivery is free to any address in India. Ordered today, a piece typically arrives in ${window.minDays}–${window.maxDays} days.`
        : "Yes. Delivery is free to any address in India.",
    },
    {
      // Owner, 2 Dec 2026: sizes up to 15 inches on request, priced per design.
      question: "Do you make bigger sizes?",
      answer: "Yes. Pieces bigger than our XL (20 cm), up to 15 inches (about 38 cm), are made on request. Ask in the design chat or on WhatsApp and we'll tell you the price for your design.",
    },
  ];

  const ld = [
    breadcrumbLd([
      { name: "Home", path: "/" },
      { name: "3D miniature price in India", path: "/3d-miniature-price-in-india" },
    ]),
    faqLd(faqs),
    guidePageLd({
      name: "3D miniature price in India: every size, nothing hidden",
      description: range ? priceGuideDescription(range) : fitDescription(YOURS_META.description!),
      path: "/3d-miniature-price-in-india",
      products,
      dateModified: updated,
    }),
  ];

  const factors = [
    { title: "Size", text: "Small, Standard, Large and XL figures differ in height; a taller figure has more detail and uses more print time." },
    {
      title: "People on the base",
      // From the owner's price list (Admin → Products → Price list), the same numbers the studio quotes.
      text: `A single figure is the base price; a couple piece is priced separately. A family of three starts at ${formatInr(pl.familyBase3)}, plus ${formatInr(pl.familyExtraPerson)} for each extra person. One person with a pet starts at ${formatInr(pl.personPlusBase)}, plus ${formatInr(pl.extraPet)} for each extra pet. The design studio shows the exact price for your group before you order.`,
    },
    { title: "Custom models", text: "Mascots, trophies, props and anything from a sketch or a 3D file are quoted individually, because size and complexity vary a lot." },
    { title: "What does not change the price", text: "Outfit colours, pose changes during the preview, the name base, photos before shipping and delivery anywhere in India are all included." },
  ];

  return (
    <article className="pb-24 sm:pb-16">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <header className="relative overflow-hidden bg-primary text-primary-foreground">
        <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(ellipse_at_80%_20%,rgb(201_169_110/0.25),transparent_60%)]" />
        <div className="relative mx-auto max-w-4xl px-4 py-12 sm:px-6 md:py-16">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-xs text-primary-foreground/70">
            <Link href="/" className="hover:text-gold-light">Home</Link>
            <ChevronRight className="size-3" />
            <span className="text-gold-light">3D miniature price in India</span>
          </nav>
          <h1 className="mt-4 text-3xl leading-tight font-semibold text-balance sm:text-5xl">3D miniature price in India: every size, nothing hidden</h1>
          <p className="mt-5 max-w-2xl text-lg text-pretty text-primary-foreground/80" data-testid="price-summary">
            {min
              ? `A custom 3D miniature statue from your photo costs ${formatInr(min)} to ${formatInr(max!)} at ${settings.brandName}, made in ${city}. Delivery across India is free, the design preview is free, and the name base is included.`
              : `Prices depend on the product and size. The design preview is free and delivery across India is free.`}
            {window ? ` Ordered today, it arrives in ${window.minDays}–${window.maxDays} days.` : ""}
          </p>
          {updated && (
            <p className="mt-3 text-sm text-primary-foreground/60" data-testid="price-updated">
              Prices from our live catalog · Updated <time dateTime={isoUpdated(updated)}>{formatUpdated(updated)}</time>
            </p>
          )}
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Link href="/studio" className={cn(buttonClass("primary", "lg"), "bg-gold text-primary hover:bg-gold-light")}>
              <Sparkles /> Get a free preview <ArrowRight />
            </Link>
            <Link href="/products" className={cn(buttonClass("outline", "lg"), "border-white/20 bg-white/5 text-primary-foreground hover:bg-white/10")}>
              Shop the catalog
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-12 px-4 pt-12 sm:px-6">
        <ShortAnswer answer={priceAnswer({ brand: settings.brandName, city, products, window })} />
        <div id="size-and-price" className="scroll-mt-24">
          <MiniaturePricePicker options={pickerOptions} />
        </div>
        <p className="text-sm text-muted-foreground" data-testid="calculator-link">
          Family of 3–12, a pet, a person with their bike or car, or a date to meet?{" "}
          <Link href="/3d-miniature-price-calculator" className="font-semibold text-accent underline underline-offset-4">Use the price and delivery calculator</Link>.
        </p>
        <PanIndiaDeliveryStrip items={gallery} />
        {rows.length > 0 && (
          <section>
            <h2 className="text-2xl font-semibold">{settings.brandName} prices (live)</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              These are the current catalog prices; the product page shows the same numbers. Heights are for the figure, and every figurine stands on a free 3–4 cm black base with your text (keychains and name piggy banks don&apos;t use a display base).
            </p>
            <div className="mt-4 overflow-x-auto rounded-2xl border border-border">
              <table className="w-full min-w-[420px] text-left text-sm" data-testid="price-table">
                <thead className="bg-muted text-xs tracking-wide text-muted-foreground uppercase">
                  <tr>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Size</th>
                    <th className="px-4 py-3 text-right">Price (incl. delivery)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-surface">
                  {rows.map((r) => (
                    <tr key={`${r.id}-${r.size}`}>
                      <td className="px-4 py-3 font-semibold">
                        <Link href={`/products/${r.id}`} className="hover:underline">{r.product}</Link>
                      </td>
                      <td className="px-4 py-3">{r.size}</td>
                      <td className="px-4 py-3 text-right font-semibold">{formatInr(r.price)}</td>
                    </tr>
                  ))}
                  {quoted.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 font-semibold">
                        <Link href={`/products/${p.id}`} className="hover:underline">{p.name}</Link>
                      </td>
                      <td className="px-4 py-3">Any</td>
                      <td className="px-4 py-3 text-right font-semibold">Quoted on WhatsApp</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Real prints (18 Dec 2026): what each price buys, one solo, one couple and one family piece. */}
        <Showcase
          sets={[...showcaseFor("solo-figurine"), ...showcaseFor("couple-figurine").slice(0, 1), ...showcaseFor("family-figurine")]}
          heading="What you get for the price: real prints from our studio"
        />

        <section>
          <h2 className="text-2xl font-semibold">What changes the price</h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {factors.map((f) => (
              <div key={f.title} className="rounded-3xl border border-border bg-surface p-5 shadow-[var(--shadow-soft)]">
                <h3 className="font-bold">{f.title}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{f.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-2xl font-semibold">How it compares across India</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Public prices on sellers&apos; own sites, IndiaMART and Amazon.in, checked on 2 December 2026 (smallest listed size unless noted; 2D gifts last checked October 2026). Prices change, so treat these as ranges, not quotes, and always check what is included.
          </p>
          <div className="mt-4 overflow-x-auto rounded-2xl border border-border">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="bg-muted text-xs tracking-wide text-muted-foreground uppercase">
                <tr>
                  <th className="px-4 py-3">Option</th>
                  <th className="px-4 py-3">Typical price</th>
                  <th className="px-4 py-3">What to check</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-surface">
                <tr>
                  <td className="px-4 py-3 font-semibold">{settings.brandName}</td>
                  <td className="px-4 py-3">{min ? `from ${formatInr(min)}` : "see above"}, delivery included</td>
                  <td className="px-4 py-3">Designed from your photo, free preview you approve, colours printed in (no paint), photos before shipping.</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-semibold">Other Indian studios (photo to miniature)</td>
                  <td className="px-4 py-3">one figure ₹3,200–₹4,500 (smallest size, often 13–20 cm / 5–8 in); couple ₹5,800–₹10,000; family of three ₹8,500–₹15,000; pet ₹4,300–₹5,000</td>
                  <td className="px-4 py-3">Whether delivery is extra, whether you see the design before or after paying (most show it after), and the lead time (we saw 9 days to 4 weeks).</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-semibold">Marketplace listings (Amazon.in)</td>
                  <td className="px-4 py-3">about ₹700–₹3,000, mostly about 13 cm (5 in)</td>
                  <td className="px-4 py-3">Whether you approve a design before it&apos;s made, the exact size, and reviews with real customer photos.</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-semibold">Fully hand-sculpted figurines</td>
                  <td className="px-4 py-3">from about ₹8,500 for one figure (about 18 cm / 7 in); couples from about ₹16,500</td>
                  <td className="px-4 py-3">3–6 weeks. The paint sits on the surface; printed-in colour is in the filament itself.</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-semibold">2D caricatures and photo gifts</td>
                  <td className="px-4 py-3">roughly ₹300–₹1,000</td>
                  <td className="px-4 py-3">A flat print or a frame with no 3D figure, so it&apos;s a different gift altogether.</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-sm">
            Want the detail?{" "}
            <Link href="/3d-miniature-comparison" className="font-semibold text-accent underline">Printed vs hand-painted vs marketplace, compared</Link>
          </p>
        </section>

        <section className="rounded-3xl border border-border bg-surface p-6">
          <h2 className="text-xl font-semibold">What you get for the price</h2>
          <ul className="mt-3 space-y-2">
            {[
              "Design from your photo, with a free AI preview and changes until you say yes",
              "Multi-colour 3D print in coloured filament: the colour is in the material, not painted on",
              "Free 3–4 cm black base with your name or message",
              "Photos of the finished piece on WhatsApp before it ships",
              "Free delivery to any address in India, no hidden charges",
            ].map((t) => (
              <li key={t} className="flex items-start gap-2.5 text-[15px]">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-mint" /> {t}
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="text-2xl font-semibold">Questions about price</h2>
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
            <li><Link href="/3d-miniature-from-photo" className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">How a 3D miniature is made</Link></li>
            <li><Link href="/gifts" className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">Gift ideas by occasion</Link></li>
            {localPagePath(settings.city) && <li><Link href={localPagePath(settings.city)!} className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">In {localCity(settings.city).name}?</Link></li>}
          </ul>
        </section>
      </div>
      <LandingStickyBar
        previewHref="/studio"
        whatsapp={settings.whatsapp}
        waText="Hi! I checked the prices and would like a custom 3D miniature from my photo."
      />
    </article>
  );
}
