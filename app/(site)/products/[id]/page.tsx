import type { Metadata } from "next";
import { localCity } from "@/lib/city";
import { isSparky } from "@/lib/theme";
import { localize } from "@/lib/localize";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck, CalendarClock, ChevronLeft, ShieldCheck, Truck } from "lucide-react";
import { TrackEvent } from "@/components/site/analytics";
import { BuyBox } from "@/components/site/buy-box";
import { ProductCard } from "@/components/site/product-card";
import { ProductDetails } from "@/components/site/product-details";
import { ShortAnswer } from "@/components/site/short-answer";
import { ProductGallery } from "@/components/site/product-gallery";
import { ReviewForm } from "@/components/site/review-form";
import { Showcase } from "@/components/site/showcase";
import { RatingBreakdown, RatingLine, ReviewCard } from "@/components/site/reviews";
import { Tilt } from "@/components/ui/tilt";
import { ZoomableImage } from "@/components/studio/cards";
import { popularSizeId } from "@/lib/data/orders";
import { listApprovedReviews, ratingCounts, ratingSummary, ratingsByProduct } from "@/lib/data/reviews";
import { arrivalWindow, formatDay } from "@/lib/delivery";
import { orderByLine, seasonalOrderBy } from "@/lib/occasions";
import { getProduct, getPublishedPolicies, getSettings, listPublicGallery, listProducts } from "@/lib/data/site";
import { breadcrumbLd, faqLd, jsonLd, productLd } from "@/lib/structured-data";
import { PageVideos } from "@/components/site/site-video";
import { COUPLE_GUIDE_LINKS, COUPLE_ID, coupleFaqs, coupleSizeRows } from "@/lib/couple-page";
import { CoupleFaqBlock, CoupleSizesBlock } from "@/components/site/couple-guide";
import { PRODUCT_GALLERY_SHOWN, productFirst } from "@/lib/sitemap-images";
import { showcaseFor } from "@/lib/showcase";
import { startingPrice, isAccessory, isDevotional, isNameItem, nextInCatalog } from "@/lib/site-types";
import { formatInr } from "@/lib/utils";
import { responsive } from "@/lib/img";
import { galleryAlt, productMetaDescription } from "@/lib/meta-text";
import { OG_IMAGE } from "@/lib/seo";
import { KEYCHAIN_ID, keychainFacts, productPriceTitle } from "@/lib/landing-meta";
import { KeychainBulkBlock, KeychainKindsTable } from "@/components/site/keychain-guide";
import { PanIndiaDeliveryStrip } from "@/components/site/pan-india-strip";
import { productAliases, productUses } from "@/lib/product-aliases";
import { DeliveryIndiaQuestion } from "@/components/site/delivery-india";
import { deliveryIndiaFaq } from "@/lib/delivery-india";
import { buildingSection, CUSTOM_MODEL_ID, customModelFaqs } from "@/lib/custom-model";

export const dynamic = "force-dynamic";

/**
 * Titles worded the way people search (Search Console, Nov 2026: "3d couple
 * miniature" #77, "couple 3d miniature" #54, "couple miniature" #49, "3d print
 * couple"). Other products keep the default title.
 */
const SEO_TITLES: Record<string, string> = {
  "couple-figurine": "3D Couple Miniature Statue from Your Photo in India",
  "family-figurine": "3D Family Miniature Statue from Photo",
  "religious-models": "Custom 3D Printed Idols & Murti, India",
  // Owner (19 Dec 2026): 1 search impression in 90 days; worded for parents searching "piggy bank with name".
  "piggy-bank": "Piggy Bank with Name for Kids (Gullak)",
};

/**
 * Visible H1 keyword suffix on Yours3D so search engines and shoppers see the
 * exact Indian search phrase ("3D miniature from your photo") inside <h1>
 * while keeping the clean product name first.
 */
const SEO_H1_SUFFIX: Record<string, string> = {
  "solo-figurine": "Custom 3D Miniature from Your Photo",
  "couple-figurine": "3D Couple Miniature Statue from Your Photo",
  "family-figurine": "Custom 3D Family Miniature from Your Photo",
  "pet-figurine": "Custom 3D Pet Miniature from Your Photo",
  "custom-keychains": "Personalised 2.5D Photo & Name Keychains, and Full 3D Keychains",
  "religious-models": "Custom 3D Printed Idols & Devotional Statues",
  "piggy-bank": "3D Printed Name Money Box for Kids",
};

