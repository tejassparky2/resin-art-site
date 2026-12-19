import type { ReviewRow } from "@/lib/data/reviews";
import { localCity } from "@/lib/city";
import { taglineAndDescription, variantDescription } from "@/lib/meta-text";
import type { Product, SiteSettings } from "@/lib/site-types";
import { isSparky } from "@/lib/theme";
import { productAliases } from "@/lib/product-aliases";

/**
 * schema.org JSON-LD for Google (rich results, merchant listings) and AI
 * search. Everything here mirrors what the page visibly shows — Google's
 * structured-data policy requires that — and nothing is invented: ratings
 * appear only when real approved reviews exist, delivery times come from the
 * owner's settings, and the return policy matches the published policy page.
 */
export function siteBase(): string {
  return (process.env.SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
}

export function absolute(url: string): string {
  return url.startsWith("/") ? `${siteBase()}${url}` : url;
}

/** Serialise for a <script type="application/ld+json"> (safe against </script>). */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

const ORG_ID = () => `${siteBase()}/#organization`;

export function returnPolicy(published: boolean) {
  // Custom-made items: no returns after delivery (see /refund-policy).
  return published
    ? {
        "@type": "MerchantReturnPolicy",
        applicableCountry: "IN",
        returnPolicyCountry: "IN",
        returnPolicyCategory: "https://schema.org/MerchantReturnNotPermitted",
        merchantReturnLink: `${siteBase()}/refund-policy`,
      }
    : undefined;
}

export function shippingDetails(s: SiteSettings) {
  const ok = s.productionDaysMax > 0 && s.deliveryDaysMax > 0;
  return {
    "@type": "OfferShippingDetails",
    shippingRate: { "@type": "MonetaryAmount", value: 0, currency: "INR" },
    shippingDestination: { "@type": "DefinedRegion", addressCountry: "IN" },
    ...(ok
      ? {
          deliveryTime: {
            "@type": "ShippingDeliveryTime",
            handlingTime: { "@type": "QuantitativeValue", minValue: s.designDays + s.productionDaysMin, maxValue: s.designDays + s.productionDaysMax, unitCode: "DAY" },
            transitTime: { "@type": "QuantitativeValue", minValue: s.deliveryDaysMin, maxValue: s.deliveryDaysMax, unitCode: "DAY" },
          },
        }
      : {}),
  };
}

/**
 * Yours3D's own public listings that have no settings field, for sameAs
 * (owner, 1 Dec 2026: the JustDial listing "Yours 3D India", claimed). Only
 * live, public listings go here. Never shown on the Sparky3D Craft Co site.
 * The footer links them under "Find us on" (owner, 7 Dec 2026: link our
 * listing profiles back from the website footer). Add IndiaMART, TradeIndia,
 * ExportersIndia here once their pages are public.
 */
/** Yours3D's verified ChatGPT business profile and agent (owner, 7 Dec 2026). */
export const YOURS3D_CHATGPT_URL = "https://chatgpt.com/b/yours3dindia";

export const YOURS3D_LISTING_LINKS: { name: string; url: string }[] = [
  { name: "ChatGPT", url: YOURS3D_CHATGPT_URL },
  { name: "JustDial", url: "https://www.justdial.com/Bangalore/Yours-3D-India/080PXX80-XX80-261111011431-D9X4_BZDET" },
  // Public since Dec 2026 (checked 19 Dec): the owner's free listings. TradeIndia and Sulekha once public.
  { name: "IndiaMART", url: "https://www.indiamart.com/yours-3d-india/" },
  { name: "ExportersIndia", url: "https://www.exportersindia.com/yours-3d-india/" },
];
export const YOURS3D_LISTINGS = YOURS3D_LISTING_LINKS.map((l) => l.url);

/** The shop's public profiles (Instagram, Facebook, YouTube, LinkedIn, listings), for sameAs. */
function orgSameAs(s: SiteSettings): string[] {
  const fb = s.facebook && s.facebook !== s.youtube && !/youtube\.com|youtu\.be/i.test(s.facebook) ? s.facebook : "";
  return [
    ...new Set(
      [
        s.instagram && `https://www.instagram.com/${s.instagram.replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//, "").replace(/[/?].*$/, "")}`,
        fb,
        s.youtube,
        s.linkedin,
        ...(isSparky() ? [] : YOURS3D_LISTINGS),
      ].filter((u): u is string => Boolean(u)),
    ),
  ];
}

/**
 * A short OnlineStore node on every page, so the "@id" that products (seller,
 * manufacturer), guides and the About/Contact pages point to resolves on the page
 * itself, not only on the home page (GEO audit, 2 Dec 2026). The full details stay
 * in organizationLd on the home page; both carry the same "@id", so they merge.
 */
export function orgRefLd(s: SiteSettings) {
  const base = siteBase();
  const sameAs = orgSameAs(s);
  return {
    "@context": "https://schema.org",
    "@type": "OnlineStore",
    "@id": ORG_ID(),
    name: s.brandName,
    url: `${base}/`,
    logo: `${base}/android-chrome-512x512.png`,
    ...(sameAs.length ? { sameAs } : {}),
  };
}

/** AboutPage / ContactPage markup: the page is about (or the contact page of) the shop. */
export function shopPageLd(type: "AboutPage" | "ContactPage", input: { name: string; path: string }) {
  const base = siteBase();
  const url = `${base}${input.path}`;
  return {
    "@context": "https://schema.org",
    "@type": type,
    "@id": `${url}#webpage`,
    name: input.name,
    url,
    isPartOf: { "@id": `${base}/#website` },
    ...(type === "AboutPage" ? { about: { "@id": ORG_ID() } } : { mainEntity: { "@id": ORG_ID() } }),
    inLanguage: "en-IN",
  };
}

/** OnlineStore + WebSite, for the home page. */
export function organizationLd(s: SiteSettings, opts: { refundPolicyPublished: boolean }) {
  const base = siteBase();
  const sameAs = orgSameAs(s);
  const policy = returnPolicy(opts.refundPolicyPublished);
  const c = localCity(s.city);
  const areaServed = isSparky() && c.areas.length
    ? [...c.areas.map((name) => ({ "@type": "City", name })), { "@type": "Country", name: "India" }]
    : // Yours3D (owner, 7 Dec 2026): all of India, never one city. The city stays in the address only.
      { "@type": "Country", name: "India" };
  return [
    {
      "@context": "https://schema.org",
      "@type": "OnlineStore",
      "@id": ORG_ID(),
      name: s.brandName,
      ...(s.legalName ? { legalName: s.legalName } : {}),
      ...(s.registrationNo ? { identifier: s.registrationNo } : {}),
      url: `${base}/`,
      logo: `${base}/android-chrome-512x512.png`,
      image: `${base}/og-image-1200x630.png?v=2`,
      description: isSparky()
        ? `Custom full-colour 3D-printed miniatures and statues made from your photos in ${c.name || "India"} — solo, couples, families, pets and devotional models in coloured PLA+ filament (no paint), with a free design preview and free delivery across India.`
        : `Custom multi-colour 3D-printed miniatures and statues made from your photos for customers all over India${c.name ? ` (made in ${c.name})` : ""}. We make solo, couple, family, pet and devotional models in coloured PLA+ filament (no paint), with a free design preview and free delivery across India.`,
      ...(s.email ? { email: s.email } : {}),
      ...(s.whatsapp ? { telephone: `+${s.whatsapp}` } : {}),
      ...(s.city ? { address: postalAddress(s) } : {}),
      areaServed,
      ...(sameAs.length ? { sameAs } : {}),
      ...(s.whatsapp || s.email
        ? {
            contactPoint: {
              "@type": "ContactPoint",
              contactType: "customer support",
              availableLanguage: ["English"],
              ...(s.whatsapp ? { telephone: `+${s.whatsapp}` } : {}),
              ...(s.email ? { email: s.email } : {}),
            },
          }
        : {}),
      ...(policy ? { hasMerchantReturnPolicy: policy } : {}),
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      "@id": `${base}/#website`,
      name: s.brandName,
      url: `${base}/`,
      publisher: { "@id": ORG_ID() },
      inLanguage: "en-IN",
    },
  ];
}

/**
 * A product and its sizes as a ProductGroup with one variant per size
 * (Google's single-page variant markup), each with its own price.
 */
export function productLd(
  p: Product,
  s: SiteSettings,
  opts: {
    reviews: ReviewRow[];
    rating: { average: number; count: number };
    refundPolicyPublished: boolean;
    /** Yours3D: real finished-print photos of this product shown on its page (lib/showcase.ts), listed after the catalog photos. */
    extraImages?: string[];
  },
) {
  const base = siteBase();
  const url = `${base}/products/${p.id}`;
  const photos = [p.imageUrl, ...(p.images ?? [])].filter((u): u is string => Boolean(u));
  const image = photos.length ? photos.map(absolute) : undefined;
  const sparky = isSparky();
  // Yours3D: Google's merchant listings need a real photo of the product, and we never use a
  // placeholder or someone else's piece. Until the owner uploads one (family and pet figurines,
  // Dec 2026) the page carries breadcrumbs only, instead of a listing Search Console flags as invalid.
  if (!sparky && !image) return null;
  // Yours3D: a product with no fixed price (the custom model, quoted on WhatsApp) has no Offer to state,
  // and Product markup without one is invalid for Google's listings. Breadcrumbs only (audit C3).
  if (!sparky && !p.sizes.some((z) => z.priceInr && z.priceInr > 0)) return null;
  // Every Yours3D piece is multi-colour PLA+ (owner, 1 Dec 2026: "I print in pla + not pla"); each size
  // gets its own description (Search Console "missing description" on every variant, Dec 2026).
  const material = sparky ? {} : { material: "PLA+" };
  const rawDesc = (sparky ? [p.tagline, p.description].filter(Boolean).join(" — ") : taglineAndDescription(p)) || `${p.name}, custom 3D-printed from your photo.`;
  // Yours3D: collapse raw line breaks in JSON-LD descriptions (GEO audit #23).
  const description = sparky ? rawDesc : rawDesc.replace(/\s+/g, " ").trim();
  const policy = returnPolicy(opts.refundPolicyPublished);
  // Yours3D: each variant Offer.url carries ?size=<id>, matching /feeds/google-shopping.xml (SEO plan C6).
  const offerFor = (price: number, sizeId?: string) => ({
    "@type": "Offer",
    url: !sparky && sizeId ? `${url}?size=${encodeURIComponent(sizeId)}` : url,
    price,
    priceCurrency: "INR",
    availability: "https://schema.org/InStock",
    itemCondition: "https://schema.org/NewCondition",
    seller: { "@id": ORG_ID() },
    shippingDetails: shippingDetails(s),
    ...(policy ? { hasMerchantReturnPolicy: policy } : {}),
  });
  const ratings =
    opts.rating.count > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: Number(opts.rating.average.toFixed(2)),
            reviewCount: opts.rating.count,
            bestRating: 5,
            worstRating: 1,
          },
          review: opts.reviews.slice(0, 5).map((r) => ({
            "@type": "Review",
            author: { "@type": "Person", name: r.name },
            datePublished: new Date(r.createdAt).toISOString().slice(0, 10),
            reviewBody: r.body,
            reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5, worstRating: 1 },
          })),
        }
      : {};
  const priced = p.sizes.filter((z) => z.priceInr && z.priceInr > 0);
  // The group also lists the real print photos; each size keeps the catalog photos only.
  const groupImage = image && !sparky && opts.extraImages?.length ? [...new Set([...image, ...opts.extraImages.map(absolute)])] : image;
  const brand = { "@type": "Brand", name: s.brandName };
  // Yours3D designs and prints every piece itself (GEO audit, 2 Dec 2026).
  const manufacturer = sparky ? {} : { manufacturer: { "@id": ORG_ID() } };
  // Yours3D: the other names people search (bag tag, gullak, murti, mini me…), owner 7 Dec 2026.
  const aliases = productAliases(p.id);
  const alternateName = aliases.length ? { alternateName: aliases } : {};

  if (priced.length >= 2) {
    return {
      "@context": "https://schema.org",
      "@type": "ProductGroup",
      "@id": `${url}#product`,
      name: p.name,
      ...alternateName,
      description,
      url,
      ...(groupImage ? { image: groupImage } : {}),
      brand,
      ...manufacturer,
      ...material,
      productGroupID: p.id,
      variesBy: ["https://schema.org/size"],
      hasVariant: priced.map((z) => ({
        "@type": "Product",
        sku: `${p.id}-${z.id}`,
        name: sparky ? `${p.name} — ${z.label}` : `${p.name}, ${z.label}`,
        ...(sparky ? {} : { description: variantDescription(p, z.label, s.city) }),
        size: z.label,
        ...(image ? { image } : {}),
        ...material,
        offers: offerFor(z.priceInr!, z.id),
      })),
      ...ratings,
    };
  }
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${url}#product`,
    name: p.name,
    ...alternateName,
    description,
    url,
    ...(image ? { image } : {}),
    brand,
    ...manufacturer,
    ...material,
    ...(priced[0] ? { sku: `${p.id}-${priced[0].id}`, offers: offerFor(priced[0].priceInr!) } : {}),
    ...ratings,
  };
}

