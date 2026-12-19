import type { Metadata } from "next";
import { PageVideos } from "@/components/site/site-video";
import { pageUpdatedAt } from "@/lib/page-dates";
import { fitDescription, pageShareMeta } from "@/lib/seo";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CalendarHeart, Camera, CheckCircle2, ChevronRight, Lightbulb, PawPrint, Sparkles } from "lucide-react";
import { ProductCard } from "@/components/site/product-card";
import { LandingStickyBar } from "@/components/site/landing-sticky-bar";
import { UploadToStudio } from "@/components/site/upload-to-studio";
import { buttonClass } from "@/components/ui/button";
import { ratingsByProduct } from "@/lib/data/reviews";
import { getSettings, listProducts } from "@/lib/data/site";
import { arrivalWindow } from "@/lib/delivery";
import { fillCatalogPrices, fillGuidePrices, GIFT_GUIDES, giftGuide, guideIntro, guideMetaDescription, type GuideCallout } from "@/lib/gifts";
import { Showcase } from "@/components/site/showcase";
import { showcaseFor } from "@/lib/showcase";
import { SPARKY_GIFT_GUIDES, sparkyGiftGuide } from "@/lib/sparky-gifts";
import { SparkyArticle, type SparkyBlock } from "@/components/site/sparky-articles";
import { localCity } from "@/lib/city";
import { isSparky } from "@/lib/theme";
import { personPetFacts } from "@/lib/landing-meta";
import { formatDay, liveOrderBy, occasionBySlug, occasionPlan, orderByLine } from "@/lib/occasions";
import { startingPrice } from "@/lib/site-types";
import { breadcrumbLd, faqLd, guidePageLd, jsonLd } from "@/lib/structured-data";
import { cn, formatInr, withInches } from "@/lib/utils";
import { guideProductLinks } from "@/lib/search-links";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/gifts/[slug]">): Promise<Metadata> {
  const slug = (await params).slug;
  const guide = isSparky() ? sparkyGiftGuide(slug) : giftGuide(slug);
  if (!guide) return { title: "Gift guide not found" };
  // Yours3D: Christmas and New Year carry the computed order-by date until the cut-off passes.
  // Yours3D: whole sentences, 155 characters at most (audit, 2 Dec 2026); Sparky3D Craft Co unchanged.
  let description = isSparky() ? guide.metaDescription : fitDescription(guide.metaDescription);
  const yours = giftGuide(slug);
  const settings = isSparky() ? null : await getSettings().catch(() => null);
  if (!isSparky() && yours?.occasion) {
    const live = settings ? liveOrderBy(yours.occasion, arrivalWindow(settings)) : null;
    description = fitDescription(guideMetaDescription(yours, live ? orderByLine(live) : null));
  }
  return {
    title: guide.metaTitle,
    description,
    alternates: { canonical: `/gifts/${guide.slug}` },
    // Yours3D: full share card with the picture (GEO audit, 2 Dec 2026); Sparky3D Craft Co unchanged.
    ...(isSparky()
      ? { openGraph: { title: guide.metaTitle, description, url: `/gifts/${guide.slug}`, type: "article" as const } }
      : pageShareMeta({ title: guide.metaTitle, description, url: `/gifts/${guide.slug}`, siteName: settings?.brandName, type: "article" })),
  };
}

const byIdHas = (products: { id: string }[], id: string) => products.some((p) => p.id === id);

/** The real-prints heading for each kind of piece a guide shows (lib/showcase.ts). */
const SHOWCASE_HEADINGS: Record<string, string> = {
  "couple-figurine": "Real couple miniatures: the photo, the design, the finished print",
  "family-figurine": "A real family miniature from our studio",
  "solo-figurine": "A real solo mini-me: the photo, the design, the finished print",
};