/** Yours3D: these product pages lead their H1 with the search phrase (big) and show the product name small (19 Dec 2026). */
const SEO_H1_LEAD = new Set(["solo-figurine", "couple-figurine", "family-figurine", "pet-figurine", "religious-models"]);

/** Yours3D: pages about the same piece, linked from its product page (plan B, Dec 2026). */
const RELATED_PAGES: Record<string, { href: string; label: string }[]> = {
  "solo-figurine": [
    { href: "/custom-bobblehead", label: "Want a big-head bobblehead look? See custom bobbleheads →" },
    { href: "/guides/3d-miniature-size-guide", label: "Which size to choose: heights with and without the base →" },
    { href: "/guides/bobblehead-full-body-or-bust", label: "Bobblehead, full body or bust: the styles compared →" },
    { href: "/bulk-3d-miniatures", label: "10 or more? Bulk 3D miniatures for a group →" },
  ],
  "couple-figurine": [
    { href: "/cake-topper", label: "Use it as a wedding or engagement cake topper →" },
    { href: "/custom-bobblehead", label: "Couple bobblehead look →" },
    { href: "/guides/3d-miniature-size-guide", label: "Which size suits a couple →" },
    { href: "/guides/what-happens-after-you-order", label: "What happens after you order: approval, photos, refunds →" },
    { href: "/bulk-3d-miniatures", label: "10 or more? Bulk 3D miniatures for a group →" },
  ],
  // Bulk plan (3 Dec 2026): the housewarming section of the return-gifts page.
  "religious-models": [{ href: "/3d-printed-return-gifts#housewarming", label: "Housewarming and pooja return gifts →" }],
  "piggy-bank": [{ href: "/3d-printed-return-gifts#piggy-bank", label: "Name piggy banks as return gifts →" }],
  // All-India lift (14 Dec 2026): building models and everything else we print.
  "custom-model": [
    { href: "/3d-printing-service", label: "Everything we 3D print, A to Z →" },
    { href: "/guides/what-happens-after-you-order", label: "What happens after you order →" },
  ],
};

async function activeProduct(id: string) {
  const product = /^[a-z0-9-]{1,80}$/.test(id) ? await getProduct(id) : null;
  return product?.active ? product : null;
}

export async function generateMetadata({ params }: PageProps<"/products/[id]">): Promise<Metadata> {
  const product = await activeProduct((await params).id);
  if (!product) return { title: "Product not found" };
  const settings = await getSettings();
  if (isSparky()) {
    // Sparky3D Craft Co keeps its own wording (unchanged).
    const from = startingPrice(product);
    const accessory = isAccessory(product);
    const description = [
      product.tagline || `${product.name} made from your photo`,
      accessory
        ? `3D printed 2.5D keychain of your photo, character or name${from ? ` from ${formatInr(from)}` : ""}, free delivery across India.`
        : `Custom 3D printed miniature statue${from ? ` from ${formatInr(from)}` : ""}, free delivery across India.`,
      localize("Free design preview, you approve before we print. Made in Bengaluru.", settings.city),
    ]
      .join(" ")
      .slice(0, 160);
    return {
      title: `${product.name} — 3D Figure from Your Photo, Printed in ${localCity(settings.city).name}`,
      description,
      alternates: { canonical: `/products/${product.id}` },
      ...(product.imageUrl
        ? { openGraph: { title: product.name, description, url: `/products/${product.id}`, images: [{ url: product.imageUrl }] } }
        : {}),
    };
  }
  // Whole sentences, 155 characters at most, prices from the catalog (audit 1 Dec 2026: every
  // description was cut mid-word at 160 and ran the tagline into the boilerplate).
  const description = productMetaDescription(product, settings.city);
  // Keychains and the pet figurine: the title's price is read from the live catalog. A product with no price gets a quote title.
  const priceTitle = productPriceTitle(product, await listProducts().catch(() => [product]));
  return {
    title: priceTitle ?? SEO_TITLES[product.id] ?? `${product.name}: 3D Miniature from Your Photo`,
    description,
    alternates: { canonical: `/products/${product.id}` },
    // Always our own share card, so a product without a photo doesn't inherit the home page's description.
    openGraph: {
      title: product.name,
      description,
      url: `/products/${product.id}`,
      siteName: settings.brandName,
      locale: "en_IN",
      type: "website",
      images: [product.imageUrl ? { url: product.imageUrl } : { ...OG_IMAGE, alt: product.name }],
    },
    // Own Twitter card too: without it, Next inherits the homepage's twitter:title & twitter:image.
    twitter: {
      card: "summary_large_image",
      title: product.name,
      description,
      images: [product.imageUrl || OG_IMAGE.url],
    },
  };
}

