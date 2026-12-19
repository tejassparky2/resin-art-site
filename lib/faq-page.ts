import type { Product } from "@/lib/site-types";
import { coupleFaqs } from "@/lib/couple-page";
import { deliveryIndiaFaq } from "@/lib/delivery-india";
import { giftsHubFaqs } from "@/lib/gifts-hub";
import { formatInr, withInches } from "@/lib/utils";

/**
 * The /faq page (19 Dec 2026): every buyer question in one place, grouped by
 * topic. Answers reuse the site's own generators and stated policies, so the
 * page never says anything the product and policy pages don't.
 */

type Q = { question: string; answer: string };
export type FaqSection = { id: string; title: string; faqs: Q[] };

export type FaqPageFacts = {
  brand: string;
  city: string;
  products: Pick<Product, "id" | "name" | "sizes">[];
  window: { minDays: number; maxDays: number } | null;
  ownerFaqs: Q[];
};

const find = (qs: Q[], start: string) => qs.find((q) => q.question.startsWith(start));
const keep = (qs: (Q | undefined | null | false)[]): Q[] => qs.filter((q): q is Q => Boolean(q));

/** "Small · 13 cm (5.1 in) at ₹3,499, ..." for one product, priced sizes only. */
function sizeLine(p: Pick<Product, "sizes"> | undefined): string | null {
  const rows = (p?.sizes ?? []).filter((s) => typeof s.priceInr === "number" && s.priceInr > 0);
  if (!rows.length) return null;
  const parts = rows.map((s) => `${withInches(s.label)} at ${formatInr(s.priceInr as number)}`);
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

export function faqSections(f: FaqPageFacts): FaqSection[] {
  const hub = giftsHubFaqs({ brand: f.brand, city: f.city, products: f.products, window: f.window });
  const couple = f.products.find((p) => p.id === "couple-figurine");
  const coupleQs = couple ? coupleFaqs({ brand: f.brand, city: f.city, product: couple, window: f.window }) : [];
  const solo = sizeLine(f.products.find((p) => p.id === "solo-figurine"));
  const coupleSizes = sizeLine(couple);
  const deliveryQ = f.window ? deliveryIndiaFaq({ brand: f.brand, city: f.city, window: f.window }) : null;

  return [
    {
      id: "ordering",
      title: "Ordering and the design preview",
      faqs: keep([
        ...f.ownerFaqs,
        find(hub, "Which photo do I need?"),
        {
          question: "How many changes can I ask for?",
          answer: "As many as you need. Changes to the design are free and unlimited until you approve it, and we print only after you approve.",
        },
        find(coupleQs, "Can we choose or change the pose?"),
        find(coupleQs, "Can we be in different outfits"),
      ]),
    },
    {
      id: "price",
      title: "Price and sizes",
      faqs: keep([
        find(hub, "How much does a personalised 3D miniature gift cost?"),
        solo ? {
          question: "What sizes are there, in cm and inches?",
          answer: `A figure of one person comes in ${solo}.${coupleSizes ? ` A couple comes in ${coupleSizes}.` : ""} The bigger sizes leave more room for faces and outfit details. Every price includes the name base and delivery anywhere in India.`,
        } : null,
        find(coupleQs, "What goes on the base"),
      ]),
    },
    {
      id: "payment",
      title: "Payment",
      faqs: [
        {
          question: "When do I pay?",
          answer: "The design preview is free. You pay in full once you're happy with the design, and printing starts only after that.",
        },
        {
          question: "How can I pay? Is cash on delivery available?",
          answer:
            "You pay online through Cashfree: UPI, cards, net banking or wallets. Each piece is made only for you, so we don't offer cash on delivery. You see and approve the design before you pay anything.",
        },
      ],
    },
    {
      id: "delivery",
      title: "Delivery",
      faqs: keep([
        find(hub, "How long does a customised miniature gift take?"),
        deliveryQ,
        find(hub, "Can you deliver the gift to another city?"),
        {
          question: "What if it arrives damaged?",
          answer: "We reprint it free. Send us an unboxing photo within 48 hours of delivery.",
        },
      ]),
    },
    {
      id: "material",
      title: "Material and finish",
      faqs: keep([find(hub, "Is a 3D miniature painted?")]),
    },
  ].filter((s) => s.faqs.length > 0);
}