/**
 * Yours3D: does this product page carry Product markup? The same two rules as
 * productLd (a real photo and at least one fixed price), so a guide never points
 * at a "#product" node that doesn't exist.
 */
export function hasProductMarkup(p: Pick<Product, "imageUrl" | "images" | "sizes">): boolean {
  return Boolean(p.imageUrl || p.images?.length) && p.sizes.some((z) => z.priceInr && z.priceInr > 0);
}

/**
 * Yours3D guide pages (owner: "do F", 2 Dec 2026): a WebPage that says which
 * products it is about (by the product pages' own "@id"s) and when its words last
 * changed (lib/page-dates.ts, real edits only). Sparky3D Craft Co: nothing.
 */
export function guidePageLd(input: {
  name: string;
  description: string;
  path: string;
  /** The catalog (active products). */
  products: Pick<Product, "id" | "imageUrl" | "images" | "sizes">[];
  /** The products this page is about, in order; all products with markup when left out. */
  about?: string[];
  dateModified?: Date;
}) {
  if (isSparky()) return null;
  const base = siteBase();
  const url = `${base}${input.path}`;
  const byId = new Map(input.products.map((p) => [p.id, p]));
  const ids = (input.about ?? input.products.map((p) => p.id)).filter((id, i, all) => all.indexOf(id) === i);
  const about = ids
    .map((id) => byId.get(id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p && hasProductMarkup(p)))
    .map((p) => ({ "@id": `${base}/products/${p.id}#product` }));
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${url}#webpage`,
    url,
    name: input.name,
    description: input.description,
    isPartOf: { "@id": `${base}/#website` },
    publisher: { "@id": ORG_ID() },
    inLanguage: "en-IN",
    // The day in India, the same as the sitemap and the "Updated" line.
    ...(input.dateModified ? { dateModified: input.dateModified.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) } : {}),
    ...(about.length ? { about } : {}),
  };
}

