import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Camera,
  ChevronDown,
  Package,
  Palette,
  ShoppingBag,
  Sparkles,
  Wand2,
} from "lucide-react";
import { TiltButton } from "@/components/site/gyro";
import { OffscreenPause } from "@/components/site/offscreen-pause";
import { GiftFinder } from "@/components/site/gift-finder";
import { HeroShowcase } from "@/components/site/hero-showcase";
import { SparkyHero } from "@/components/site/sparky-hero";
import { SparkyHomeBody } from "@/components/site/sparky-pages";
import { PrintStage } from "@/components/site/print-stage";
import { WhyBento } from "@/components/site/why-bento";
import { ProductCard } from "@/components/site/product-card";
import { Showcase } from "@/components/site/showcase";
import { RatingLine, ReviewCard } from "@/components/site/reviews";
import { buttonClass } from "@/components/ui/button";
import { listApprovedReviews, ratingSummary, ratingsByProduct } from "@/lib/data/reviews";
import { getPublishedPolicies, getSettings, listFaqs, listGalleryForDisplay, listProducts } from "@/lib/data/site";
import { faqLd, jsonLd, organizationLd } from "@/lib/structured-data";
import { checkoutMode } from "@/lib/payments";
import { arrivalWindow, formatDay } from "@/lib/delivery";
import { brandMetadata } from "@/lib/seo";
import { fullShowcaseSets } from "@/lib/showcase";
import { accessoryFrom, entryPrices, figurineFrom } from "@/lib/site-types";
import { galleryAlt } from "@/lib/meta-text";
import { storedImageSizes } from "@/lib/storage";
import { cn, formatInr } from "@/lib/utils";
import { responsive } from "@/lib/img";
import { isSparky } from "@/lib/theme";
import { localCity } from "@/lib/city";
import { homeSearchLinks } from "@/lib/search-links";
import { DeliveryAcrossIndia } from "@/components/site/delivery-india";
import { deliveryIndiaFaq } from "@/lib/delivery-india";
import { SiteVideoBlock } from "@/components/site/site-video";
import { videosForPage } from "@/lib/videos";
import { LandingStickyBar } from "@/components/site/landing-sticky-bar";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { openGraph } = await brandMetadata();
  return { alternates: { canonical: "/" }, openGraph: { ...openGraph, url: "/" } };
}

const STEPS = [
  { icon: Camera, title: "Share a photo or idea", text: "A clear photo of you, your people or your pet. A design you already have works too." },
  { icon: Wand2, title: "See free AI previews", text: "Our studio sketches your figurine in two styles in about two minutes." },
  { icon: Palette, title: "Ask for changes", text: "Type what to change in the chat: outfit, colours, pose or expression." },
  { icon: Package, title: "Order & we print it", text: "Pick a size and the text for the base. We print only after you approve the design." },
];

