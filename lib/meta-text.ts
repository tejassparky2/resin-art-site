import { localCity } from "@/lib/city";
import { entryPrices, hasBulk, isAccessory, isDevotional, isNameItem, startingPrice, type GalleryItem, type Product } from "@/lib/site-types";
import { formatInr } from "@/lib/utils";

/**
 * Search snippets (meta and og descriptions) for yours3dindia.com, built from
 * the live catalog and settings so prices never go stale. Google shows about
 * 155 characters; text is assembled from whole sentences and never cut
 * mid-word (the old `.slice(0, 160)` left "…Made in Beng" on every product).
 * Only owner-confirmed facts: multi-colour PLA+ with no paint, made in the
 * shop's city, free delivery across India, free design preview.
 */
export const META_DESCRIPTION_MAX = 155;

/** Shorten to `max` characters at a word boundary, ending with "…" when cut. */
export function clampWords(text: string, max = META_DESCRIPTION_MAX): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  const head = space > max / 2 ? cut.slice(0, space) : cut;
  return `${head.replace(/[\s,;:.—–-]+$/, "")}…`;
}

/**
 * Whole sentences in order, up to `max` characters. The first one is always
 * kept (shortened at a word if it alone is too long); a later sentence that
 * doesn't fit is skipped, and a shorter one after it may still fit.
 */
export function fitSentences(sentences: (string | null | undefined | false)[], max = META_DESCRIPTION_MAX): string {
  const parts = sentences.map((s) => (s || "").replace(/\s+/g, " ").trim()).filter(Boolean);
  if (!parts.length) return "";
  let out = clampWords(parts[0], max);
  for (const p of parts.slice(1)) {
    if (out.length + 1 + p.length <= max) out += ` ${p}`;
  }
  return out;
}

type CatalogItem = Pick<Product, "id" | "name" | "sizes">;

/**
 * A product's tagline and description as one text, for structured data and the
 * product feeds: "One person, full of personality. A custom 3D printed…" (it was
 * joined with a long dash, or with nothing at all in the ChatGPT feed).
 */
export function taglineAndDescription(p: { tagline?: string | null; description?: string | null }): string {
  const tagline = (p.tagline ?? "").trim();
  const description = (p.description ?? "").trim();
  if (!tagline || !description) return tagline || description;
  return `${tagline}${/[.!?…:]$/.test(tagline) ? "" : "."} ${description}`;
}

/** "people from ₹3,499, pets from ₹2,499" / "from ₹3,499" / "" — from the live catalog. */
export function priceClause(products: CatalogItem[]): string {
  const { person, pet } = entryPrices(products);
  if (person && pet) return `people from ${formatInr(person)}, pets from ${formatInr(pet)}`;
  const from = person ?? pet;
  return from ? `from ${formatInr(from)}` : "";
}

/** Home page (and site default) description for Yours3D. */
export function homeDescription(products: CatalogItem[], city: string | null | undefined): string {
  const prices = priceClause(products);
  const c = localCity(city);
  return fitSentences([
    prices ? `Custom 3D miniature statues from your photo${prices.startsWith("people") ? ": " : ", "}${prices}.` : "Custom 3D miniature statues from your photo.",
    "Free design preview and free delivery across India.",
    `Made in ${c.name}.`,
  ]);
}

/** A product page's meta / og description for Yours3D. */
export function productMetaDescription(p: CatalogItem, city: string | null | undefined): string {
  const from = startingPrice(p);
  const c = localCity(city);
  if (isNameItem(p)) {
    const bulk = p.sizes.find((z) => hasBulk(z));
    const bulkText = bulk && hasBulk(bulk) ? `, or ${formatInr(bulk.bulkPriceInr)} each for ${bulk.bulkMinQty}+` : "";
    return fitSentences([
      `${p.name}: a 3D printed money box shaped like your child's name${from ? `, ${formatInr(from)}` : ""}${bulkText}.`,
      "For kids' birthdays and return gifts: coin slot on top, plug at the bottom.",
      "Free delivery across India.",
      `3D printed in ${c.name}.`,
    ]);
  }
  if (isAccessory(p)) {
    const bulk = p.sizes.find((z) => hasBulk(z));
    const bulkText = bulk && hasBulk(bulk) ? `, or ${formatInr(bulk.bulkPriceInr)} each for ${bulk.bulkMinQty}+` : "";
    return fitSentences([
      `${p.name}: 2.5D keychains of your photo, character or name${from ? `, ${formatInr(from)} each` : ""}${bulkText}.`,
      "Free delivery across India.",
      "Free design preview before we print.",
      `3D printed in ${c.name}.`,
    ]);
  }
  if (!from) {
    return fitSentences([
      `${p.name}: custom 3D printed to your idea, priced on request.`,
      "Free delivery across India.",
      "You approve the design before we print.",
      "Printed in multi-colour PLA+, no paint.",
      `Made in ${c.name}.`,
    ]);
  }
  if (isDevotional(p)) {
    // Its own line (Dec 2026): idols aren't made "from your photo". No height is stated: it isn't confirmed.
    return fitSentences([
      `${p.name}: custom 3D printed idols and devotional statues, from ${formatInr(from)}.`,
      "Free delivery across India.",
      "You approve the design before we print.",
      "Printed in multi-colour PLA+, no paint.",
      `Made in ${c.name}.`,
    ]);
  }
  return fitSentences([
    `${p.name}: a custom 3D printed miniature statue from your photo, from ${formatInr(from)}.`,
    "Free delivery across India.",
    "Free design preview before we print.",
    "Printed in multi-colour PLA+, no paint.",
    `Made in ${c.name}.`,
  ]);
}