/** One occasion's gift guide — see lib/gifts.ts for the content. */
export default async function GiftGuidePage({ params }: PageProps<"/gifts/[slug]">) {
  if (isSparky()) return <SparkyGiftGuide slug={(await params).slug} />;
  const found = giftGuide((await params).slug);
  if (!found) notFound();
  const [products, settings, ratings] = await Promise.all([listProducts(), getSettings(), ratingsByProduct()]);
  // Live prices in the guide's words (New Year "For the team": the corporate price list).
  // "{from:couple-figurine}" in an answer becomes that product's live starting price (round 2, 7 Dec 2026).
  const guide = fillCatalogPrices(fillGuidePrices(found, settings.priceList), products);
  // Real photo, design and finished-print sets for the guide's piece (only real prints, see lib/showcase.ts).
  const showcase = guide.showcase && byIdHas(products, guide.showcase) ? showcaseFor(guide.showcase) : [];
  const byId = new Map(products.map((p) => [p.id, p]));
  const featured = guide.products.map((id) => byId.get(id)).filter((p): p is NonNullable<typeof p> => Boolean(p));
  // The button names one product, so it shows that product's own starting price (not the cheapest of all featured ones).
  const from = featured[0] ? startingPrice(featured[0]) : null;
  const familyFrom = guide.studioPrice === "family" ? (settings.priceList?.familyBase3 ?? null) : null;
  const window = arrivalWindow(settings);
  const occasion = guide.occasion ? occasionBySlug(guide.occasion) : undefined;
  const plan = occasion && window ? occasionPlan(occasion, window) : null;
  // In the first paragraph while the date can still be met; it drops out by itself after the cut-off.
  const live = liveOrderBy(guide.occasion, window);
  const others = GIFT_GUIDES.filter((g) => g.slug !== guide.slug);
  // Pet guide: person + pet prices from the owner's price list (the same figures the studio's order card charges).
  const personPet = guide.extras === "pet" ? personPetFacts(settings.priceList) : null;
  const ld = [
    breadcrumbLd([
      { name: "Home", path: "/" },
      { name: "Gift ideas", path: "/gifts" },
      { name: guide.name, path: `/gifts/${guide.slug}` },
    ]),
    faqLd(guide.faqs),
    guidePageLd({ name: guide.h1, description: fitDescription(guide.metaDescription), path: `/gifts/${guide.slug}`, products, about: guide.products, dateModified: pageUpdatedAt(`/gifts/${guide.slug}`) }),
  ];

  return (
    <article className="pb-24 sm:pb-16">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <header className="relative overflow-hidden bg-primary text-primary-foreground">
        <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(ellipse_at_80%_20%,rgb(201_169_110/0.25),transparent_60%)]" />
        <div className="relative mx-auto max-w-4xl px-4 py-12 sm:px-6 md:py-16">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-xs text-primary-foreground/70">
            <Link href="/" className="hover:text-gold-light">Home</Link>
            <ChevronRight className="size-3" />
            <Link href="/gifts" className="hover:text-gold-light">Gift ideas</Link>
            <ChevronRight className="size-3" />
            <span className="text-gold-light">{guide.name}</span>
          </nav>
          <h1 className="mt-4 text-3xl leading-tight font-semibold text-balance sm:text-5xl">{guide.h1}</h1>
          <p className="mt-5 max-w-2xl text-lg text-pretty text-primary-foreground/80" data-testid="guide-intro">{guideIntro(guide, live ? orderByLine(live) : null)}</p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            {familyFrom ? (
              // Families are made in the studio and priced from the owner's price list (no catalog product).
              <Link href="/studio" className={cn(buttonClass("primary", "lg"), "bg-gold text-primary hover:bg-gold-light")} data-testid="family-price">
                <Sparkles /> Design your family · 3 people from {formatInr(familyFrom)} <ArrowRight />
              </Link>
            ) : featured[0] && (
              <Link href={`/products/${featured[0].id}`} className={cn(buttonClass("primary", "lg"), "bg-gold text-primary hover:bg-gold-light")}>
                Shop {featured[0].name}
                {from ? ` · from ${formatInr(from)}` : ""} <ArrowRight />
              </Link>
            )}
            <Link href="/studio" className={cn(buttonClass("outline", "lg"), "border-white/20 bg-white/5 text-primary-foreground hover:bg-white/10")}>
              <Sparkles /> Free design preview
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-12 px-4 pt-12 sm:px-6">
        {guide.slug === "anniversary" && <UploadToStudio productId="couple-figurine" />}
        <section>
          <h2 className="text-2xl font-semibold">Why it works as a gift</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {guide.why.map((w) => (
              <li key={w} className="flex items-start gap-2.5 rounded-2xl border border-border bg-surface p-4 text-[15px]">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-mint" /> {w}
              </li>
            ))}
          </ul>
          {guide.fact && (
            <p className="mt-4 rounded-2xl bg-accent-soft p-4 text-sm">
              {guide.fact.text}{" "}
              <a href={guide.fact.href} target="_blank" rel="noopener noreferrer" className="font-semibold underline">
                ({guide.fact.source})
              </a>
            </p>
          )}
        </section>

        {featured.length > 0 && (
          <section>
            <h2 className="text-2xl font-semibold">Pick your piece</h2>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              {featured.map((p, i) => (
                <ProductCard key={p.id} product={p} index={i} rating={ratings.get(p.id)} />
              ))}
            </div>
            {/* Text links in search words, so the product page (not this guide) owns the product search (7 Dec 2026). */}
            <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm" data-testid="guide-product-links">
              {guideProductLinks(guide.products, products.map((p) => p.id)).map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="font-semibold text-accent underline underline-offset-4">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {showcase.length > 0 && (
          <div data-testid="guide-showcase">
            <Showcase sets={showcase} heading={SHOWCASE_HEADINGS[guide.showcase ?? ""] ?? "Real prints from our studio"} />
          </div>
        )}

        <PageVideos path={`/gifts/${guide.slug}`} />

        <section>
          <h2 className="flex items-center gap-2 text-2xl font-semibold">
            <Lightbulb className="size-6 text-accent" /> Ideas for your design
          </h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {guide.ideas.map((idea) => (
              <div key={idea.title} className="rounded-3xl border border-border bg-surface p-5 shadow-[var(--shadow-soft)]">
                <h3 className="font-bold">{idea.title}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{withInches(idea.text)}</p>
              </div>
            ))}
          </div>
          <div className="mt-6">
            <p className="text-sm font-semibold">Text ideas for the free name base</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {guide.baseText.map((t) => (
                <li key={t} className="rounded-xl bg-[#111214] px-3 py-1.5 text-sm font-semibold text-white">{t}</li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted-foreground">The black base with white lettering and emoji in colour comes free with every figurine.</p>
          </div>
        </section>

        {personPet && (
          <section className="rounded-3xl border border-border bg-surface p-6" data-testid="person-pet">
            <h2 className="flex items-center gap-2 text-2xl font-semibold">
              <PawPrint className="size-6 text-accent" /> You and your pet on one base
            </h2>
            <p className="mt-3 text-[15px]">
              One person with their pet on the same base starts at <span className="font-semibold">{formatInr(personPet.sizes[0].priceInr)}</span> ({personPet.sizes[0].label}).
              {personPet.extraPet > 0 && (
                <>
                  {" "}Each extra pet adds <span className="font-semibold">{formatInr(personPet.extraPet)}</span>, up to {personPet.maxPets} pets with one person
                  {personPet.twoPetsFrom ? `, so you with two pets starts at ${formatInr(personPet.twoPetsFrom)}` : ""}.
                </>
              )}{" "}
              The name base and delivery across India are free.
            </p>
            <ul className="mt-3 flex flex-wrap gap-2 text-sm">
              {personPet.sizes.map((z) => (
                <li key={z.label} className="rounded-xl border border-border bg-background px-3 py-1.5">
                  {withInches(z.label)}: <span className="font-semibold">{formatInr(z.priceInr)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[15px] text-muted-foreground">
              Upload a photo of you together, or one of each, and say “me and my pet on one base” in the design chat. You see a free preview and approve it before we print.
            </p>
            <Link href="/studio" className={cn(buttonClass("primary", "lg"), "mt-4 h-auto min-h-13 w-full px-4 py-2.5 text-center leading-snug whitespace-normal sm:w-auto")} data-testid="person-pet-studio">
              {/* May wrap: on one line it pushed the page wider than a 375 px phone. */}
              <Sparkles /> Design me and my pet · from {formatInr(personPet.sizes[0].priceInr)}
            </Link>
          </section>
        )}

        {guide.extras === "pet" && (
          <section data-testid="pet-photo-tips">
            <h2 className="flex items-center gap-2 text-2xl font-semibold">
              <Camera className="size-6 text-accent" /> Photo tips for pets
            </h2>
            <ul className="mt-4 grid gap-3 sm:grid-cols-3">
              {[
                { title: "Two or three angles", text: "Send the front, one side and one photo of the whole body. Clear, well-lit photos work best." },
                { title: "Show the markings", text: "Patches, spots and the colour of the ears, paws and tail. We keep them as solid colour areas." },
                { title: "Collar or bandana", text: "If they wear one and you want it on the figure, send a photo that shows it and tell us in the chat." },
              ].map((t) => (
                <li key={t.title} className="rounded-2xl border border-border bg-surface p-4">
                  <h3 className="font-bold">{t.title}</h3>
                  <p className="mt-1.5 text-sm text-muted-foreground">{withInches(t.text)}</p>
                </li>
              ))}
            </ul>
          </section>
        )}

        {guide.callouts && guide.callouts.length > 0 && <CalloutSection testId="guide-callouts" title={guide.calloutsTitle ?? "Also worth a look"} callouts={guide.callouts} />}
        {guide.moreCallouts && guide.moreCallouts.length > 0 && <CalloutSection testId="guide-more-callouts" title="Also worth a look" callouts={guide.moreCallouts} />}

        <section className="rounded-3xl border border-border bg-surface p-6">
          <h2 className="flex items-center gap-2 text-xl font-semibold">
            <CalendarHeart className="size-6 text-accent" /> When to order
          </h2>
          {plan && (
            <p className="mt-2 text-[15px]" data-testid="order-by">
              <span className="font-semibold">
                {plan.name} is on {formatDay(plan.date)}. {plan.daysLeft >= 0 ? `Order by ${formatDay(plan.orderBy)}` : `The safe order-by date (${formatDay(plan.orderBy)}) has passed`}
              </span>
              {plan.daysLeft >= 0
                ? ` for delivery across India before the day (${plan.daysLeft === 0 ? "that's today" : `${plan.daysLeft} days left`}).`
                : ". We can still make it, but delivery may land after the date, so message us on WhatsApp and we'll tell you honestly."}
            </p>
          )}
          <p className="mt-2 text-[15px] text-muted-foreground">
            {window
              ? `Each piece is made to order: you approve the design, we print it, send you photos of the finished piece, then ship it free across India. Ordered today, it typically arrives in ${window.minDays}–${window.maxDays} days, so order at least ${window.maxDays + 2} days before the date.`
              : "Each piece is made to order: you approve the design, we print it, send you photos of the finished piece, then ship it across India."}{" "}
            Have a date in mind? Add it at checkout under “Need it by a date?” and we&apos;ll confirm on WhatsApp.
          </p>
        </section>

        <section>
          <h2 className="text-2xl font-semibold">Questions</h2>
          <div className="mt-4 space-y-3">
            {guide.faqs.map((f) => (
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
          <h2 className="text-lg font-semibold">More gift ideas</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {others.map((g) => (
              <li key={g.slug}>
                <Link href={`/gifts/${g.slug}`} className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">
                  {g.name}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/3d-miniature-from-photo" className="inline-flex rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold hover:border-primary">
                How a 3D miniature is made
              </Link>
            </li>
          </ul>
        </section>
      </div>
      <LandingStickyBar
        previewHref={featured[0] ? `/studio?product=${featured[0].id}` : "/studio"}
        whatsapp={settings.whatsapp}
        waText={`Hi! I'm looking at ${guide.name.toLowerCase()} and want a custom 3D miniature from a photo.`}
      />
    </article>
  );
}

/** A grid of link cards to closely related pages (cake topper, keychains, gym and travel pages…). */
function CalloutSection({ testId, title, callouts }: { testId: string; title: string; callouts: GuideCallout[] }) {
  return (
    <section data-testid={testId}>
      <h2 className="text-2xl font-semibold">{title}</h2>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {callouts.map((c) => (
          <div key={c.href} className="rounded-3xl border border-border bg-surface p-5 shadow-[var(--shadow-soft)]">
            <h3 className="font-bold">{c.title}</h3>
            <p className="mt-1.5 text-sm text-muted-foreground">{withInches(c.text)}</p>
            <Link href={c.href} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-accent underline underline-offset-4">
              {c.label} <ArrowRight className="size-4" />
            </Link>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Sparky3D Craft Co's version of an occasion guide (lib/sparky-gifts.ts), in its own words. */
async function SparkyGiftGuide({ slug }: { slug: string }) {
  const guide = sparkyGiftGuide(slug);
  if (!guide) notFound();
  const [products, settings, ratings] = await Promise.all([listProducts(), getSettings(), ratingsByProduct()]);
  const byId = new Map(products.map((p) => [p.id, p]));
  const featured = guide.products.map((id) => byId.get(id)).filter((p): p is NonNullable<typeof p> => Boolean(p));
  const from = featured[0] ? startingPrice(featured[0]) : null;
  const familyFrom = guide.studioPrice === "family" ? (settings.priceList?.familyBase3 ?? null) : null;
  const window = arrivalWindow(settings);
  const occasion = guide.occasion ? occasionBySlug(guide.occasion) : undefined;
  const plan = occasion && window ? occasionPlan(occasion, window) : null;
  const c = localCity(settings.city);
  const timing: string[] = [];
  if (plan)
    timing.push(
      plan.daysLeft >= 0
        ? `${plan.name} falls on ${formatDay(plan.date)}. Place your order by ${formatDay(plan.orderBy)} and it reaches you in time (${plan.daysLeft === 0 ? "that's today" : `${plan.daysLeft} days to go`}).`
        : `The safe order date for ${plan.name} (${formatDay(plan.orderBy)}) has gone by. Message us on WhatsApp first and we'll tell you straight whether it can still arrive before ${formatDay(plan.date)}.`,
    );
  timing.push(
    window
      ? `Nothing is pre-made: after you approve the design we print it, send you photos and ship it free. An order placed today usually lands in ${window.minDays}–${window.maxDays} days, and ${c.name} addresses are often at the quicker end. Give yourself ${window.maxDays + 2} days or more before the date.`
      : `Nothing is pre-made: after you approve the design we print it, send you photos and ship it free from ${c.name}.`,
    "Got a fixed date? Fill in “Need it by a date?” at checkout and we confirm on WhatsApp.",
  );
  const blocks: SparkyBlock[] = [
    { kind: "checks", title: "Why this one works", items: guide.why },
    { kind: "products", title: "Start with", products: featured },
    { kind: "cards", title: "Design ideas to steal", items: guide.ideas },
    { kind: "chips", title: "What to write on the base", items: guide.baseText, note: "Short lines read best. Emojis print in colour, and the base comes with every figure." },
    { kind: "text", title: plan ? `Order in time for ${plan.name}` : "How early to order", paras: timing, id: "timing" },
  ];
  return (
    <SparkyArticle
      crumbs={[
        { name: "Home", path: "/" },
        { name: "Gift ideas", path: "/gifts" },
        { name: guide.name, path: `/gifts/${guide.slug}` },
      ]}
      eyebrow={guide.name}
      h1={guide.h1}
      summary={guide.intro}
      primary={
        familyFrom
          ? { href: "/studio", label: `Design your family · 3 people from ${formatInr(familyFrom)}`, testId: "family-price" }
          : featured[0]
            ? { href: `/products/${featured[0].id}`, label: `${featured[0].name}${from ? ` · from ${formatInr(from)}` : ""}` }
            : { href: "/studio", label: "Start a free design" }
      }
      secondary={{ href: "/studio", label: "Try the free preview" }}
      blocks={blocks}
      faqs={guide.faqs}
      related={[
        ...SPARKY_GIFT_GUIDES.filter((g) => g.slug !== guide.slug).map((g) => ({ href: `/gifts/${g.slug}`, label: g.name })),
        { href: "/3d-miniature-from-photo", label: "From photo to figure" },
      ]}
      ratings={ratings}
    />
  );
}