export default async function HomePage() {
  const [settings, products, gallery, faqs, reviews, overall, ratings, policies] = await Promise.all([
    getSettings(),
    listProducts(),
    listGalleryForDisplay(),
    listFaqs(),
    listApprovedReviews({ limit: 6 }),
    ratingSummary(),
    ratingsByProduct(),
    getPublishedPolicies().catch(() => []),
  ]);
  // Yours3D (compete plan, 7 Dec 2026): the cities we deliver to, by name, as one more question after the owner's own.
  const deliveryFacts = { brand: settings.brandName, city: settings.city || "Bengaluru", window: arrivalWindow(settings) };
  const shownFaqs = isSparky() ? faqs : [...faqs, { ...deliveryIndiaFaq(deliveryFacts), id: "delivery-india", sortOrder: Number.MAX_SAFE_INTEGER }];
  const ld = [
    ...organizationLd(settings, { refundPolicyPublished: policies.some((p) => p.slug === "refund-policy") }),
    ...(shownFaqs.length ? [faqLd(shownFaqs.map((f) => ({ question: f.question, answer: f.answer })))] : []),
  ];
  const productNames = new Map(products.map((p) => [p.id, p.name]));
  const payOnline = (await checkoutMode()) !== null;
  // First screen answers the questions people (and AI assistants quoting us) ask: what, where, price, finish, when.
  const fromPrice = figurineFrom(products);
  // People start at the Solo price; a pet-only piece can start lower, and then the facts say both.
  const entry = entryPrices(products);
  const keychainFrom = accessoryFrom(products);
  const arrives = arrivalWindow(settings);
  const sparky = isSparky();
  const city = sparky ? localCity(settings.city).name : settings.city || "Bengaluru";
  // Real product photos for the hero strip (repeated to fill the loop).
  const withPhotos = products.filter((p) => p.imageUrl).map((p) => ({ id: p.id, name: p.name, src: p.imageUrl! }));
  const photos = withPhotos.length > 0 && withPhotos.length < 6 ? [...withPhotos, ...withPhotos, ...withPhotos].slice(0, 8) : withPhotos;

  // Sparky3D Craft Co: its own home page below its own hero (nothing shared with Yours3D's wording).
  if (sparky) {
    return (
      <>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
        <SparkyHero
          brandName={settings.brandName}
          city={city}
          photos={withPhotos}
          fromPrice={fromPrice}
          keychainFrom={keychainFrom}
          arrives={arrives ? `${formatDay(arrives.from)} – ${formatDay(arrives.to)}` : null}
        />
        <SparkyHomeBody
          settings={settings}
          products={products}
          ratings={ratings}
          faqs={faqs.map((f) => ({ id: String(f.id), question: f.question, answer: f.answer }))}
          reviews={reviews}
          overall={overall}
          productNames={productNames}
        />
      </>
    );
  }

  // Real sizes for the masonry "Recent orders" photos, so each <img> reserves its space (no jump as they load).
  const recent = gallery.slice(0, 8);
  const recentSizes = await storedImageSizes(recent.map((g) => g.imageUrl));

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      {sparky ? (
        <SparkyHero
          brandName={settings.brandName}
          city={city}
          photos={withPhotos}
          fromPrice={fromPrice}
          keychainFrom={keychainFrom}
          arrives={arrives ? `${formatDay(arrives.from)} – ${formatDay(arrives.to)}` : null}
        />
      ) : (
      /* Hero — a dark print stage */
      <section className="relative overflow-hidden bg-primary text-primary-foreground">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_70%_40%,rgb(201_169_110/0.22),transparent_60%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(rgb(201_169_110/0.14)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" />
        <OffscreenPause>
        <div className="relative mx-auto grid max-w-6xl items-center gap-3 px-4 pt-4 pb-10 sm:px-6 sm:pt-10 md:grid-cols-[1.05fr_0.95fr] md:gap-x-10 md:gap-y-6 md:pt-16 md:pb-16">
          {/*
            Phones (owner, 5 Dec 2026: "people see visuals first, then read"): the badge, the H1 and the two
            buttons come first, then the photo carousel, then the price sentence and the ticks. Every studio lead starts
            with the free preview, so it is the main button; "Shop the catalog" is the second one.
            On phones the text block is `display: contents`, so its parts and the buttons share one column
            and can be ordered; from md up it is the left column again, with the buttons under it.
          */}
          <div className="animate-pop order-3 mx-auto flex w-full max-w-md flex-col gap-2.5 md:order-none md:col-start-1 md:row-start-2 md:mx-0 md:self-start" data-testid="hero-actions">
            <Link
              href="/studio"
              data-testid="hero-primary"
              className={cn(buttonClass("primary", "lg"), "h-14 w-full bg-gold text-lg text-primary shadow-[0_14px_36px_-10px_rgb(201_169_110/0.8)] hover:bg-gold-light md:h-16")}
            >
              <Sparkles /> Start my free design preview <ArrowRight />
            </Link>
            <Link href="/products" data-testid="hero-secondary" className={cn(buttonClass("outline", "lg"), "h-12 w-full border-white/20 bg-white/5 text-base text-primary-foreground hover:bg-white/10")}>
              <ShoppingBag /> Shop the catalog
            </Link>
          </div>
          <div className="y3d-drift contents text-center md:block md:col-start-1 md:row-start-1 md:self-end md:text-left">
            <span className="order-1 inline-flex items-center gap-1.5 justify-self-center rounded-full border border-gold/40 bg-gold/10 px-3 py-1 text-xs font-semibold tracking-wide text-gold-light md:order-none md:mt-2">
              <Sparkles className="size-3.5" /> {sparky ? <>Free AI preview · made in {city}</> : <>Free AI preview · free delivery across India</>}
            </span>
            <h1 className="order-2 mt-1 text-[2.25rem] leading-[1.06] font-semibold text-balance sm:text-6xl md:order-none md:mt-5">
              3D miniature statues from{" "}
              <span className="relative whitespace-nowrap text-gold italic">
                your&nbsp;photo
                <svg className="absolute -bottom-2 left-0 h-3 w-full text-gold/70" viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M2 9 C 50 2, 150 2, 198 8" stroke="currentColor" strokeWidth="4" fill="none" strokeLinecap="round" />
                </svg>
              </span>
              {/* All-India searches (owner, 7 Dec 2026): the home page, not the Bengaluru page, should own "3D miniature ... India". */}
              {!sparky && <><span className="sr-only">, </span><span className="mt-4 block text-lg font-medium text-primary-foreground/80 sm:text-2xl">delivered anywhere in India</span></>}
            </h1>
            <p className="order-5 mx-auto mt-2 max-w-xl text-[15px] leading-snug text-pretty text-primary-foreground/75 sm:text-lg sm:leading-normal md:order-none md:mx-0 md:mt-6" data-testid="hero-facts">
              {settings.brandName} makes custom 3D miniatures in multi-colour PLA+ from your photos. Order online from anywhere in India, for yourself, a couple, your family or a pet.
              {entry.person && entry.pet
                ? ` Figures of people start at ${formatInr(entry.person)} and pets at ${formatInr(entry.pet)}, with free delivery across India and a free name base.`
                : fromPrice
                  ? ` A single figure starts at ${formatInr(fromPrice)} with free delivery across India and a free name base.`
                  : " Free delivery across India and a free name base."}
              {keychainFrom ? ` Custom keychains from ${formatInr(keychainFrom)}.` : ""}
              {" "}The colours are printed into the material, not painted on. You see a free design preview and approve it before we print.
              {arrives ? ` Order today and it arrives ${formatDay(arrives.from)} – ${formatDay(arrives.to)}.` : ""}
              {" "}<Link href="/3d-miniature-price-in-india#size-and-price" className="font-semibold text-gold-light underline underline-offset-4">Check sizes and prices</Link>
            </p>
            <ul className="order-6 mt-2 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-primary-foreground/70 md:order-none md:mt-8 md:justify-start">
              <li className="inline-flex items-center gap-1.5"><BadgeCheck className="size-4 text-gold" /> Free previews</li>
              <li className="inline-flex items-center gap-1.5"><BadgeCheck className="size-4 text-gold" /> Approve before printing</li>
              <li className="inline-flex items-center gap-1.5"><BadgeCheck className="size-4 text-gold" /> Free delivery across India</li>
              <li className="inline-flex items-center gap-1.5"><BadgeCheck className="size-4 text-gold" /> Real humans on WhatsApp</li>
            </ul>
          </div>
          <div className="order-4 mt-4 md:order-none md:col-start-2 md:row-span-2 md:row-start-1 md:mt-0" data-testid="hero-photos">
            {withPhotos.length > 0 ? (
              <HeroShowcase photos={withPhotos} className="max-w-[23rem] sm:max-w-[32rem]" />
            ) : (
              <div className="mx-auto flex aspect-square w-full max-w-[23rem] items-center justify-center sm:max-w-[32rem]">
                <PrintStage />
              </div>
            )}
            <div className="mt-6 flex justify-center md:mt-8">
              <TiltButton className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-gold/10 px-3 py-1.5 text-xs font-semibold text-gold-light" />
            </div>
          </div>
        </div>

        </OffscreenPause>

        {photos.length >= 3 && (
          <div className="relative border-t border-white/10 py-6" aria-label="Recent pieces">
            <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-primary to-transparent" />
            <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-primary to-transparent" />
            <div className="overflow-hidden [perspective:1200px]">
              <div className="y3d-marquee y3d-marquee-tilt flex w-max gap-4 [transform:rotateX(8deg)]">
                {[...photos, ...photos].map((ph, i) => (
                  <Link
                    key={i}
                    href={`/products/${ph.id}`}
                    tabIndex={i < photos.length ? 0 : -1}
                    aria-hidden={i >= photos.length}
                    className="group relative block h-40 w-32 shrink-0 overflow-hidden rounded-2xl border border-white/10 sm:h-52 sm:w-40"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img {...responsive(ph.src, "(min-width: 640px) 160px, 128px", 320, 320)} alt={i < photos.length ? `${ph.name}, 3D printed from a photo` : ""} width={320} height={400} loading="lazy" className="size-full object-cover transition duration-500 group-hover:scale-105" />
                    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-2.5 pt-6 pb-2 text-xs font-semibold text-white">{ph.name}</span>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>
      )}

      <GiftFinder products={products} />

      {/* Products */}
      <section id="products" className="scroll-mt-20 border-t border-border">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 md:py-20">
          <SectionTitle eyebrow="Catalog" title="Choose what to make" />
          {products.length === 0 ? (
            <p className="mt-10 text-center text-muted-foreground">New products are on their way. Start a design and we&apos;ll help you.</p>
          ) : (
            <>
              <p className="mt-3 text-center text-sm text-muted-foreground sm:hidden">Swipe to see all {products.length} →</p>
              <div className="y3d-coverflow scrollbar-none -mx-4 mt-6 flex snap-x snap-mandatory gap-4 overflow-x-auto px-[10%] py-3 sm:mx-0 sm:mt-12 sm:grid sm:snap-none sm:grid-cols-2 sm:gap-6 sm:overflow-visible sm:px-0 sm:py-0 lg:grid-cols-3">
                {products.map((p, i) => (
                  <ProductCard
                    key={p.id}
                    product={p}
                    index={i}
                    rating={ratings.get(p.id)}
                    className="w-[80%] shrink-0 snap-center sm:w-auto"
                    imageSizes="(min-width: 1152px) 352px, (min-width: 1024px) calc((100vw - 6rem) / 3), (min-width: 640px) calc((100vw - 4.5rem) / 2), 64vw"
                  />
                ))}
              </div>
              <div className="mt-8 text-center">
                <Link href="/products" className={buttonClass("outline", "md")}>
                  See the full catalog <ArrowRight />
                </Link>
              </div>
            </>
          )}
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="scroll-mt-20 border-y border-border bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-20">
          <SectionTitle eyebrow="How it works" title="From photo to figurine in four steps" />
          <ol className="mt-10 grid gap-3 sm:mt-12 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} style={{ "--i": i } as React.CSSProperties} className="y3d-reveal y3d-layers relative flex items-start gap-4 rounded-3xl border border-border bg-background p-4 sm:block sm:p-6">
                <span className="absolute top-5 right-5 hidden font-display text-4xl font-semibold text-gold/40 sm:block">{i + 1}</span>
                <span className="relative flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary sm:size-12">
                  <s.icon className="size-5 sm:size-6" />
                  <span className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-gold sm:hidden">{i + 1}</span>
                </span>
                <div>
                  <h3 className="text-base font-bold sm:mt-5 sm:text-lg">{s.title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground sm:mt-1.5">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-8 text-center">
            <Link href="/3d-miniature-from-photo" className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent underline underline-offset-4 hover:text-foreground">
              Full step-by-step guide: how a 3D miniature is made from your photo <ArrowRight className="size-4" />
            </Link>
          </p>
        </div>
      </section>

      {/* Gallery */}
      {gallery.length > 0 && (
        <section id="gallery" className="scroll-mt-20 border-y border-border bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-20">
            <SectionTitle eyebrow="Recent orders" title="Real pieces we've made for customers" />
            <div className="mt-12 columns-2 gap-4 sm:columns-3 lg:columns-4">
              {recent.map((g) => (
                <figure key={g.id} className="y3d-reveal mb-4 break-inside-avoid overflow-hidden rounded-2xl border border-border bg-background">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    {...responsive(g.imageUrl, "(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw", 480, 960)}
                    alt={galleryAlt(g, productNames)}
                    {...recentSizes.get(g.imageUrl)}
                    loading="lazy"
                    className="w-full"
                  />
                  {(g.title || g.caption) && (
                    <figcaption className="p-3">
                      {g.title && <p className="text-sm font-semibold">{g.title}</p>}
                      {g.caption && <p className="text-xs text-muted-foreground">{g.caption}</p>}
                    </figcaption>
                  )}
                </figure>
              ))}
            </div>
            <p className="mt-8 text-center">
              <Link href="/recent-orders" className="text-sm font-semibold text-accent underline underline-offset-4">See all recent orders</Link>
            </p>
          </div>
        </section>
      )}

      <WhyBento payOnline={payOnline} />

      {/* Yours3D: the national pages, linked by the words people search (SEO + GEO plan, 7 Dec 2026). */}
      {!sparky && (
        <nav aria-label="Popular" className="border-t border-border bg-surface" data-testid="home-popular">
          <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
            <h2 className="text-center text-lg font-semibold">3D miniatures made in {city}, delivered across India</h2>
            <p className="mx-auto mt-2 max-w-2xl text-center text-sm text-pretty text-muted-foreground" data-testid="home-categories">
              Figurines and showpieces, idols and murtis, keychains and bag tags, piggy banks (gullak) and other personalised gifts, 3D printed from your
              photo or your name.
            </p>
            <ul className="mt-5 flex flex-wrap justify-center gap-2">
              {homeSearchLinks(products.map((p) => p.id)).map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="inline-flex rounded-full border border-border bg-background px-4 py-2 text-sm font-semibold hover:border-primary">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </nav>
      )}

      {/* Reviews — real, approved customer reviews only */}
      {/* Proof: real photo → design → finished print (the #1 thing gift buyers look for before paying). */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-20">
        <Showcase sets={fullShowcaseSets()} />
        {/* Real videos (lib/videos.ts, SEO news 18 Dec 2026): Google asks for images and video. */}
        {videosForPage("/").map((v) => (
          <div key={v.slug} className="mt-12">
            <SiteVideoBlock video={v} />
          </div>
        ))}
      </section>

      {reviews.length > 0 && (
        <section id="reviews" className="scroll-mt-20 border-t border-border">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-20">
            <SectionTitle eyebrow="Reviews" title="What customers say" />
            <div className="mt-3 flex justify-center">
              <RatingLine average={overall.average} count={overall.count} />
            </div>
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {reviews.map((r) => (
                <ReviewCard key={r.id} review={r} brandName={settings.brandName} productName={r.productId ? productNames.get(r.productId) : undefined} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Yours3D: delivery across India, cities by name (the component renders nothing on Sparky3D Craft Co). */}
      <div className="mx-auto max-w-4xl px-4 pb-16 sm:px-6">
        <DeliveryAcrossIndia facts={deliveryFacts} policyLink={policies.some((p) => p.slug === "shipping-policy")} />
      </div>

      {/* FAQ */}
      {shownFaqs.length > 0 && (
        <section id="faq" className="scroll-mt-20 border-t border-border bg-surface">
          <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 md:py-20">
            <SectionTitle eyebrow="FAQ" title="Questions, answered" />
            <div className="mt-10 space-y-3">
              {shownFaqs.map((f) => (
                <details key={f.id} className="y3d-reveal y3d-details group rounded-2xl border border-border bg-background px-5 open:bg-surface open:shadow-[var(--shadow-soft)]">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold [&::-webkit-details-marker]:hidden">
                    {f.question}
                    <ChevronDown className="size-5 shrink-0 text-muted-foreground transition group-open:rotate-180" />
                  </summary>
                  <p className="pb-5 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">{f.answer}</p>
                </details>
              ))}
            </div>
            {!isSparky() && (
              <p className="mt-6 text-center text-sm">
                <Link href="/faq" className="font-semibold text-primary underline underline-offset-4">All questions: photo, sizes, payment, delivery →</Link>
              </p>
            )}
          </div>
        </section>
      )}

      {/* CTA */}
      <section className="px-4 py-16 sm:px-6">
        <div className="y3d-reveal relative mx-auto max-w-5xl overflow-hidden rounded-[2rem] bg-primary px-6 py-14 text-center text-primary-foreground shadow-[var(--shadow-lift)] sm:px-12">
          <div className="absolute inset-0 bg-[radial-gradient(rgb(201_169_110/0.22)_1px,transparent_1px)] [background-size:18px_18px] opacity-60" />
          <div className="absolute -top-36 left-1/2 size-[30rem] -translate-x-1/2 bg-[radial-gradient(closest-side,rgb(201_169_110/0.28),transparent)]" />
          <div className="relative">
            <h2 className="text-3xl font-semibold text-balance sm:text-4xl">Got a photo? You&apos;re two minutes from a preview.</h2>
            <p className="mx-auto mt-3 max-w-lg text-primary-foreground/80">
              {/* Honest about the one thing we ask: the studio needs a WhatsApp number to send the design (plan C5). */}
              No account needed, just your WhatsApp number so we can send your design. Upload a photo and ask for changes in the chat.
            </p>
            <Link href="/studio" className={cn(buttonClass("outline", "lg"), "mt-8 border-transparent bg-gold text-primary hover:bg-gold-light")}>
              Open the design studio <ArrowRight />
            </Link>
          </div>
        </div>
      </section>
      {settings.city && (
        <p className="pb-10 text-center text-sm text-muted-foreground">Proudly made in {settings.city}.</p>
      )}
      {/* Phones: keep Free preview + WhatsApp in reach on the busiest page, like every landing page (19 Dec 2026: home 11% studio use vs 24% on /custom-bobblehead). */}
      <div className="h-20 sm:hidden" aria-hidden="true" />
      <LandingStickyBar previewHref="/studio" whatsapp={settings.whatsapp} waText="Hi! I'd like a custom 3D miniature from my photo." />
    </>
  );
}

function SectionTitle({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div className="y3d-reveal text-center">
      <p className="text-xs font-semibold tracking-[0.22em] text-accent uppercase">{eyebrow}</p>
      <h2 className="mx-auto mt-2 max-w-2xl text-3xl font-semibold text-balance sm:text-4xl">{title}</h2>
    </div>
  );
}
