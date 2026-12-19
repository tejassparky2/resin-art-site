import type { PriceList, Product } from "@/lib/site-types";
import { DEFAULT_PRICE_LIST, entryPrices, figurineRange, startingPrice } from "@/lib/site-types";
import { personVehicleFacts } from "@/lib/landing-meta";
import { formatInr, withInches } from "@/lib/utils";

/**
 * Yours3D: one stand-alone answer near the top of each guide page (owner: "do C",
 * 2 Dec 2026). AI answers quote a block like this whole, so each one names the
 * brand, city and prices itself and runs about 130–170 words. Every number comes
 * from the live catalog and delivery settings; every other claim is an
 * owner-confirmed fact (docs/ai-context/memory/yours3d-product-facts.md). Don't
 * add care details, a bobble mechanism or a price for big sizes.
 */
type Item = Pick<Product, "id" | "name" | "sizes">;
export type AnswerFacts = {
  brand: string;
  city: string;
  products: Item[];
  window: { minDays: number; maxDays: number } | null;
};
export type Answer = { question: string; answer: string };

const from = (products: Item[], id: string) => {
  const p = products.find((x) => x.id === id);
  return p ? startingPrice(p) : null;
};

/** "13 cm (5.1 in), 15 cm (5.9 in) and 18 cm (7.1 in)" from the solo figurine's priced sizes. */
function sizeList(products: Item[]): string | null {
  const solo = products.find((p) => p.id === "solo-figurine");
  const labels = (solo?.sizes ?? []).filter((s) => s.priceInr).map((s) => withInches(s.label.replace(/^[^·]*·\s*/, "")));
  if (labels.length === 0) return null;
  return labels.length === 1 ? labels[0] : `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
}

const delivery = (w: AnswerFacts["window"]) =>
  w ? `free delivery anywhere in India, typically in ${w.minDays}–${w.maxDays} days and often sooner` : "free delivery anywhere in India";

const colour = (city: string) =>
  `Every piece is FDM 3D printed in multi-colour PLA+ filament in ${city}, so the colour is in the material itself: it's washable and won't peel off like hand painting.`;

const previewFirst = "You see a free design preview before you pay anything, and printing starts only after you approve the design and pay in full.";

const bigSizes = "Pieces up to 15 inches (about 38 cm) are made on request, priced per design.";

function people(f: AnswerFacts): string {
  const solo = from(f.products, "solo-figurine");
  const couple = from(f.products, "couple-figurine");
  const family = from(f.products, "family-figurine");
  const { pet } = entryPrices(f.products);
  const parts = [
    solo && `a single figure starts at ${formatInr(solo)}`,
    couple && `a couple at ${formatInr(couple)}`,
    family && `a family at ${formatInr(family)}`,
    pet && `a pet on its own at ${formatInr(pet)}`,
  ].filter(Boolean) as string[];
  if (parts.length === 0) return "";
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  return `${list[0].toUpperCase()}${list.slice(1)}.`;
}

const sizes = (f: AnswerFacts) => {
  const s = sizeList(f.products);
  return s ? `Figure sizes are ${s} tall, and every figure stands on a free 3–4 cm black base with a name or message.` : "Every figure stands on a free 3–4 cm black base with a name or message.";
};

const join = (parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

/** /3d-miniature-price-in-india */
export function priceAnswer(f: AnswerFacts): Answer {
  const range = figurineRange(f.products);
  return {
    question: "How much does a 3D miniature cost in India?",
    answer: join([
      range
        ? `At ${f.brand}, a custom 3D miniature made from your photo costs ${formatInr(range.min)} to ${formatInr(range.max)} by product and size.`
        : `At ${f.brand}, the price of a custom 3D miniature made from your photo depends on the product and the size.`,
      people(f),
      sizes(f),
      `The price includes the design, changes until you're happy, photos of the finished piece and ${delivery(f.window)}.`,
      previewFirst,
      colour(f.city),
      bigSizes,
    ]),
  };
}

/** /3d-miniature-from-photo */
export function fromPhotoAnswer(f: AnswerFacts): Answer {
  return {
    question: "How do you order a 3D miniature from a photo in India?",
    answer: join([
      `Send ${f.brand} a clear photo with faces visible. You can use a phone photo, or an older photo for a memorial piece.`,
      "You can ask for changes to the outfit, colours, pose or expression in the design studio.",
      previewFirst,
      colour(f.city),
      sizes(f),
      people(f),
      `You get photos of the finished piece before it ships, then ${delivery(f.window)}.`,
    ]),
  };
}

