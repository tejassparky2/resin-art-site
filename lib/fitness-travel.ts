import { corporatePrice } from "@/lib/bulk-pages";
import { bulkTimingLine } from "@/lib/bulk-timing";
import { bobbleheadPriceRows, keychainFacts } from "@/lib/landing-meta";
import { startingPrice, type PriceList, type Product } from "@/lib/site-types";
import { formatInr, withInches } from "@/lib/utils";

/**
 * Words for the gym and fitness mini-me page (/gym-fitness-figurine) and the
 * travel and holiday figurine page (/travel-figurine): New Year plan, part A,
 * owner approved 8 Dec 2026. Yours3D only.
 *
 * Facts only (owner's list): multi-colour 3D print in PLA+ with the colours
 * from the plastic and no paint; a free design preview approved before paying;
 * printing after full payment; a free black base with names in white; free
 * delivery anywhere in India in the delivery settings' window; 40+ piece bulk
 * orders about 18–20 days after approval; free props, pose and base text;
 * sizes 13/15/18/20 cm. Every price comes from the live catalog or the
 * owner's price list passed in, never typed here. No brands, gym chains,
 * characters or studios are named, and the business is never called "online".
 */
type CatalogItem = Pick<Product, "id" | "name" | "sizes">;
type Window = { minDays: number; maxDays: number } | null;

export type LandingFacts = {
  brand: string;
  city: string;
  products: CatalogItem[];
  priceList: PriceList;
  window: Window;
};

export type Faq = { question: string; answer: string };
export type Card = { title: string; text: string };

export type LandingContent = {
  summary: string;
  steps: Card[];
  ideas: Card[];
  note: Card;
  includes: string[];
  faqs: Faq[];
};

const priceOf = (products: CatalogItem[], id: string): number | null => {
  const p = products.find((x) => x.id === id);
  return p ? startingPrice(p) : null;
};

/** "Delivered within 7–10 days of your order, often sooner." from the delivery settings. */
export function deliveredLine(window: Window): string {
  return window ? `Delivered within ${window.minDays}–${window.maxDays} days of your order, often sooner.` : "Made to order and delivered free anywhere in India.";
}

/** One row per size: the solo and couple prices from the catalog (13, 15, 18 and 20 cm when listed). */
export function figurineSizeRows(products: CatalogItem[]): { label: string; solo: number | null; couple: number | null }[] {
  return bobbleheadPriceRows(products);
}

/** "₹3,499 for 13 cm (5.1 in), ₹4,499 for 15 cm (5.9 in) …" for one column of the size rows. */
function pricesBySize(rows: ReturnType<typeof figurineSizeRows>, pick: "solo" | "couple"): string | null {
  const parts = rows.filter((r) => r[pick]).map((r) => `${formatInr(r[pick]!)} for ${withInches(r.label.replace(/^[^·]*·\s*/, ""))}`);
  return parts.length ? parts.join(", ") : null;
}

const SIZE_ADVICE =
  "Small (13 cm / 5.1 in) suits a desk. Standard (15 cm / 5.9 in), Large (18 cm / 7.1 in) or XL (20 cm / 7.9 in) leave more room for the face, the outfit and the props.";

const MATERIAL: Faq = {
  question: "Is it painted?",
  answer: "No. It's 3D printed in multi-colour PLA+, so the colours come from the plastic itself, with no paint.",
};

const deliveryFaq = (f: LandingFacts): Faq => ({
  question: "How long does delivery take?",
  answer: `${deliveredLine(f.window)} Printing starts after you approve the design and pay in full, and delivery is free to any address in India. Every piece is made in ${f.city}.`,
});

/* ------------------------------------------------------------------ */
/* /gym-fitness-figurine                                                */
/* ------------------------------------------------------------------ */