/** The catalog page as a CollectionPage whose main entity is the list of product pages. */
export function collectionPageLd(input: { name: string; description: string; path: string; items: { name: string; path: string }[] }) {
  const base = siteBase();
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${base}${input.path}#webpage`,
    url: `${base}${input.path}`,
    name: input.name,
    description: input.description,
    isPartOf: { "@id": `${base}/#website` },
    publisher: { "@id": ORG_ID() },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: input.items.length,
      itemListElement: input.items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, url: `${base}${it.path}` })),
    },
  };
}

/**
 * Yours3D /recent-orders: one ImageObject per real finished piece, for Google Images.
 * `name` is the same descriptive line as the photo's alt text, and the shop is named
 * as the photo's creator and credit (it takes every one of these pictures itself).
 * Reuse terms are on /terms ("Photos on this website"); ask for permission via /contact.
 */
export function galleryImageLd(input: { imageUrl: string; name: string; caption?: string; createdAt: Date; brand: string; width?: number; height?: number }) {
  return {
    "@type": "ImageObject",
    contentUrl: absolute(input.imageUrl),
    url: absolute(input.imageUrl),
    name: input.name,
    ...(input.caption ? { caption: input.caption } : {}),
    datePublished: input.createdAt.toISOString().slice(0, 10),
    ...(input.width && input.height ? { width: input.width, height: input.height } : {}),
    // Google's image-metadata check wants a typed creator (a bare @id reference is
    // reported as "Invalid object type"), plus license + acquireLicensePage (GSC, 10 Dec 2026).
    creator: { "@type": "Organization", "@id": ORG_ID(), name: input.brand, url: siteBase() },
    creditText: input.brand,
    copyrightNotice: `© ${input.brand}`,
    license: `${siteBase()}/terms`,
    acquireLicensePage: `${siteBase()}/contact`,
  };
}