/** What a finished piece is, in the words people search, by the catalog product it was an order of. */
const PIECE_KIND: Record<string, string> = {
  "solo-figurine": "3D printed miniature of one person",
  "couple-figurine": "couple 3D miniature",
  "family-figurine": "family 3D miniature",
  "pet-figurine": "3D printed pet figurine",
  "religious-models": "3D printed idol",
  "custom-keychains": "3D printed photo keychain",
  "piggy-bank": "3D printed name piggy bank",
  "custom-model": "custom 3D printed model",
};

/** The kind of piece: from its product, else from plain words in its title, else a general "3D printed miniature". */
function pieceKind(g: Pick<GalleryItem, "title" | "productId">): string {
  if (g.productId && PIECE_KIND[g.productId]) return PIECE_KIND[g.productId];
  const t = g.title.toLowerCase();
  if (/key ?chain/.test(t)) return PIECE_KIND["custom-keychains"];
  if (/\bcouple\b/.test(t)) return PIECE_KIND["couple-figurine"];
  if (/\bfamily\b/.test(t)) return PIECE_KIND["family-figurine"];
  return "custom 3D printed miniature";
}

/**
 * Alt text for a real finished-piece photo (Recent orders, home, product pages), for
 * people using a screen reader and for Google Images (round 2, 7 Dec 2026: titles such
 * as "Rayaru" or "Narasimha" alone never said the picture is a 3D printed miniature).
 * The piece's own title (else its product or caption), what it is, and where it went:
 * "Pixar couple figurine: real photo of a finished couple 3D miniature, made for a customer in Mysuru".
 * Only what the photo shows: every gallery photo is a real finished piece.
 */
export function galleryAlt(g: Pick<GalleryItem, "title" | "caption" | "city" | "productId">, productNames: Map<string, string>): string {
  const lead = g.title.trim() || (g.productId ? productNames.get(g.productId) : undefined) || clampWords(g.caption, 80);
  const kind = pieceKind(g);
  const what = lead ? `${lead}: real photo of a finished ${kind}` : `Real photo of a finished ${kind}`;
  return [what, g.city.trim() && `made for a customer in ${g.city.trim()}`].filter(Boolean).join(", ");
}

/** schema.org description for one size of a product (Merchant listings want one per variant). */
export function variantDescription(p: Pick<Product, "id" | "name">, sizeLabel: string, city: string | null | undefined): string {
  const c = localCity(city);
  if (isNameItem(p))
    return `${p.name}, ${sizeLabel}: a custom 3D printed money box shaped like a child's name in two-colour PLA+ (no paint) in ${c.name}, with a coin slot on top and a bottom plug. Free delivery across India.`;
  if (isDevotional(p))
    return `${p.name}, ${sizeLabel}: a custom 3D printed idol or devotional statue, made to order and printed in multi-colour PLA+ (no paint) in ${c.name}. Free delivery across India.`;
  return isAccessory(p)
    ? `${p.name}, ${sizeLabel}: a 2.5D keychain of your photo, character or name, 3D printed in colour on a black background in ${c.name}. Free delivery across India.`
    : `${p.name}, ${sizeLabel}: a custom 3D printed miniature statue designed from your photo and printed in multi-colour PLA+ (no paint) in ${c.name}. Free 3–4 cm black name base and free delivery across India.`;
}