export function gymContent(f: LandingFacts): LandingContent {
  const solo = priceOf(f.products, "solo-figurine");
  const couple = priceOf(f.products, "couple-figurine");
  const rows = figurineSizeRows(f.products);
  const soloBySize = pricesBySize(rows, "solo");
  const faqs: (Faq | null)[] = [
    soloBySize
      ? {
          question: "How much does a gym mini-me figurine cost?",
          answer: `A gym mini-me of one person is priced as a solo figurine: ${soloBySize}. The dumbbell, kettlebell or yoga mat, the pose and the base text are free, and so is delivery anywhere in India.`,
        }
      : null,
    {
      question: "Can it be in my gym clothes?",
      answer:
        "Yes. Send a clear photo of your face, plus a gym photo if you have one, and tell the design chat what you train in: a tank top, a tee, shorts, joggers or leggings, in your own colours. Patterns become solid colours, and brand logos or printed words on the clothes are left out so it prints cleanly. You see it in the free preview before you pay.",
    },
    {
      question: "Can you make a before and after pair?",
      answer: `Yes. It's two figurines: one made from an older photo and one from a recent photo, each priced as a solo figurine${solo ? ` (from ${formatInr(solo)})` : ""} and each on its own free black base. Pick the same size for both so they stand well side by side, with "Before" and "After" or your names on the bases.`,
    },
    {
      question: "Is it a good New Year resolution gift?",
      answer:
        "Yes: a mini-me in their gym gear, with a line like \"Day 1\" or \"Stronger every day\" on the base, can sit on their desk or the gym shelf. For delivery before 1 January, the New Year gift guide shows the last safe day to order, worked out from our production and courier times.",
    },
    {
      question: "Can I order one for my trainer or gym partner?",
      answer: `Yes. A mini-me of your trainer with their name on the base makes a thank-you gift, and two gym partners can share one base as a couple figurine${couple ? ` (from ${formatInr(couple)})` : ""}. We deliver it free to their address anywhere in India.`,
    },
    {
      question: "Do you take bulk orders for gyms and trainers?",
      answer: `Yes. A gym, fitness studio or trainer can order a mini-me of each member, coach or client, from one photo per person, at ${corporatePrice(f.priceList)}. ${bulkTimingLine(f.window)} You approve every design in a free preview first.`,
    },
    { question: "Which size should I choose?", answer: SIZE_ADVICE },
    MATERIAL,
    deliveryFaq(f),
  ];
  return {
    summary: `${f.brand} turns your photo into a multi-colour 3D printed mini-me of you in your gym clothes, with a dumbbell, kettlebell or yoga mat, flexing or in your favourite workout pose.${solo ? ` One person starts at ${formatInr(solo)}.` : ""} You see a free design preview and approve it before you pay; the props, the pose and the name base are free, and delivery is free anywhere in India. Made in ${f.city}. ${deliveredLine(f.window)}`,
    steps: [
      { title: "Upload your photo", text: "One clear photo where your face is visible. A gym photo helps us match your outfit and pose, but any good photo works." },
      { title: "Say the pose and the props", text: "A biceps flex, a dumbbell curl, a squat with a kettlebell or a yoga pose on a mat: tell the design chat what you want." },
      { title: "Approve the free preview", text: "See your design in the studio, ask for changes to the colours, the outfit or the pose, and approve it before you pay." },
      { title: "Choose the size and base text", text: "Pick 13, 15, 18 or 20 cm and the words for the free black base, in white. Printing starts after full payment." },
      { title: "Printed and delivered across India", text: `Printed in multi-colour PLA+ in ${f.city} and delivered free to any address in India.` },
    ],
    ideas: [
      { title: "Flexing in the gym kit", text: "Your tank top or tee, shorts or joggers and trainers in your own colours, with a biceps flex or your favourite workout pose." },
      { title: "Dumbbell, kettlebell or yoga mat", text: "Props are free. They're made chunky and solid so they stay sturdy at miniature size; a gym bag works too." },
      { title: "New Year resolution gift", text: "For someone starting their fitness goals in the New Year: their mini-me in gym gear, with \"Day 1\" on the base." },
      { title: "Before and after pair", text: "Two figurines side by side: one from an older photo and one from today, each on its own base." },
      { title: "For a trainer or gym partner", text: "A thank-you mini-me of the trainer, or the two gym partners together on one base." },
      { title: "Bobblehead or statue look", text: "Ask for the bobblehead look (a big head and a small body) or a classic standing statue pose. The same photo works for both." },
    ],
    note: {
      title: "Gym clothes, logos and thin parts",
      text: "Multi-colour printing uses solid colours, so sportswear patterns become their main colour, and brand logos or printed words on gym clothes are left out. Thin straps and earphone wires become chunkier or are dropped, and dumbbells and kettlebells are made sturdy. You check everything in the free preview.",
    },
    includes: [
      "A custom design made from your photo, with a free preview you approve before paying",
      "A multi-colour 3D print in PLA+: the colours come from the plastic, with no paint",
      "Free props and pose: a dumbbell, kettlebell, yoga mat or gym bag",
      "A free black base with your name or a short line in white",
      "Free delivery to any address in India",
    ],
    faqs: faqs.filter((q): q is Faq => q !== null),
  };
}

/** The bulk section for gyms and trainers: the corporate price list and the owner's timing. */
export function gymBulkText(f: Pick<LandingFacts, "priceList" | "window">): string {
  return `A gym, a fitness studio or a personal trainer can order a mini-me of each member, coach or client: ${corporatePrice(f.priceList)}, from one photo per person, with a free preview of every design to approve first. ${bulkTimingLine(f.window)}`;
}

/* ------------------------------------------------------------------ */
/* /travel-figurine                                                     */
/* ------------------------------------------------------------------ */

