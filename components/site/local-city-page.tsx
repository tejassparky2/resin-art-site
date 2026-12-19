import type { Metadata } from "next";
import { pageUpdatedAt } from "@/lib/page-dates";
import { ShortAnswer } from "@/components/site/short-answer";
import { LandingStickyBar } from "@/components/site/landing-sticky-bar";
import { UploadToStudio } from "@/components/site/upload-to-studio";
import { localAnswer } from "@/lib/answer-blocks";
import { pageShareMeta } from "@/lib/seo";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CheckCircle2, ChevronRight, MapPin, MessageCircle, Sparkles } from "lucide-react";
import { ProductCard } from "@/components/site/product-card";
import { buttonClass } from "@/components/ui/button";
import { ratingsByProduct } from "@/lib/data/reviews";
import { getSettings, listProducts } from "@/lib/data/site";
import { arrivalWindow, formatDay } from "@/lib/delivery";
import { breadcrumbLd, faqLd, guidePageLd, jsonLd } from "@/lib/structured-data";
import { entryPrices, figurineFrom, lowestFigurinePrice, startingPrice } from "@/lib/site-types";
import { cn, formatInr, waLink } from "@/lib/utils";
import { localCity } from "@/lib/city";
import { corporatePrice } from "@/lib/bulk-pages";
import { isSparky } from "@/lib/theme";
import { SparkyLocal, sparkyLocalFaqs } from "@/components/site/sparky-pages";

/**
 * The shop's one local page: /3d-miniature-bangalore for Yours3D (Bengaluru),
 * /3d-miniature-delhi-ncr for Sparky3D Craft Co (Delhi NCR). Each shop only
 * serves the page for the city it really works in (settings.city); the other
 * one is a 404. One real page about our own city, not a template per city,
 * which Google's spam policy treats as doorway pages.
 */
export async function localCityMetadata(slug: string): Promise<Metadata> {
  const settings = await getSettings();
  const c = localCity(settings.city);
  if (c.slug !== slug) return {};
  if (isSparky())
    return {
      title: `3D Figure from Your Photo in ${c.name} — ${settings.brandName}, Made Locally`,
      description: `${settings.brandName} 3D prints personalised figures from your photo in ${c.name}: free design preview, approval before printing, free delivery to ${c.areas.filter((t) => t !== "New Delhi").slice(0, 4).join(", ")} and all of India.`,
      alternates: { canonical: `/3d-miniature-${slug}` },
    };
  // Price and the free preview in the title, so a searcher sees a reason to click
  // (Search Console, 27 Nov 2026: page 1, 399 impressions, 8.8% clicked). "From" is the lowest
  // figurine price in the catalog, pets included (a pet piece starts below the Solo figurine).
  const from = lowestFigurinePrice(await listProducts());
  const window = arrivalWindow(settings);
  const title = `3D Miniature in ${c.search}${from ? ` from ${formatInr(from)}` : ""} — Free Preview, Made in ${c.name}`;
  const description = localDescription(c, from, window);
  return {
    title,
    description,
    alternates: { canonical: `/3d-miniature-${slug}` },
    // Its own share card, so a shared link doesn't show the home page's title (GEO audit, 2 Dec 2026).
    ...pageShareMeta({ title, description, url: `/3d-miniature-${slug}`, siteName: settings.brandName }),
  };
}

/** The local page's description (meta tag and WebPage markup); its title test runs until about 25 Dec, so the words stay as they are. */
function localDescription(c: { name: string; search: string }, from: number | null, window: { minDays: number; maxDays: number } | null): string {
  return `Custom 3D miniature from your photo, made in ${c.name}${from ? `: from ${formatInr(from)}` : ""}. See a free design preview before you pay${window ? `, delivered in ${window.minDays}–${window.maxDays} days` : ""}, free delivery in ${c.search} and across India.`;
}