export default async function ProductPage({ params, searchParams }: PageProps<"/products/[id]">) {
  const { id } = await params;
  // ?size=13cm (Google Shopping links each size item here): show that size and its price first.
  const wantedSize = (await searchParams).size;
  const [product, settings, all, reviews, rating, ratings, gallery, popular, policies, starCounts] = await Promise.all([
    activeProduct(id),
    getSettings(),
    listProducts(),
    listApprovedReviews({ productId: id, limit: 30 }),
    ratingSummary(id),
    ratingsByProduct(),
    listPublicGallery(),
    popularSizeId(id).catch(() => null),
    getPublishedPolicies().catch(() => []),
    ratingCounts(id).catch(() => [0, 0, 0, 0, 0]),
  ]);
  const arrives = arrivalWindow(settings);
  // Christmas / New Year cut-off, worked out from the delivery settings; gone once it has passed (Yours3D only).
  // The line links to that occasion's gift guide (7 Dec 2026).
  const seasonalPlan = isSparky() ? null : seasonalOrderBy(arrives);
  const seasonal = seasonalPlan ? orderByLine(seasonalPlan) : null;
  const guarantees = settings.guarantees.split("\n").map((g) => g.trim()).filter(Boolean);
  if (!product) notFound();

  const from = startingPrice(product);
  const photos = [product.imageUrl, ...product.images].filter((u): u is string => Boolean(u));
  const photoAlt = isNameItem(product)
    ? `${product.name}: 3D printed money boxes shaped like children's names`
    : !isSparky() && SEO_H1_SUFFIX[product.id]
      ? `${SEO_H1_SUFFIX[product.id]} (${product.name.toLowerCase()}), 3D printed in colour from a customer's photo`
      : `${product.name}, a custom 3D printed miniature statue made from a customer's photo`;
  const city = settings.city || "Bengaluru";
  const sparky = isSparky();
  // Match the actual gallery column after the page padding, grid gap and image border.
  const photoSizes = sparky
    ? "(min-width: 768px) 50vw, 100vw"
    : "(min-width: 1152px) 526px, (min-width: 768px) calc(50vw - 3rem - 2px), (min-width: 640px) calc(100vw - 3rem - 2px), calc(100vw - 2rem - 2px)";
  const others = sparky ? all.filter((p) => p.id !== product.id).slice(0, 3) : nextInCatalog(all, product.id, 3);
  const showcase = showcaseFor(product.id);
  const refundPolicyPublished = policies.some((p) => p.slug === "refund-policy");
  // Yours3D couple page (round 2, 7 Dec 2026): its own size table and questions, all from the catalog and settings.
  // (The page's one short answer is Codex's ShortAnswer block; coupleAnswer() in lib/couple-page.ts can feed it.)
  const couple =
    !sparky && product.id === COUPLE_ID
      ? (() => {
          const facts = { brand: settings.brandName, city, product, window: arrives };
          return { rows: coupleSizeRows(product), faqs: coupleFaqs(facts) };
        })()
      : null;
  // Yours3D (compete plan, 7 Dec 2026): "Do you deliver to Mumbai, Delhi NCR…?" on every product with a fixed price
  // (quoted custom jobs have their own timeline). The couple page keeps its own "Do you deliver … all over India?".
  const deliveryFaq = !sparky && from !== null && !couple ? deliveryIndiaFaq({ brand: settings.brandName, city, window: arrives }) : null;
  // Yours3D custom model (all-India lift, 14 Dec 2026): building models, with their own questions (lib/custom-model.ts).
  const customModel =
    !sparky && product.id === CUSTOM_MODEL_ID
      ? (() => {
          const facts = { brand: settings.brandName, city, window: arrives };
          return { section: buildingSection(facts), faqs: customModelFaqs(facts) };
        })()
      : null;
  // Real orders of this product come first in "Made for real customers" (the gallery is Yours3D's only).
  const realOrders = productFirst(gallery, product.id);
  const ld = [
    // The real finished-print photos shown on the page (lib/showcase.ts) are pictures of this product too.
    productLd(product, settings, { reviews, rating, refundPolicyPublished, extraImages: showcase.map((s) => s.print) }),
    breadcrumbLd([
      { name: "Home", path: "/" },
      { name: "Catalog", path: "/products" },
      { name: product.name, path: `/products/${product.id}` },
    ]),
    couple ? faqLd(couple.faqs) : customModel ? faqLd(customModel.faqs) : deliveryFaq ? faqLd([deliveryFaq]) : null,
  ].filter(Boolean);
  const productNames = new Map(all.map((p) => [p.id, p.name]));
  // Yours3D keychain page: "2.5D or full 3D?" and the bulk block, from the catalog and the price list.
  const keychain = !sparky && product.id === KEYCHAIN_ID ? keychainFacts(all, settings.priceList) : null;
  const aliases = productAliases(product.id);
  const uses = productUses(product.id);

  return (
    <div className="pb-24 sm:pb-0">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <TrackEvent event="view_item" dedupeKey={`view_item:${product.id}`} params={{ currency: "INR", value: from ?? 0, items: [{ item_id: product.id, item_name: product.name, price: from ?? 0 }] }} />
      <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 sm:pt-10">
        <Link href="/products" className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground">
          <ChevronLeft className="size-4" /> Catalog
        </Link>
      </div>

      <div className="mx-auto grid max-w-6xl gap-8 px-4 pt-5 pb-12 sm:px-6 md:grid-cols-2 md:gap-12 md:pt-8 md:pb-16">
        <div className="md:sticky md:top-24 md:self-start">
          {photos.length > 1 ? (
            <ProductGallery images={photos} alt={photoAlt} sizes={photoSizes} />
          ) : (
            <Tilt className="rounded-3xl" max={6}>
              <div className="overflow-hidden rounded-3xl border border-border bg-surface shadow-[var(--shadow-lift)]">
                {product.imageUrl ? (
                  <ZoomableImage src={product.imageUrl} alt={photoAlt} sizes={photoSizes} priority triggerClassName="w-full" className="aspect-square w-full object-cover" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src="/brand/mark.svg" alt="" className="aspect-square w-full bg-primary-soft object-contain p-10" />
                )}
              </div>
            </Tilt>
          )}
        </div>

        <div>
          {product.tagline && <p className="text-sm font-semibold text-accent">{product.tagline}</p>}
          <h1 className="mt-1 text-3xl font-semibold text-balance sm:text-4xl">
            {!sparky && SEO_H1_LEAD.has(product.id) && SEO_H1_SUFFIX[product.id] ? (
              <>
                {/* Search phrase first, like the shops on Google page 1 (19 Dec 2026); the product name stays as the small line. */}
                {SEO_H1_SUFFIX[product.id]}{" "}
                <span className="mt-1 block text-base font-medium text-muted-foreground sm:text-lg">{product.name}</span>
              </>
            ) : (
              <>
                {product.name}
                {!sparky && SEO_H1_SUFFIX[product.id] && (
                  <>
                    {/* The space keeps the heading text "Solo figurine Custom 3D…", not "figurineCustom" (audit 1 Dec 2026). */}
                    {" "}
                    <span className="mt-1 block text-base font-medium text-muted-foreground sm:text-lg">{SEO_H1_SUFFIX[product.id]}</span>
                  </>
                )}
              </>
            )}
          </h1>
          {rating.count > 0 && (
            <a href="#reviews" className="mt-2 inline-flex">
              <RatingLine average={rating.average} count={rating.count} />
            </a>
          )}
          <p className="mt-3 text-lg">
            {from ? (
              <>
                <span className="text-muted-foreground">from </span>
                <span className="text-2xl font-bold">{formatInr(from)}</span>
              </>
            ) : (
              <span className="font-semibold text-muted-foreground">Priced on request. We&apos;ll send you a quote</span>
            )}
          </p>
          {seasonal && (
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-gold/20 px-3 py-1 text-sm font-semibold" data-testid="order-by-line">
              <CalendarClock className="size-4" />{" "}
              {seasonalPlan ? (
                <Link href={seasonalPlan.href} className="underline-offset-2 hover:underline">{seasonal}</Link>
              ) : (
                seasonal
              )}
            </p>
          )}
          {/* Short, complete sentences up top: what it is, where it's made, price, finish, when it arrives. */}
          {sparky ? (
            <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground" data-testid="product-facts">
              Made to order in {city} from the photo you send.
              {from ? ` From ${formatInr(from)}, delivered free anywhere in India, with a name on the base.` : " Delivered free anywhere in India, with a name on the base."}
              {" "}The colour comes from the filament itself.
              {arrives ? ` Ordered today, it should reach you ${formatDay(arrives.from)} – ${formatDay(arrives.to)}.` : ""}
            </p>
          ) : (
            <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground" data-testid="product-facts">
              {isNameItem(product)
                ? `A money box shaped like a name, 3D printed in two colours in ${city}, with a coin slot on top and a plug at the bottom.`
                : isAccessory(product)
                ? `A 2.5D keychain of your photo, character or name, 3D printed in colour on a black background in ${city}.`
                : isDevotional(product)
                  ? `A custom 3D printed idol or devotional statue, made to order in ${city}.`
                  : from
                    ? `A custom 3D printed miniature designed from your photo and made in ${city}.`
                    : `A custom 3D printed piece made to your idea, sketch or photo in ${city}.`}
              {isAccessory(product) || isNameItem(product)
                ? from
                  ? ` Prices start at ${formatInr(from)} with free delivery across India.`
                  : " Free delivery across India."
                : from
                  ? ` Prices start at ${formatInr(from)} with free delivery across India and a free name base.`
                  : " Free delivery across India and a free name base."}
              {" "}The colours are printed into the filament, not painted on.
              {arrives ? ` Order today and it arrives ${formatDay(arrives.from)} – ${formatDay(arrives.to)}.` : ""}
            </p>
          )}

          {keychain && <KeychainKindsTable facts={keychain} />}

          <BuyBox
            productId={product.id}
            productName={product.name}
            sizes={product.sizes}
            teamWhatsapp={settings.whatsapp || undefined}
            popularSizeId={popular}
            initialSizeId={typeof wantedSize === "string" ? wantedSize : undefined}
            sparky={sparky}
          />
          {/* Gift confidence: no surprises on cost or delivery (the top reasons people abandon checkout). */}
          <ul className="mt-5 grid gap-2 text-sm text-muted-foreground" data-testid="buy-reassurance">
            {arrives ? (
              <li className="flex items-start gap-2" data-testid="product-arrives">
                <Truck className="mt-0.5 size-4 shrink-0 text-mint" />
                <span>
                  <span className="font-semibold text-foreground">Order today → arrives {formatDay(arrives.from)} – {formatDay(arrives.to)}</span>
                  <span className="block text-xs">{sparky ? "Free shipping in India · nothing is printed before your OK" : "Free delivery across India · you approve the design before we print"}</span>
                </span>
              </li>
            ) : (
              settings.shippingInfo && (
                <li className="flex items-start gap-2">
                  <Truck className="mt-0.5 size-4 shrink-0 text-mint" />
                  <span><span className="font-semibold text-foreground">Delivery:</span> {settings.shippingInfo}</span>
                </li>
              )
            )}
            {guarantees.map((g) => (
              <li key={g} className="flex items-start gap-2" data-testid="guarantee"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-mint" /> <span className="font-medium text-foreground">{g}</span></li>
            ))}
            {(sparky
              ? [
                  "Name base included: your name or a short message in white",
                  "You pay exactly the price shown, nothing added at checkout",
                  `Printed in ${city} for you alone, only after you approve the design on WhatsApp`,
                ]
              : [
                  isNameItem(product)
                    ? "The name in big bubble letters, in two colours"
                    : isAccessory(product)
                    ? "Your photo, character or name in colour on a sturdy black background"
                    : "Free 3–4 cm black base with your name or message in white, emoji in colour",
                  "No hidden charges: you pay the price shown here",
                  isNameItem(product)
                    ? `Made only for you in ${city}: printing starts after payment`
                    : `Made only for you in ${city}: printing starts after payment, and only once you approve the design`,
                  ...(isNameItem(product) ? [] : ["We design it from your photo and send it on WhatsApp for your OK before printing"]),
                  "Ordering from outside India? We deliver free to any address in India",
                ]
            ).map((t) => (
              <li key={t} className="flex items-start gap-2"><BadgeCheck className="mt-0.5 size-4 shrink-0 text-mint" /> {t}</li>
            ))}
          </ul>

          {!sparky && <PanIndiaDeliveryStrip items={gallery} className="mt-5" />}

          {keychain && <KeychainBulkBlock facts={keychain} whatsapp={settings.whatsapp || undefined} />}

          {!sparky && (product.id === "couple-figurine" || product.id === "religious-models") && (
            <div className="mt-8">
              <ShortAnswer answer={{
                question: product.id === "couple-figurine"
                  ? "Can I order a couple 3D miniature from a photo anywhere in India?"
                  : "Can I order a custom 3D printed idol with delivery in India?",
                answer: `${settings.brandName} makes ${product.id === "couple-figurine" ? "couple miniatures from your photos" : "custom 3D printed idols and murtis"} in Bengaluru and delivers free across India. ${from ? `Prices start at ${formatInr(from)} for the sizes listed here. ` : "Ask for a quote for your design. "}The colours are printed using multi-colour PLA+ filament, without paint or resin. You can see a free preview before you pay. Printing starts after you approve the preview and pay in full.`,
              }} />
            </div>
          )}

          {(product.description || aliases.length > 0 || uses) && (
            <div className="mt-8 border-t border-border pt-6">
              <h2 className="text-lg font-semibold">{sparky ? "The details" : "About this piece"}</h2>
              {product.description && (
                <p className="mt-3 leading-relaxed whitespace-pre-line break-words text-muted-foreground">{product.description}</p>
              )}
              {aliases.length > 0 && (
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground" data-testid="product-aliases">
                  <span className="font-semibold text-foreground">Also called:</span> {aliases.join(", ")}.
                </p>
              )}
              {uses && (
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground" data-testid="product-uses">
                  <span className="font-semibold text-foreground">Popular uses:</span> {uses}
                </p>
              )}
            </div>
          )}
          {!sparky && (
            <div className="mt-4 flex flex-col gap-2 text-sm" data-testid="product-related">
              {!isNameItem(product) && (
                <Link href="/3d-miniature-from-photo" className="font-semibold text-accent underline underline-offset-4">
                  How a 3D miniature is made from your photo &amp; photo tips →
                </Link>
              )}
              {(RELATED_PAGES[product.id] ?? []).map((l) => (
                <Link key={l.href} href={l.href} className="font-semibold text-accent underline underline-offset-4">
                  {l.label}
                </Link>
              ))}
            </div>
          )}
          <ProductDetails product={product} settings={settings} refundPolicy={refundPolicyPublished} />
        </div>
      </div>

      {couple && couple.rows.length > 0 && (
        <div className="mx-auto max-w-6xl px-4 pb-12 sm:px-6 md:pb-16">
          <CoupleSizesBlock rows={couple.rows} />
        </div>
      )}

      {customModel && (
        <section className="border-t border-border" data-testid="building-models">
          <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
            <h2 className="text-2xl font-semibold">{customModel.section.title}</h2>
            {customModel.section.paragraphs.map((t) => (
              <p key={t} className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{t}</p>
            ))}
            <p className="mt-4 text-sm font-semibold">Ideas</p>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {customModel.section.kinds.map((k) => (
                <li key={k} className="inline-flex rounded-full border border-border bg-surface px-2.5 py-1 text-xs font-medium">{k}</li>
              ))}
            </ul>
            <h2 className="mt-10 text-xl font-semibold">Questions about building models</h2>
            <div className="mt-4 divide-y divide-border rounded-2xl border border-border" data-testid="building-faq">
              {customModel.faqs.map((q) => (
                <details key={q.question} className="group p-4">
                  <summary className="cursor-pointer font-semibold">{q.question}</summary>
                  <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{q.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Real videos of this product (lib/videos.ts, SEO news 18 Dec 2026). */}
      <PageVideos path={`/products/${product.id}`} className="mx-auto max-w-6xl px-4 pb-12 sm:px-6 md:pb-16" />

      {showcase.length > 0 && (
        <div className="mx-auto max-w-6xl px-4 pb-12 sm:px-6 md:pb-16">
          <Showcase sets={showcase} heading="What you get: the photo, the design, the real print" />
        </div>
      )}

      {gallery.length > 0 && (
        <section className="border-t border-border bg-surface" data-testid="real-customers">
          <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 md:py-12">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold tracking-[0.2em] text-accent uppercase">Real orders</p>
                <h2 className="mt-1 text-2xl font-semibold">Made for real customers</h2>
              </div>
              <Link href="/recent-orders" className="text-sm font-semibold whitespace-nowrap text-accent underline underline-offset-4">See all</Link>
            </div>
            <div className="scrollbar-none -mx-4 mt-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0">
              {realOrders.slice(0, PRODUCT_GALLERY_SHOWN).map((g) => (
                <figure key={g.id} className="w-[78%] shrink-0 snap-center overflow-hidden rounded-2xl border border-border bg-background sm:w-auto">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    {...responsive(g.imageUrl, "(min-width: 640px) 33vw, 78vw", 720, 960)}
                    alt={galleryAlt(g, productNames)}
                    width={720}
                    height={480}
                    loading="lazy"
                    className="aspect-[3/2] w-full object-cover"
                  />
                  {(g.title || g.caption) && (
                    <figcaption className="p-3 text-sm">
                      {g.title && <p className="font-semibold">{g.title}</p>}
                      {g.caption && <p className="text-xs text-muted-foreground">{g.caption}</p>}
                    </figcaption>
                  )}
                </figure>
              ))}
            </div>
          </div>
        </section>
      )}

      {couple && <CoupleFaqBlock faqs={couple.faqs} links={COUPLE_GUIDE_LINKS} />}
      {!couple && deliveryFaq && (
        <section className="border-t border-border">
          <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
            <h2 className="text-xl font-semibold">Delivery across India</h2>
            <div className="mt-4">
              <DeliveryIndiaQuestion faq={deliveryFaq} />
            </div>
          </div>
        </section>
      )}

      <section id="reviews" className="scroll-mt-20 border-t border-border">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 md:py-16">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl font-semibold">Customer reviews</h2>
              {rating.count > 0 ? (
                <RatingLine average={rating.average} count={rating.count} className="mt-1" />
              ) : (
                <p className="mt-1 text-sm text-muted-foreground">No reviews yet. Ordered this piece? Tell others how it turned out.</p>
              )}
            </div>
          </div>
          {!sparky && <RatingBreakdown counts={starCounts} className="mt-6 max-w-md" />}
          {reviews.length > 0 && (
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {reviews.map((r) => (
                <ReviewCard key={r.id} review={r} brandName={settings.brandName} />
              ))}
            </div>
          )}
          <details className="y3d-details group mt-6 max-w-2xl">
            <summary className="inline-flex cursor-pointer list-none items-center gap-2 rounded-full border border-border bg-surface px-5 py-2.5 text-sm font-semibold hover:bg-muted [&::-webkit-details-marker]:hidden">
              {sparky ? "★ Review this piece" : "★ Write a review"}
            </summary>
            <div className="mt-4">
              <ReviewForm productId={product.id} title={sparky ? `Your review of the ${product.name}` : `Review the ${product.name}`} sparky={sparky} />
            </div>
          </details>
        </div>
      </section>

      {others.length > 0 && (
        <section className="border-t border-border bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 md:py-16">
            <div className="flex items-end justify-between gap-4">
              <h2 className="text-2xl font-semibold">{sparky ? "You might also like" : "More from the catalog"}</h2>
              <Link href="/products" className="text-sm font-semibold whitespace-nowrap text-accent underline underline-offset-4">See all</Link>
            </div>
            <div className="y3d-coverflow scrollbar-none -mx-4 mt-6 flex snap-x snap-mandatory gap-4 overflow-x-auto px-[10%] py-3 sm:mx-0 sm:grid sm:snap-none sm:grid-cols-3 sm:gap-6 sm:overflow-visible sm:px-0 sm:py-0">
              {others.map((p, i) => (
                <ProductCard key={p.id} product={p} index={i + 1} rating={ratings.get(p.id)} className="w-[80%] shrink-0 snap-center sm:w-auto" />
              ))}
            </div>
          </div>
        </section>
      )}

    </div>
  );
}