export function travelContent(f: LandingFacts): LandingContent {
  const solo = priceOf(f.products, "solo-figurine");
  const couple = priceOf(f.products, "couple-figurine");
  const family = priceOf(f.products, "family-figurine");
  const keychain = keychainFacts(f.products, f.priceList).flatEach;
  const prices = [couple && `a couple starts at ${formatInr(couple)}`, solo && `one person at ${formatInr(solo)}`, family && `a family at ${formatInr(family)}`].filter(
    (p): p is string => Boolean(p),
  );
  const priceSentence = prices.length ? `${prices.length === 1 ? prices[0] : `${prices.slice(0, -1).join(", ")} and ${prices[prices.length - 1]}`}.` : null;
  const faqs: (Faq | null)[] = [
    priceSentence
      ? {
          question: "How much does a travel or honeymoon figurine cost?",
          answer: `It's priced like our other figurines: ${priceSentence} The suitcase, backpack, pose and base text are free, and so is delivery anywhere in India. The table on this page has every size.`,
        }
      : null,
    {
      question: "Can you make it from our holiday photo?",
      answer:
        "Yes. Upload the trip photo in the design studio. Faces need to be clear; if sunglasses or a cap hide a face, add one more photo where it shows. If you stood apart in the photo, or you have two separate photos, say the pose you want and you'll see it in the free preview.",
    },
    {
      question: "Can you add a suitcase, a backpack or the beach?",
      answer:
        "Yes, free, like every prop: a suitcase, a backpack, sunglasses or a hat, and a small beach or mountain backdrop. The scenery is kept small so it prints cleanly and the two of you stay the focus. You see everything in the free preview before you pay.",
    },
    {
      question: "Can I get a matching luggage tag?",
      answer: `Yes. A custom name or photo keychain hangs on a suitcase or backpack as a luggage tag${keychain ? `; a 2.5D keychain is ${formatInr(keychain)}` : ""}. You can order it with the figurine.`,
    },
    {
      question: "Is it a good honeymoon, anniversary or Valentine's gift?",
      answer:
        "Yes: it turns the trip you took together into a piece for the shelf, with your names in white on the free black base. For 14 February, the Valentine's gift guide shows the last safe day to order, worked out from our production and courier times.",
    },
    {
      question: "Which size suits a couple or a family?",
      answer:
        "Couples and families look best in Standard (15 cm / 5.9 in), Large (18 cm / 7.1 in) or XL (20 cm / 7.9 in), which leave more room for faces, outfits and the suitcase. Small (13 cm / 5.1 in) suits one person on a desk.",
    },
    MATERIAL,
    deliveryFaq(f),
  ];
  return {
    summary: `${f.brand} turns a trip or honeymoon photo into a multi-colour 3D printed figurine: the two of you, a solo traveller or the whole family, with a suitcase, backpack or sunglasses and a small beach or mountain backdrop.${priceSentence ? ` ${priceSentence[0].toUpperCase()}${priceSentence.slice(1)}` : ""} You see a free design preview and approve it before you pay; the props, the pose and the name base are free, and delivery is free anywhere in India. Made in ${f.city}. ${deliveredLine(f.window)}`,
    steps: [
      { title: "Upload the trip photo", text: "One photo of you together where the faces are clear, or a separate photo of each person." },
      { title: "Say the props and the place", text: "A suitcase, backpacks, sunglasses, and a small beach or mountain backdrop: tell the design chat what you want." },
      { title: "Approve the free preview", text: "See the design in the studio, ask for changes to the outfits, the pose or the colours, and approve it before you pay." },
      { title: "Choose the size and base text", text: "Pick 13, 15, 18 or 20 cm, and your names or the place for the free black base, in white. Printing starts after full payment." },
      { title: "Printed and delivered across India", text: `Printed in multi-colour PLA+ in ${f.city} and delivered free to any address in India.` },
    ],
    ideas: [
      { title: "Honeymoon couple", text: "The two of you from your honeymoon photo, in the outfits you wore, with your names and the place on the base." },
      { title: "First trip together", text: "Your first holiday as a couple, with a suitcase between you or backpacks on: a gift for an anniversary or Valentine's Day." },
      { title: "Family holiday", text: "Everyone from the family trip photo on one base, the children included, with the place and the year on the base." },
      { title: "Solo traveller", text: "A mini-me with a backpack and sunglasses, for the friend who is always on the road, or for yourself." },
      { title: "Beach or mountain", text: "A small beach or mountain backdrop, kept small so the figures stay the focus and it prints cleanly." },
      { title: "Matching luggage tag", text: `Add a name or photo keychain that hangs on the suitcase as a luggage tag${keychain ? ` (${formatInr(keychain)})` : ""}.` },
    ],
    note: {
      title: "How holiday clothes and scenery print",
      text: "Floral shirts and printed dresses become their main solid colour, and words or logos on clothes and bags are left out. A beach or a mountain is kept small and simple so it prints cleanly. You see it all in the free preview before you pay.",
    },
    includes: [
      "A custom design made from your trip photo, with a free preview you approve before paying",
      "A multi-colour 3D print in PLA+: the colours come from the plastic, with no paint",
      "Free props and pose: a suitcase, backpack, sunglasses or a small beach or mountain backdrop",
      "A free black base with your names in white",
      "Free delivery to any address in India",
    ],
    faqs: faqs.filter((q): q is Faq => q !== null),
  };
}
