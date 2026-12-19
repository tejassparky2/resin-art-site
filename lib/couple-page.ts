import type { Answer } from "@/lib/answer-blocks";
import type { Product } from "@/lib/site-types";
import { formatInr, withInches } from "@/lib/utils";

/**
 * Yours3D: the couple figurine's own answer, size table, questions and guide
 * links (round 2, 7 Dec 2026). Search Console: "couple 3d miniature" sits at
 * position 45 and "3d couple miniature" at 72 across India, while the pages
 * that rank say what the piece is, list sizes with prices and answer the photo,
 * pose and outfit questions on the product page itself.
 *
 * Every price and size is read from the live catalog and every timing from the
 * delivery settings. Every other claim is an owner-confirmed fact
 * (docs/ai-context/memory/yours3d-product-facts.md) or already on the site's
 * gift guides. Nothing here is shown on the Sparky3D Craft Co site.
 */
export const COUPLE_ID = "couple-figurine";

export type CoupleFacts = {
  brand: string;
  city: string;
  product: Pick<Product, "id" | "name" | "sizes">;
  window: { minDays: number; maxDays: number } | null;
};

export type CoupleSizeRow = { id: string; label: string; priceInr: number };

/** The couple figurine's sizes that have a fixed price, in catalog order: "Small · 13 cm (5.1 in)". */
export function coupleSizeRows(product: Pick<Product, "sizes">): CoupleSizeRow[] {
  return product.sizes
    .filter((z): z is typeof z & { priceInr: number } => typeof z.priceInr === "number" && z.priceInr > 0)
    .map((z) => ({ id: z.id, label: withInches(z.label), priceInr: z.priceInr }));
}

const list = (parts: string[]) => (parts.length <= 1 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`);

const delivery = (w: CoupleFacts["window"]) =>
  w ? `free delivery anywhere in India, typically in ${w.minDays}–${w.maxDays} days and often sooner` : "free delivery anywhere in India";

/** "Small · 13 cm (5.1 in) at ₹5,999, Standard · … and Large · …" */
function sizesWithPrices(rows: CoupleSizeRow[]): string {
  return list(rows.map((r) => `${r.label} at ${formatInr(r.priceInr)}`));
}

/**
 * A stand-alone answer for the couple product page, with every size and price.
 * Not rendered by this branch: the page's one ShortAnswer block is Codex's
 * (codex/all-india-2026-12). To use this text there, pass `coupleAnswer(facts)` as its `answer`.
 */
export function coupleAnswer(f: CoupleFacts): Answer {
  const rows = coupleSizeRows(f.product);
  return {
    question: "What is a couple 3D miniature, and what does it cost in India?",
    answer: [
      "A couple 3D miniature is a small statue of two people on one base, designed from your photo and 3D printed in colour.",
      rows.length
        ? `${f.brand} makes it in ${f.city} in ${rows.length === 1 ? "one size" : `${rows.length} sizes`}: ${sizesWithPrices(rows)}.`
        : `${f.brand} makes it in ${f.city}.`,
      "One clear photo of the two of you is enough: we keep your pose and your outfits, or change them if you ask.",
      "You see a free design preview before you pay anything, and printing starts only after you approve the design and pay in full.",
      "It is printed in multi-colour PLA+ filament, so the colour is in the material itself: no paint and no resin.",
      "Your names, a date or a short message go on the free 3–4 cm black base.",
      `The price includes ${delivery(f.window)}.`,
    ].join(" "),
  };
}

/** Questions people ask before ordering a couple piece: the photo, the pose, outfits, the base, price, delivery. */
export function coupleFaqs(f: CoupleFacts): { question: string; answer: string }[] {
  const rows = coupleSizeRows(f.product);
  return [
    {
      question: "What photo do you need for a couple 3D miniature?",
      answer:
        "One clear photo of the two of you, with both faces visible and not too small, keeps your natural pose. Two separate photos also work: we design the pose and show it in the free preview. Phone pictures and old printed photos photographed on a phone are fine.",
    },
    {
      question: "Can we choose or change the pose?",
      answer:
        "Yes. By default we keep the pose from your photo. After you see the preview you can ask for a standard side-by-side pose instead, or describe the pose you want in the design chat.",
    },
    {
      question: "Can we be in different outfits from the photo, like our wedding outfits?",
      answer:
        "Yes. Tell us in the design chat or on WhatsApp which outfits you'd like, and you'll see the change in the preview before anything is printed. Fine prints, embroidery and patterns are simplified into solid colours so they print cleanly.",
    },
    {
      question: "What goes on the base of a couple miniature?",
      answer:
        "A free 3–4 cm black base with your text in white: both names, a date or a short message, and an emoji in colour if you like.",
    },
    ...(rows.length
      ? [
          {
            question: "How much does a couple 3D miniature cost, and which size should we pick?",
            answer: `${sizesWithPrices(rows)[0].toUpperCase()}${sizesWithPrices(rows).slice(1)}. The bigger sizes leave more room for two faces and outfit details. The name base and delivery across India are included in every price.`,
          },
        ]
      : []),
    {
      question: "Do you deliver couple miniatures all over India?",
      answer: `Yes. Every piece is made in ${f.city} and delivered free to any address in India${f.window ? `, typically in ${f.window.minDays}–${f.window.maxDays} days from your order and often sooner` : ""}. You get photos of the finished piece before it ships.`,
    },
    {
      question: "Is the couple miniature painted, or made of resin?",
      answer:
        "Neither. It is FDM 3D printed in multi-colour PLA+ filament, and the colour is in the material itself, with no paint. You may see fine layer lines, which are normal for this kind of printing.",
    },
    {
      question: "When do we pay?",
      answer:
        "The design preview is free. You pay in full once you're happy with the design, and printing starts only after that: we never print a design you haven't approved.",
    },
  ];
}

/** The gift guides that sell this piece, named by the occasion people search. */
export const COUPLE_GUIDE_LINKS: { href: string; label: string }[] = [
  { href: "/gifts/for-couples", label: "Personalised gifts for couples" },
  { href: "/gifts/anniversary", label: "Anniversary gift for couples" },
  { href: "/gifts/wedding", label: "Wedding gift: the bride and groom" },
  { href: "/gifts/engagement", label: "Engagement gift" },
  { href: "/gifts/valentines", label: "Valentine's Day gift" },
];
