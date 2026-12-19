import { fitSentences } from "@/lib/meta-text";
import type { GiftGuide } from "@/lib/gifts";
import type { Product } from "@/lib/site-types";
import { accessoryFrom, entryPrices, figurineFrom } from "@/lib/site-types";
import { formatInr } from "@/lib/utils";

/**
 * Yours3D /gifts: the page for "3D miniature gifts" (SEO + GEO plan, 7 Dec 2026).
 * Search Console, Sep–Dec 2026: "3d miniature gifts" (position 50), "personalised
 * miniature gifts" (36) and "customised miniature gifts" (42) all landed here, on
 * a page that was only a list of cards and used none of those words. Every price
 * comes from the live catalog; every other claim is an owner-confirmed fact
 * (docs/ai-context/memory/yours3d-product-facts.md).
 */
type Item = Pick<Product, "id" | "name" | "sizes">;

/** With the brand name the layout adds, this stays near 60 characters. */
export const GIFTS_HUB_TITLE = "3D Miniature Gifts: Personalised from a Photo";
export const GIFTS_HUB_H1 = "3D miniature gifts, personalised from their photo";

export function giftsHubDescription(products: Item[]): string {
  const from = figurineFrom(products);
  return fitSentences([
    `3D miniature gifts personalised from a photo${from ? `, from ${formatInr(from)}` : ""}.`,
    "For couples, parents, birthdays and pets.",
    "Free design preview and free delivery across India.",
  ]);
}

/** Who the gift is for; every other guide is an occasion. A new guide shows up under "By occasion" by itself. */
const PERSON_SLUGS = ["for-couples", "for-husband", "for-wife", "for-girlfriend", "for-boyfriend", "for-parents", "family", "pet-miniature"];

export function groupGuides<G extends Pick<GiftGuide, "slug">>(guides: G[]): { title: string; guides: G[] }[] {
  const person = PERSON_SLUGS.map((s) => guides.find((g) => g.slug === s)).filter((g): g is G => Boolean(g));
  const occasion = guides.filter((g) => !PERSON_SLUGS.includes(g.slug));
  return [
    { title: "Personalised miniature gifts by person", guides: person },
    { title: "3D miniature gifts by occasion", guides: occasion },
  ].filter((g) => g.guides.length > 0);
}

export type GiftsHubFacts = { brand: string; city: string; products: Item[]; window: { minDays: number; maxDays: number } | null };

/** Questions buyers ask before choosing a gift, answered from the catalog and the delivery settings. */
export function giftsHubFaqs(f: GiftsHubFacts): { question: string; answer: string }[] {
  const { person, pet } = entryPrices(f.products);
  const couple = startOf(f.products, "couple-figurine");
  const small = accessoryFrom(f.products);
  const prices = [
    person && `a figure of one person starts at ${formatInr(person)}`,
    couple && `a couple at ${formatInr(couple)}`,
    pet && `a pet at ${formatInr(pet)}`,
  ].filter(Boolean) as string[];
  const list = prices.length > 1 ? `${prices.slice(0, -1).join(", ")} and ${prices[prices.length - 1]}` : (prices[0] ?? "");
  return [
    {
      question: "How much does a personalised 3D miniature gift cost?",
      answer: `${list ? `${list[0].toUpperCase()}${list.slice(1)}. ` : ""}${small ? `Small gifts such as photo keychains start at ${formatInr(small)}. ` : ""}The price includes the design preview, a free name base on every figure and delivery anywhere in India.`,
    },
    {
      question: "How long does a customised miniature gift take?",
      answer: f.window
        ? `Your order is delivered within ${f.window.minDays}–${f.window.maxDays} days in total, often sooner. For festivals with a fixed date, the guide shows the last safe day to order, and you can add the date you need it by at checkout.`
        : "Each piece is made to order. For festivals with a fixed date, the guide shows the last safe day to order, and you can add the date you need it by at checkout.",
    },
    {
      question: "Which photo do I need?",
      answer: "One clear photo with the face easy to see. Phone photos and old photos are fine, and for a couple or a family you can send one photo together or one of each person.",
    },
    {
      question: "Can you deliver the gift to another city?",
      answer: `Yes. ${f.brand} prints in ${f.city} and delivers free to any address in India, so the gift can go straight to their home. Add the date you need it by at checkout and we'll confirm on WhatsApp.`,
    },
    {
      question: "Is a 3D miniature painted?",
      answer: "No. It is 3D printed in multi-colour PLA+ filament, so the colour is in the material itself: it's washable and won't peel off like hand painting. Fine layer lines are natural to the process.",
    },
  ];
}

function startOf(products: Item[], id: string): number | null {
  const prices = (products.find((p) => p.id === id)?.sizes ?? []).map((s) => s.priceInr).filter((n): n is number => typeof n === "number" && n > 0);
  return prices.length ? Math.min(...prices) : null;
}