/** /3d-miniature-comparison (market figures: the page's own sourced table, checked 2 Dec 2026) */
export function comparisonAnswer(f: AnswerFacts): Answer {
  const solo = from(f.products, "solo-figurine");
  return {
    question: "Which is better: a 3D printed, hand-painted or marketplace miniature?",
    answer: join([
      "It depends on what matters most to you.",
      "Hand-painted studios in India often give a bigger figure for the money, about 20 cm (8 in) from ₹3,500, but the paint sits on the surface, delivery takes about 2–3 weeks, and many show the design only after you pay.",
      "Marketplace prints on Amazon.in cost about ₹700–₹3,000 and are mostly about 13 cm (5 in), usually without a design you approve first.",
      `A multi-colour 3D printed miniature from ${f.brand}${solo ? ` starts at ${formatInr(solo)}` : ""}: the colour is in the PLA+ filament itself, so it's washable and won't peel off like paint.`,
      `${previewFirst.replace("You see", "You also see")}`,
      `It's made in ${f.city} and comes with a free name base and ${delivery(f.window)}.`,
      "If you want to see the likeness before you pay, printed is the safer choice.",
    ]),
  };
}

/** /3d-miniature-bangalore (the shop's own city page) */
export function localAnswer(f: AnswerFacts & { cityName: string }): Answer {
  const range = figurineRange(f.products);
  return {
    question: `Where can I get a custom 3D miniature made in ${f.cityName}?`,
    answer: join([
      `${f.brand} designs and 3D prints custom miniatures from your photo in ${f.cityName}, and you order on this website or on WhatsApp.`,
      range ? `Prices run from ${formatInr(range.min)} to ${formatInr(range.max)} by product and size.` : null,
      people(f),
      previewFirst,
      colour(f.city),
      sizes(f),
      `Delivery is free to your door in ${f.cityName} and across India${f.window ? `, typically in ${f.window.minDays}–${f.window.maxDays} days and often sooner` : ""}.`,
      "Couples, families, pets and memorial pieces from old photos are all welcome.",
    ]),
  };
}

/** /custom-bobblehead */
export function bobbleheadAnswer(f: AnswerFacts): Answer {
  const solo = from(f.products, "solo-figurine");
  const couple = from(f.products, "couple-figurine");
  return {
    question: "Can I get a custom bobblehead made from my photo in India?",
    answer: join([
      `Yes. ${f.brand} makes bobblehead-style figurines from one clear photo: a big head that bobbles, a small body and a likeness you approve first.`,
      solo || couple
        ? `${solo ? `A single bobblehead starts at ${formatInr(solo)}` : ""}${solo && couple ? " and a couple" : couple ? "A couple bobblehead starts" : ""}${couple ? ` at ${formatInr(couple)}` : ""}.`
        : null,
      "Ask the design chat for the bobblehead look with a pose or a prop, such as a bat, a laptop or a guitar.",
      previewFirst,
      colour(f.city),
      sizes(f),
      `The price includes ${delivery(f.window)}.`,
    ]),
  };
}

/** /gifts (SEO + GEO plan, 7 Dec 2026: "3d miniature gifts", "personalised miniature gifts" landed on a page of cards) */
export function giftsAnswer(f: AnswerFacts): Answer {
  return {
    question: "What is a 3D miniature gift?",
    answer: join([
      `A 3D miniature gift is a small figure of a real person, couple, family or pet, personalised from their photo.`,
      `${f.brand} designs it from one clear photo and 3D prints it in ${f.city}.`,
      people(f),
      sizes(f),
      previewFirst,
      "It is printed in multi-colour PLA+ filament, so the colour is in the material itself: it's washable and won't peel off like hand painting.",
      `The price includes ${delivery(f.window)}, so you can send it straight to the person you're gifting.`,
    ]),
  };
}

/** /custom-anime-figurine */
export function animeAnswer(f: AnswerFacts): Answer {
  const solo = from(f.products, "solo-figurine");
  const couple = from(f.products, "couple-figurine");
  return {
    question: "Can I get a custom anime figurine of myself made from a photo in India?",
    answer: join([
      `Yes. ${f.brand} turns one clear photo into a custom anime-style figurine of yourself, your partner or a friend.`,
      solo || couple
        ? `${solo ? `A single figure starts at ${formatInr(solo)}` : ""}${solo && couple ? " and a couple" : couple ? "A couple figure starts" : ""}${couple ? ` at ${formatInr(couple)}` : ""}.`
        : null,
      "Ask the design chat for anime style, plus the hair, outfit, pose or a prop like a guitar, cricket bat or laptop.",
      previewFirst,
      colour(f.city),
      sizes(f),
      `The price includes ${delivery(f.window)}.`,
    ]),
  };
}