export function breadcrumbLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: `${siteBase()}${it.path}` })),
  };
}

export function faqLd(faqs: { question: string; answer: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })),
  };
}

/**
 * The shop's address for structured data. Parses locality, state/region and
 * 6-digit Indian PIN code from settings.address when present (matching the
 * Business Profile for local search), falling back to city-only otherwise.
 */
export function postalAddress(s: Pick<SiteSettings, "city" | "address">) {
  const fallback = { "@type": "PostalAddress", addressLocality: s.city, addressCountry: "IN" };
  const parts = (s.address || "").split(",").map((p) => p.trim()).filter(Boolean);
  const pinAt = parts.findIndex((p) => /\b\d{6}\b/.test(p));
  if (pinAt < 1) return fallback;
  const pin = parts[pinAt].match(/\b(\d{6})\b/)![1];
  const regionOrCity = parts[pinAt].replace(pin, "").trim();
  const prev = parts[pinAt - 1];
  // Two Indian formats:
  // 1) "…, Bengaluru, Karnataka 560086" → region = Karnataka, locality = Bengaluru
  // 2) "…, North East Delhi, Delhi 110053, India" → region = Delhi, locality = Delhi
  const hasState = /karnataka|maharashtra|tamil nadu|telangana|kerala|gujarat|rajasthan|west bengal|uttar pradesh|haryana/i.test(regionOrCity);
  const locality = hasState && prev ? prev : regionOrCity || s.city;
  const region = regionOrCity || s.city;
  const streetParts = hasState ? parts.slice(0, pinAt - 1) : parts.slice(0, pinAt);
  return {
    "@type": "PostalAddress",
    ...(streetParts.length ? { streetAddress: streetParts.join(", ") } : {}),
    addressLocality: locality,
    addressRegion: region,
    postalCode: pin,
    addressCountry: "IN",
  };
}