export async function LocalCityPage({ slug }: { slug: string }) {
  const [products, settings, ratings] = await Promise.all([listProducts(), getSettings(), ratingsByProduct()]);
  const c = localCity(settings.city);
  if (c.slug !== slug) notFound();
  const window = arrivalWindow(settings);
  const from = figurineFrom(products);
  // People start at the Solo price; a pet-only piece can start lower, and then both are named.
  const entry = entryPrices(products);
  const featured = products.filter((p) => p.active && startingPrice(p)).slice(0, 2);
  const brand = settings.brandName;
  // The city, not the full street address: the address read badly inside a sentence (GEO audit, 2 Dec 2026).
  const where = c.name || settings.city;
  if (isSparky()) {
    const arrivesBy = window ? formatDay(window.to) : null;
    const ld = [
      breadcrumbLd([
        { name: "Home", path: "/" },
        { name: c.name, path: `/3d-miniature-${slug}` },
      ]),
      faqLd(sparkyLocalFaqs(settings, from, arrivesBy)),
    ];
    return <SparkyLocal settings={settings} featured={featured} ratings={ratings} from={from} arrivesBy={arrivesBy} faqLdJson={jsonLd(ld)} />;
  }

  const faqs = [
    {
      question: `Do you make 3D miniatures in ${c.search}?`,
      answer: `Yes. ${brand} designs and 3D prints every piece in ${where}. Orders are placed on this website or on WhatsApp, you approve a free design preview, and we deliver to your door anywhere in ${c.name}, and across India.`,
    },
    {
      question: `How fast is delivery within ${c.name}?`,
      answer: settings.shippingInfo
        ? settings.shippingInfo
        : window
          ? `Ordered today, a piece arrives by ${formatDay(window.to)} at the latest; within ${c.name} it's usually at the early end of that window.`
          : `Within ${c.name} delivery is usually at the early end of our India-wide window; the product page shows the current estimate.`,
    },
    {
      question: "Can I visit the studio or collect my miniature?",
      answer: "We're a small studio, not a walk-in shop, so everything from the photo to the preview happens online or on WhatsApp and the finished piece is delivered to you. If you'd prefer to collect it, ask on WhatsApp and we'll tell you what's possible.",
    },
    {
      question: `Do you do corporate or bulk gifts for ${c.name} companies?`,
      answer: `Yes. Team mini-me figurines are ${corporatePrice(settings.priceList)} (with normal catalog prices below ${settings.priceList.corporateMinQty} pieces), and we also make farewell pieces, employee award mementos and custom trophies. See our corporate gifts page or message us on WhatsApp with the quantity and date.`,
    },
    {
      question: "What does it cost?",
      answer: entry.person && entry.pet
        ? `Figures of people start at ${formatInr(entry.person)} and pets at ${formatInr(entry.pet)}, with free delivery and a free name base. Every size and price is on the price page.`
        : from
        ? `A single figure starts at ${formatInr(from)} with free delivery and a free name base. Every size and price is on the price page.`
        : "Prices are on each product page; the design preview is free.",
    },
  ];

  // Delhi NCR is a region: answer the town-by-town questions people actually search ("… near me" in Gurugram, Noida).
  if (c.areas.length) {
    faqs.splice(
      2,
      0,
      {
        question: `Do you deliver to ${c.areas.filter((t) => t !== "Delhi" && t !== "New Delhi").join(", ")}?`,
        answer: `Yes. We deliver free to every address in ${c.areas.join(", ")} and the rest of ${c.name}, and across India. ${c.name} addresses are usually at the early end of the delivery window shown on each product page.`,
      },
      {
        question: `Is there a 3D miniature maker near me in ${c.name}?`,
        answer: `${brand} designs and 3D prints every piece in ${c.name}. You don't need to visit: send a photo in the design studio or on WhatsApp, approve the free preview, and the finished miniature comes to your door anywhere in ${c.name}.`,
      },
    );
  }

  const ld = [
    breadcrumbLd([
      { name: "Home", path: "/" },
      { name: `3D miniature in ${c.name}`, path: `/3d-miniature-${slug}` },
    ]),
    faqLd(faqs),
    guidePageLd({ name: `3D miniature statues in ${c.search}, made from your photo`, description: localDescription(c, lowestFigurinePrice(products), window), path: `/3d-miniature-${slug}`, products, dateModified: pageUpdatedAt(`/3d-miniature-${slug}`) }),
  ];

  const reasons = [
    `Designed and printed in ${c.name}: no middleman, no import wait.`,
    "Free AI design preview; you approve the likeness before we print.",
    "Multi-colour 3D print in PLA+ filament (no paint, no resin), so it's washable and the colours won't peel.",
    "Photos of the finished piece on WhatsApp before it leaves the studio.",
    `Free delivery to any address in ${c.name} or anywhere in India.`,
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
            <span className="text-gold-light">3D miniature in {c.name}</span>
          </nav>
          <h1 className="mt-4 text-3xl leading-tight font-semibold text-balance sm:text-5xl">3D miniature statues in {c.search}, made from your photo</h1>
          <p className="mt-5 max-w-2xl text-lg text-pretty text-primary-foreground/80" data-testid="local-summary">
            {brand} is a 3D printing studio in {where}. We turn your photo into a multi-colour 3D printed miniature of a person, couple or pet
            {entry.person && entry.pet
              ? `: people from ${formatInr(entry.person)}, pets from ${formatInr(entry.pet)}, with free delivery and a free name base`
              : from
                ? `, from ${formatInr(from)} with free delivery and a free name base`
                : ""}
            . You see a free design preview first and approve it before we print.
            {window ? ` Order today and it arrives by ${formatDay(window.to)} at the latest; ${c.name} addresses are usually sooner.` : ""}
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Link href="/studio" className={cn(buttonClass("primary", "lg"), "bg-gold text-primary hover:bg-gold-light")}>
              <Sparkles /> Start my free design preview <ArrowRight />
            </Link>
            {settings.whatsapp && (
              <a href={waLink(settings.whatsapp, `Hi! I'm in ${c.name} and I'd like a 3D miniature from a photo.`)} target="_blank" rel="noopener noreferrer" className={cn(buttonClass("outline", "lg"), "border-white/20 bg-white/5 text-primary-foreground hover:bg-white/10")}>
                <MessageCircle /> Ask on WhatsApp
              </a>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-12 px-4 pt-12 sm:px-6">
        <UploadToStudio productId="solo-figurine" />
        <ShortAnswer answer={localAnswer({ brand, city: where, cityName: c.search, products, window })} />
        <section>
          <h2 className="text-2xl font-semibold">Why order from a {c.name} studio</h2>
          <ul className="mt-4 space-y-2.5">
            {reasons.map((r) => (
              <li key={r} className="flex items-start gap-2.5 text-[15px]">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-mint" /> {r}
              </li>
            ))}
          </ul>
        </section>

        {featured.length > 0 && (
          <section>
            <h2 className="text-2xl font-semibold">Most ordered</h2>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              {featured.map((p, i) => (
                <ProductCard key={p.id} product={p} index={i} rating={ratings.get(p.id)} />
              ))}
            </div>
          </section>
        )}

        {c.areas.length > 0 && (
          <section data-testid="local-areas">
            <h2 className="text-2xl font-semibold">Delivering across {c.name}</h2>
            <p className="mt-2 text-[15px] text-muted-foreground">
              Free delivery to homes and offices in every part of {c.name}. Order a miniature for a birthday in {c.areas[2] ?? c.name}, an anniversary in {c.areas[0]} or a farewell at an office in {c.areas[3] ?? c.name}; it reaches you without a shop visit.
            </p>
            <ul className="mt-4 flex flex-wrap gap-2">
              {c.areas.map((t) => (
                <li key={t} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 py-1.5 text-sm font-semibold">
                  <MapPin className="size-3.5 text-accent" /> {t}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="rounded-3xl border border-border bg-surface p-6">
          <h2 className="flex items-center gap-2 text-xl font-semibold"><MapPin className="size-5 text-accent" /> Where we are</h2>
          <p className="mt-2 text-[15px] text-muted-foreground">
            {brand} works from {settings.address || where}{settings.founderName ? `, run by ${settings.founderName}` : ""}. Orders come in through this website and WhatsApp
            {settings.whatsapp ? ` (${settings.whatsapp.replace(/^91/, "+91 ")})` : ""}, and every piece is delivered to your door.
            They suit anniversaries, weddings, farewells at work and gifts for parents.
          </p>
        </section>

        <section>
          <h2 className="text-2xl font-semibold">Questions from {c.name} customers</h2>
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
            {(isSparky()
              ? [
                  { href: "/products", label: "See the catalog" },
                  { href: "/3d-printing-service", label: "Custom 3D printing" },
                  { href: "/corporate-gifts", label: "Corporate orders" },
                ]
              : [
                  { href: "/products/couple-figurine", label: "Couple 3D miniature" },
                  { href: "/products/solo-figurine", label: "Solo 3D miniature" },
                  { href: "/custom-bobblehead", label: "Custom bobblehead" },
                  { href: "/cake-topper", label: "Wedding & engagement cake topper" },
                  { href: "/3d-miniature-price-in-india", label: "Prices in India" },
                  { href: "/3d-miniature-from-photo", label: "How a 3D miniature is made" },
                  { href: "/gifts", label: "3D miniature gifts" },
                  // The Bengaluru page ranked for all-India searches in place of the home page (Search Console, 7 Dec 2026).
                  { href: "/", label: "3D miniatures delivered across India" },
                  ...(products.some((p) => p.id === "religious-models") ? [{ href: "/products/religious-models", label: "3D idol and murti making" }] : []),
                  { href: "/corporate-gifts", label: "Corporate & bulk gifts" },
                  // All-India lift (14 Dec 2026): building models and the customer-question guides.
                  ...(products.some((p) => p.id === "custom-model") ? [{ href: "/products/custom-model", label: "3D models of buildings & custom pieces" }] : []),
                  { href: "/guides", label: "3D miniature guides: sizes, styles, ordering" },
                  { href: "/recent-orders", label: "Recent finished orders" },
                  { href: "/reviews", label: "Customer reviews" },
                ]
            ).map((l) => (
              <li key={l.href}><Link href={l.href} className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">{l.label}</Link></li>
            ))}
          </ul>
        </section>
      </div>
      <LandingStickyBar
        previewHref="/studio"
        whatsapp={settings.whatsapp}
        waText={`Hi! I'm in ${c.name} and I'd like a 3D miniature from a photo.`}
      />
    </article>
  );
}