/** /3d-miniature-with-bike-or-car */
export function vehicleAnswer(f: AnswerFacts, pl: PriceList = DEFAULT_PRICE_LIST): Answer {
  const v = personVehicleFacts(pl);
  const first = v?.sizes[0];
  const last = v?.sizes[v.sizes.length - 1];
  return {
    question: "Can I get a custom 3D miniature of myself with my bike or car in India?",
    answer: join([
      `Yes. ${f.brand} turns your photo into a custom 3D miniature of one person standing beside or seated on their motorcycle, scooter or car.`,
      first && last
        ? `One person with a bike or car starts at ${formatInr(first.priceInr)} for ${withInches(first.label.replace(/^[^·]*·\s*/, ""))}, up to ${formatInr(last.priceInr)}.`
        : null,
      "Send a clear photo of the person and one or two clear angles of the bike or car so we can match the colour and shape.",
      previewFirst,
      colour(f.city),
      "Fine decals and thin spokes are simplified into solid printable shapes, and every figure includes a free 3–4 cm black name base.",
      `The price includes ${delivery(f.window)}.`,
    ]),
  };
}

/** Plain colour line for the New Year pages: the owner's words only (colours from the plastic, no paint). */
const plasticColour = (city: string) => `It is 3D printed in multi-colour PLA+ in ${city}, so the colours come from the plastic itself, with no paint.`;

const sizesLine = (f: AnswerFacts) => {
  const s = sizeList(f.products);
  return s ? `Sizes are ${s} tall.` : null;
};

/** /gym-fitness-figurine (New Year plan, 8 Dec 2026) */
export function gymAnswer(f: AnswerFacts): Answer {
  const solo = from(f.products, "solo-figurine");
  const couple = from(f.products, "couple-figurine");
  return {
    question: "Can I get a mini-me of myself in gym clothes made from a photo in India?",
    answer: join([
      `Yes. ${f.brand} turns one clear photo into a gym and fitness mini-me: you in your workout clothes, flexing, with a dumbbell, kettlebell or yoga mat.`,
      solo ? `It is priced as a solo figurine, from ${formatInr(solo)}${couple ? `, and two gym partners on one base are priced as a couple figurine, from ${formatInr(couple)}` : ""}.` : null,
      "Props, pose and the names in white on the free black base cost nothing extra.",
      "Sportswear patterns become solid colours, and brand logos on gym clothes are left out so it prints cleanly.",
      previewFirst,
      plasticColour(f.city),
      sizesLine(f),
      `The price includes ${delivery(f.window)}.`,
    ]),
  };
}

/** /travel-figurine (New Year plan, 8 Dec 2026) */
export function travelAnswer(f: AnswerFacts): Answer {
  const solo = from(f.products, "solo-figurine");
  const couple = from(f.products, "couple-figurine");
  const prices = [couple && `a couple starts at ${formatInr(couple)}`, solo && `one person at ${formatInr(solo)}`].filter(Boolean) as string[];
  const priceLine = prices.length ? prices.join(" and ") : null;
  return {
    question: "Can I get a 3D figurine made from our trip or honeymoon photo in India?",
    answer: join([
      `Yes. ${f.brand} turns a trip, holiday or honeymoon photo into a 3D printed figurine of a couple, a solo traveller or a family, with a suitcase, backpack or sunglasses and a small beach or mountain backdrop.`,
      priceLine ? `${priceLine[0].toUpperCase()}${priceLine.slice(1)}.` : null,
      "Props, pose and base text are free, and the free black base carries your names in white.",
      "A matching name keychain can go on your suitcase as a luggage tag.",
      previewFirst,
      plasticColour(f.city),
      sizesLine(f),
      `The price includes ${delivery(f.window)}.`,
    ]),
  };
}

/** /3d-miniature-price-calculator */
export function calculatorAnswer(f: AnswerFacts, pl: PriceList = DEFAULT_PRICE_LIST): Answer {
  return {
    question: "How do I calculate the price and delivery date for a custom 3D miniature in India?",
    answer: join([
      `Use ${f.brand}'s live calculator to check the exact price and delivery date for a solo figure, couple, family, pet, bike miniature or team order.`,
      people(f),
      `One person with a pet starts at ${formatInr(pl.personPlusBase)}, one person with a bike or car at ${formatInr(pl.personVehicleBase)}, and team orders of ${pl.corporateMinQty} or more are ${formatInr(pl.corporateEach)} each.`,
      previewFirst,
      colour(f.city),
      `Every figurine includes a free 3–4 cm black name base and ${delivery(f.window)}.`,
    ]),
  };
}

/** Words in an answer, for the 130–170 word check. */
export const wordCount = (s: string) => s.split(/\s+/).filter(Boolean).length;