/**
 * Yours3D /guides articles (compete plan, 7 Dec 2026): Article markup beside the
 * page's WebPage and FAQPage nodes. The shop is the author and publisher (no
 * invented person), the image is a real print photo already on the page, and the
 * dates are the real publish and last-edit days. Sparky3D Craft Co: nothing.
 */
export function articleLd(input: { headline: string; description: string; path: string; datePublished: string; dateModified?: Date; image?: string[] }) {
  if (isSparky()) return null;
  const base = siteBase();
  const url = `${base}${input.path}`;
  const modified = input.dateModified ? input.dateModified.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) : input.datePublished;
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    "@id": `${url}#article`,
    headline: input.headline,
    description: input.description,
    url,
    mainEntityOfPage: { "@id": `${url}#webpage` },
    author: { "@id": ORG_ID() },
    publisher: { "@id": ORG_ID() },
    datePublished: input.datePublished,
    dateModified: modified < input.datePublished ? input.datePublished : modified,
    inLanguage: "en-IN",
    ...(input.image?.length ? { image: input.image.map(absolute) } : {}),
  };
}

/**
 * Yours3D bulk pages (/corporate-gifts, /bulk-3d-miniatures): a Service with one
 * Offer per priced piece, each stating the price per piece and the minimum
 * quantity it applies from. The figures are passed in from the owner's price
 * list or the live catalog (the same ones the page shows); nothing is typed here.
 * No tax flag: whether prices include GST is not confirmed by the owner.
 * Returns null on Sparky3D Craft Co and when there is no priced offer.
 */
export function serviceOfferLd(input: {
  name: string;
  description: string;
  path: string;
  serviceType: string;
  offers: { name: string; priceInr: number; minQty: number }[];
}) {
  if (isSparky()) return null;
  const priced = input.offers.filter((o) => o.priceInr > 0 && o.minQty > 0);
  if (!priced.length) return null;
  const base = siteBase();
  const url = `${base}${input.path}`;
  const quantity = (min: number) => ({ "@type": "QuantitativeValue", minValue: min, unitCode: "C62" });
  const offers = priced.map((o) => ({
    "@type": "Offer",
    name: o.name,
    url,
    price: o.priceInr,
    priceCurrency: "INR",
    availability: "https://schema.org/InStock",
    seller: { "@id": ORG_ID() },
    eligibleQuantity: quantity(o.minQty),
    priceSpecification: {
      "@type": "UnitPriceSpecification",
      price: o.priceInr,
      priceCurrency: "INR",
      unitCode: "C62",
      unitText: "piece",
      referenceQuantity: { "@type": "QuantitativeValue", value: 1, unitCode: "C62" },
      eligibleQuantity: quantity(o.minQty),
    },
  }));
  const prices = priced.map((o) => o.priceInr);
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    "@id": `${url}#service`,
    name: input.name,
    serviceType: input.serviceType,
    description: input.description,
    url,
    provider: { "@id": ORG_ID() },
    areaServed: { "@type": "Country", name: "India" },
    offers:
      offers.length === 1
        ? offers[0]
        : { "@type": "AggregateOffer", priceCurrency: "INR", lowPrice: Math.min(...prices), highPrice: Math.max(...prices), offerCount: offers.length, offers },
  };
}
