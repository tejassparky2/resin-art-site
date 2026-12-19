import { REFUND_PERCENT } from "@/lib/order-status";
import { bulkRows } from "@/lib/bulk-pages";
import { BULK_LONG_MIN_QTY, bulkLongLine, bulkShipDays, bulkTimingLine } from "@/lib/bulk-timing";
import { DELIVERY_CITIES, homeCityLine, totalDaysLine } from "@/lib/delivery-india";
import { fitSentences } from "@/lib/meta-text";
import { OCCASIONS, occasionPlan, SEASONAL_SLUGS } from "@/lib/occasions";
import { formatDay } from "@/lib/delivery";
import { OTHER_SELLERS, otherSellerPriceRange, sellersCheckedLabel } from "@/lib/sellers-compared";
import { DEFAULT_PRICE_LIST, startingPrice, type PriceList, type Product } from "@/lib/site-types";
import { formatInr, withInches } from "@/lib/utils";

/**
 * Yours3D /guides: a hub and factual articles (compete plan, 7 Dec 2026; four
 * customer-question guides added 14 Dec 2026).
 * AI assistants quote "what does it cost / which option" guides, and we had none.
 *
 * Rules for everything written here:
 * - every price is read from the live catalog or the owner's price list passed
 *   in, and every delivery time from the delivery settings; nothing is typed;
 * - every other claim is an owner-confirmed fact
 *   (docs/ai-context/memory/yours3d-product-facts.md) or already on the site;
 * - no reviews, clients, years in business, order counts, per-city delivery
 *   days or GST invoice (the owner hasn't given them; the GSTIN is still to come);
 * - corporate and bulk timing and packaging are the owner's of 7 Dec 2026
 *   (lib/bulk-timing.ts): up to 39 figurines in the normal 7–10 days, 40 or more
 *   about 18–20 days to ship after all designs are approved; custom packaging
 *   with the company logo on request;
 * - facts about other sellers come only from lib/sellers-compared.ts.
 * Not shown on the Sparky3D Craft Co site (it redirects /guides).
 */
type Item = Pick<Product, "id" | "name" | "sizes">;
type Window = { minDays: number; maxDays: number } | null;

export type GuideFacts = {
  brand: string;
  city: string;
  products: Item[];
  priceList?: PriceList;
  window: Window;
  now?: Date;
};

export type GuideBlock =
  | { kind: "p"; text: string }
  | { kind: "list"; items: string[] }
  | { kind: "table"; caption: string; head: string[]; rows: string[][]; note?: string };

export type GuideSection = { id: string; title: string; blocks: GuideBlock[]; link?: { href: string; label: string } };

export type Guide = {
  slug: string;
  /** Short name for links, breadcrumbs and the hub. */
  name: string;
  h1: string;
  /** 43 characters at most: the layout adds the brand name. */
  metaTitle: string;
  description: string;
  /** One line for the hub card and llms.txt (no prices, no dates). */
  blurb: string;
  /** The 2–3 sentence answer at the top. */
  answer: { question: string; answer: string };
  sections: GuideSection[];
  faqs: { question: string; answer: string }[];
  /** Internal links to products and related pages. */
  links: { href: string; label: string }[];
  /** Catalog products the article is about (WebPage/Article markup). */
  about: string[];
  /** Product whose real print photos (lib/showcase.ts) are shown. */
  showcase: string;
  /** Day the article was first published, when later than GUIDES_PUBLISHED. */
  published?: string;
};

/** The day the guides were first published, and the path of the hub. */
export const GUIDES_PUBLISHED = "2026-12-07";
export const GUIDES_PATH = "/guides";
export const GUIDES_HUB_TITLE = "3D Miniature Guides: Prices, Photos, Gifts";
export const GUIDES_HUB_H1 = "3D miniature guides: prices, photos, finishes and gift dates";
export const GUIDES_HUB_DESCRIPTION = fitSentences([
  "Plain guides to custom 3D miniatures in India: what they cost, which size and style to choose, what you can change, what happens after you order, which photo to send, corporate orders and gift dates.",
]);

const p = (text: string): GuideBlock => ({ kind: "p", text });
const join = (parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");
const list = (parts: string[]) => (parts.length <= 1 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`);
const has = (f: GuideFacts, id: string) => f.products.some((x) => x.id === id);
const fromOf = (f: GuideFacts, id: string) => {
  const x = f.products.find((y) => y.id === id);
  return x ? startingPrice(x) : null;
};
const pl = (f: GuideFacts) => f.priceList ?? DEFAULT_PRICE_LIST;
const deliveryPhrase = (w: Window) => (w ? `free delivery anywhere in India in ${w.minDays}–${w.maxDays} days, often sooner` : "free delivery anywhere in India");
/** Product links that exist in the live catalog only. */
const productLinks = (f: GuideFacts, wanted: { id: string; label: string }[]) => wanted.filter((w) => has(f, w.id)).map((w) => ({ href: `/products/${w.id}`, label: w.label }));

const PREVIEW = "You see a free design preview before you pay anything, and printing starts only after you approve the design and pay in full.";
const FINISH = "Every piece is 3D printed in multi-colour PLA+ filament, so the colour is in the material itself and nothing is painted.";

/** Every priced size of the solo and couple figurines: [piece and size, price]. */
function catalogPriceRows(f: GuideFacts): string[][] {
  return bulkRows(f.products, ["solo-figurine", "couple-figurine"]).map((r) => [`${r.product}, ${r.size}`, formatInr(r.each)]);
}

/** Pieces priced from the owner's price list (smallest size), then the keychain from the catalog. */
function priceListRows(f: GuideFacts): string[][] {
  const l = pl(f);
  const keychain = fromOf(f, "custom-keychains");
  const pet = fromOf(f, "pet-figurine") ?? l.petBase;
  return [
    ["Family of 3, 13 cm (5.1 in)", formatInr(l.familyBase3)],
    ["Pet on its own, 13 cm (5.1 in)", formatInr(pet)],
    ["One person with a pet, 13 cm (5.1 in)", formatInr(l.personPlusBase)],
    ["One person with a bike or car, 13 cm (5.1 in)", formatInr(l.personVehicleBase)],
    ...(keychain ? [["Photo keychain (2.5D), also used as a bag tag", formatInr(keychain)]] : []),
  ];
}

/* ------------------------------------------------------------------ */
/* (a) How much does a custom 3D miniature cost in India               */
/* ------------------------------------------------------------------ */
function costGuide(f: GuideFacts): Guide {
  const l = pl(f);
  const solo = fromOf(f, "solo-figurine");
  const couple = fromOf(f, "couple-figurine");
  const checked = sellersCheckedLabel();
  const others = OTHER_SELLERS.map((s) => [`${s.name} (${s.madeIn})`, s.finish, s.startingPrice]);
  const market = otherSellerPriceRange();
  return {
    slug: "custom-3d-miniature-cost-india",
    name: "What a custom 3D miniature costs in India",
    h1: "How much does a custom 3D miniature cost in India?",
    metaTitle: "3D Miniature Cost in India: Price Guide",
    description: fitSentences([
      `What a custom 3D miniature (mini me, 3D statue) from a photo costs in India${solo ? `, from ${formatInr(solo)} for one person` : ""}.`,
      "What changes the price, and what other sellers list.",
    ]),
    blurb: "Prices for one person, a couple, a family and a pet, what changes the price, and what other sellers in India list.",
    answer: {
      question: "How much does a custom 3D miniature cost in India?",
      answer: join([
        solo
          ? `At ${f.brand}, a custom 3D miniature of one person made from a photo starts at ${formatInr(solo)}${couple ? `, a couple at ${formatInr(couple)}` : ""} and a family of 3 at ${formatInr(l.familyBase3)}.`
          : `At ${f.brand}, the price of a custom 3D miniature depends on who is in it and the size.`,
        `The price includes the design, a free preview, the name base and ${deliveryPhrase(f.window)}.`,
        market ? `Across the other sellers we checked on ${checked}, starting prices for one person run from ${formatInr(market.min)} to ${formatInr(market.max)}, depending on the finish.` : null,
      ]),
    },
    sections: [
      {
        id: "our-prices",
        title: `Prices at ${f.brand}`,
        blocks: [
          p("These prices are read from our live catalog and price list, so they are the same ones the cart and the design studio charge. A 3D miniature is also called a mini me, a 3D statue or a 3D figurine: it is the same piece."),
          ...(catalogPriceRows(f).length ? [{ kind: "table" as const, caption: "Single and couple 3D miniature prices by size", head: ["Piece and size", "Price"], rows: catalogPriceRows(f) }] : []),
          { kind: "table", caption: "Family, pet and other prices", head: ["Piece", "Starting price"], rows: priceListRows(f), note: "Every figurine price includes the free black name base and free delivery across India." },
        ],
        link: { href: "/3d-miniature-price-in-india", label: "Full price list: every product and size" },
      },
      {
        id: "what-changes-the-price",
        title: "What changes the price",
        blocks: [
          {
            kind: "list",
            items: [
              "How many people or pets are in it: each face and outfit is designed separately, and the piece gets wider.",
              `The size: each step up in height adds ${formatInr(l.familySizeStep)} on a family piece, and the catalog shows the price of every size for single and couple pieces.`,
              `Extra people: a family piece adds ${formatInr(l.familyExtraPerson)} for each person beyond 3.`,
              "Big objects: one person with a pet, a bike or a car is priced as its own piece.",
              "The pose, props such as a guitar, and the name or message on the base do not add to the price.",
            ],
          },
        ],
        link: { href: "/3d-miniature-price-calculator", label: "Work out your price and delivery date" },
      },
      {
        id: "other-sellers",
        title: "What other sellers in India list",
        blocks: [
          p(`These starting prices are as listed on each seller's own website on ${checked}, for one person. The finishes are different products, so compare like with like: a single-colour figure and a hand-painted one are not the same thing.`),
          { kind: "table", caption: "Starting prices listed by other sellers in India", head: ["Seller (made in)", "Finish", "Starting price"], rows: others, note: `Checked ${checked} on each seller's own site. Prices change; check the seller's site before you order.` },
        ],
        link: { href: "/3d-miniature-comparison", label: "Sellers in India compared: finish, preview and delivery" },
      },
      {
        id: "what-is-included",
        title: "What the price includes",
        blocks: [
          {
            kind: "list",
            items: [
              "The design from your photo, with a free preview and changes until you approve it.",
              "The multi-colour 3D print: the colour is in the PLA+ filament, with no paint.",
              "A free 3–4 cm black base with a name or message in white.",
              "Photos of the finished piece before it ships.",
              "Free delivery to any address in India.",
            ],
          },
        ],
      },
    ],
    faqs: [
      {
        question: "What is the cheapest custom 3D miniature of a person?",
        answer: solo
          ? `At ${f.brand} the lowest price for one person is ${formatInr(solo)}, in the smallest size, with the name base and delivery included.${market ? ` Other sellers we checked on ${checked} list starting prices from ${formatInr(market.min)}.` : ""} Compare the finish and the height as well as the price: a single-colour figure, a multi-colour print and a hand-painted figure are different products.`
          : "The smallest size is the lowest price. Compare the finish and the height as well as the price: a single-colour figure, a multi-colour print and a hand-painted figure are different products.",
      },
      {
        question: "Is delivery included in the price?",
        answer: `Yes. At ${f.brand} delivery is free to any address in India${f.window ? `, and a piece arrives in ${f.window.minDays}–${f.window.maxDays} days in total from order, often sooner` : ""}.`,
      },
      {
        question: "Do I pay before I see the design?",
        answer: PREVIEW,
      },
      {
        question: "How much is a 3D miniature for a team or a bulk order?",
        answer: `Corporate mini-me figurines are ${formatInr(l.corporateEach)} each for ${l.corporateMinQty} or more. Smaller orders are at the normal catalog prices.`,
      },
    ],
    links: [
      ...productLinks(f, [
        { id: "solo-figurine", label: "3D miniature of one person: sizes and prices" },
        { id: "couple-figurine", label: "Couple 3D miniature: sizes and prices" },
        { id: "custom-keychains", label: "Photo keychains and bag tags" },
      ]),
      { href: "/3d-miniature-price-in-india", label: "3D miniature price in India" },
      { href: "/corporate-gifts", label: "Corporate gifts" },
    ],
    about: ["solo-figurine", "couple-figurine"],
    showcase: "solo-figurine",
  };
}

/* ------------------------------------------------------------------ */
/* (b) Corporate mini-me figurines: cost per person, minimums, timeline */
/* ------------------------------------------------------------------ */
function corporateGuide(f: GuideFacts): Guide {
  const l = pl(f);
  const each = formatInr(l.corporateEach);
  const min = l.corporateMinQty;
  const solo = fromOf(f, "solo-figurine");
  const days = totalDaysLine(f.window);
  // Totals at the listed price, from the minimum up (plain multiplication of the price list figure).
  const quantities = [...new Set([min, 25, 50])].filter((q) => q >= min);
  return {
    slug: "corporate-mini-me-figurines-cost",
    name: "Corporate mini-me figurines: cost, minimum and timeline",
    h1: "Corporate mini-me figurines: cost per person, minimum order and timeline",
    metaTitle: "Corporate Mini-Me Figurines: Cost, Timeline",
    description: fitSentences([
      `Corporate mini-me figurines of your team cost ${each} each for ${min} or more.`,
      "Minimum order, timeline and packaging, for teams anywhere in India.",
    ]),
    blurb: "Cost per person, the minimum for the corporate price, how long an order takes and how to place one.",
    answer: {
      question: "How much do corporate mini-me figurines cost per person in India?",
      answer: join([
        `At ${f.brand}, a mini-me figurine of each team member costs ${each} per person for ${min} or more pieces, with the name base and delivery across India included.`,
        solo ? `Orders of fewer than ${min} are welcome at the normal catalog price, from ${formatInr(solo)} each.` : `Orders of fewer than ${min} are welcome at the normal catalog prices.`,
        days
          ? `Up to ${BULK_LONG_MIN_QTY - 1} figurines are delivered within ${days}, the same as one piece; for ${BULK_LONG_MIN_QTY} or more, allow about ${bulkShipDays()} to ship after all the designs are approved.`
          : bulkLongLine(),
      ]),
    },
    sections: [
      {
        id: "cost",
        title: "Cost per person",
        blocks: [
          p(`The corporate price is ${each} per figurine once the order has ${min} or more pieces. It comes from our price list, the same one the cart uses. Each figurine is designed from one photo of that person and printed in multiple colours.`),
          {
            kind: "table",
            caption: "Corporate mini-me figurine cost by team size",
            head: ["Team size", "Price per person", "Order total"],
            rows: quantities.map((q) => [`${q} people`, each, formatInr(q * l.corporateEach)]),
            note: "Totals are the listed price multiplied by the number of people. For a large team, ask for a quote on WhatsApp.",
          },
          p("Name plates, pen stands, trophies and mascots are quoted per piece once we know the design."),
        ],
        link: { href: "/corporate-gifts#quote", label: "Get a corporate quote" },
      },
      {
        id: "minimum",
        title: "Minimum order",
        blocks: [
          p(`The corporate price starts at ${min} pieces. There is no minimum to order: fewer than ${min} pieces are made at the normal catalog prices. ${min} different people count together, so every person can have their own figurine and the order still gets the corporate price.`),
          p("You can order one paid sample of the exact piece first, so your team can check the likeness and finish before you confirm the full quantity."),
        ],
      },
      {
        id: "timeline",
        title: "Timeline",
        blocks: [
          {
            kind: "list",
            items: [
              "Send what you need, how many and the date. You get a per-piece quote and a delivery date within one working day.",
              "Share one clear, front-facing photo per person, with names and base text in a simple list.",
              "We design each piece and send previews. Changes are free until you approve.",
              `We print every piece in multiple colours in ${f.city}, photograph them, and send the order by courier to your office anywhere in India.`,
            ],
          },
          p(`${bulkTimingLine(f.window)} Share the photos and names early, and we confirm the date with your quote.`),
        ],
      },
      {
        id: "how-to-order",
        title: "How to order",
        blocks: [
          p(`For ${min} to 20 people, add each person to the cart: the corporate price applies by itself once there are ${min} pieces of the same size. For more than 20 people, use the form on the corporate gifts page or WhatsApp, and we send one payment link for the whole order.`),
        ],
        link: { href: "/bulk-3d-miniatures", label: "Bulk 3D miniatures for groups, clubs and batches" },
      },
      {
        id: "packaging",
        title: "Packaging and your logo",
        blocks: [p("Custom packaging is available on request, including your company's logo on the gift box or a card. The logo can also go on the base. Tell us what you have in mind when you ask for a quote.")],
      },
    ],
    faqs: [
      {
        question: "What is the minimum order for the corporate price?",
        answer: `${min} pieces. Corporate mini-me figurines are ${each} each for ${min} or more; smaller orders are welcome at the normal catalog prices.`,
      },
      {
        question: "How long does a corporate order take?",
        answer: `${bulkTimingLine(f.window)} Share the photos and names early and we confirm the date with your quote.`,
      },
      {
        question: "Can we see a sample before the full order?",
        answer: "Yes. You can order one paid sample of the exact piece, such as one team member's mini-me, before you confirm the full quantity.",
      },
      {
        question: "Can you add our company logo?",
        answer: "Yes, on the base, and on the gift box or a card. Very fine logo details are simplified so they print cleanly, and you see the result in the preview before we print.",
      },
      {
        question: "Can you do custom packaging?",
        answer: "Yes. Custom packaging is available on request, including your company's logo on the gift box or a card.",
      },
      {
        question: "Can the figurines go to different cities?",
        // Delivery to many addresses in one order is not confirmed by the owner (lib/bulk-pages.ts): one address, ask for more.
        answer: `We deliver free to any address in India, including ${list([...DELIVERY_CITIES.slice(0, 6)])}. The whole order goes to one office; if the pieces need to go to different addresses, ask us on WhatsApp before you order.`,
      },
      {
        // The business is GST-registered but the GSTIN is not in the settings yet (owner, 7 Dec 2026): state the listed
        // price only and never a GST invoice. TODO once the GSTIN is in Admin → Settings: add the invoice line.
        question: "Are the prices final, or is anything added?",
        answer: `The prices are as listed on this page: ${each} per figurine for ${min} or more, with the name base and delivery included, and nothing is added at checkout. For billing details, ask the team on WhatsApp before you order.`,
      },
    ],
    links: [
      { href: "/corporate-gifts", label: "Corporate gifts: mini-me figurines of your team" },
      { href: "/employee-award-mementos", label: "Employee award mementos" },
      { href: "/bulk-3d-miniatures", label: "Bulk 3D miniatures" },
      ...productLinks(f, [{ id: "solo-figurine", label: "Single figurine sizes and prices" }]),
    ],
    about: ["solo-figurine"],
    showcase: "custom-model",
  };
}

/* ------------------------------------------------------------------ */
/* (c) How to choose the right photo                                   */
/* ------------------------------------------------------------------ */
function photoGuide(f: GuideFacts): Guide {
  return {
    slug: "best-photo-for-3d-miniature",
    name: "How to choose the right photo",
    h1: "How to choose the right photo for a 3D miniature",
    metaTitle: "Best Photo for a 3D Miniature: Photo Guide",
    description: fitSentences([
      "Which photo works best for a custom 3D miniature: a clear face in even light.",
      "Tips for couples, families, pets and old photos, with a free preview first.",
    ]),
    blurb: "What makes a photo work, for one person, couples, groups, pets and old printed photos.",
    answer: {
      question: "What photo works best for a custom 3D miniature?",
      answer: join([
        "The best photo shows the face clearly and in focus, in good even light, with no sunglasses and the head not turned far away.",
        "A phone photo is enough, and an old printed photo photographed on a phone works too.",
        `At ${f.brand} you see a free design preview made from your photo before you pay, so you can judge the likeness first.`,
      ]),
    },
    sections: [
      {
        id: "checklist",
        title: "The photo checklist",
        blocks: [
          {
            kind: "table",
            caption: "What makes a photo work for a 3D miniature",
            head: ["Check", "Works well", "Harder to work from"],
            rows: [
              ["Face", "Clearly visible and in focus", "Sunglasses, a mask, or the head turned far away"],
              ["Light", "Even light, such as daylight near a window", "Strong shadows across the face"],
              ["Face size", "The face is not too small in the frame", "A group shot where each face is tiny"],
              ["Body", "A full-length photo for a full-body figure", "A close-up only (we then design the body and outfit with you)"],
              ["Outfit", "A photo that shows the outfit you want", "Fine patterns: they become solid colours"],
            ],
          },
        ],
      },
      {
        id: "couples-groups",
        title: "Couples, families and groups",
        blocks: [
          p("One photo together keeps your natural pose. Separate photos work too: we design the pose and show it in the free preview. For a team or a group order, send one clear photo of each person, facing the camera, with nothing covering the face."),
        ],
        link: has(f, "couple-figurine") ? { href: "/products/couple-figurine", label: "Couple 3D miniature: sizes and prices" } : undefined,
      },
      {
        id: "pets",
        title: "Pets",
        blocks: [p("Send two or three angles: the front, one side and one photo of the whole body, clear and well lit. Show the markings, such as patches, spots and the colour of the ears, paws and tail; we keep them as solid colour areas. If your pet wears a collar or bandana and you want it on the figure, send a photo that shows it.")],
        link: { href: "/gifts/pet-miniature", label: "Pet miniature guide" },
      },
      {
        id: "old-photos",
        title: "Old photos and memorial pieces",
        blocks: [p("An older photo can be used for a memorial piece. Photograph the printed photo on your phone in good light, without glare. If the face is small or faded, send it anyway: the free preview shows what we can make from it.")],
      },
      {
        id: "what-changes",
        title: "What you can change after sending the photo",
        blocks: [
          p("The photo is where the design starts. In the design chat you can ask for a different outfit, colours, pose or expression, and add a prop such as a guitar or a cricket bat. Very thin details such as chains, straps and wisps of hair are made thicker or left out so nothing snaps, and patterned fabric becomes solid colour."),
        ],
        link: { href: "/studio", label: "Upload a photo and see a free preview" },
      },
    ],
    faqs: [
      { question: "Is a phone photo good enough?", answer: "Yes. A clear phone photo with the face in focus and good light is all we need." },
      { question: "Can you use an old printed photo?", answer: "Yes. Photograph the printed photo on your phone in good light. You see a free preview first, so you can judge the likeness before you pay." },
      { question: "Do you need a full-body photo?", answer: "It helps for a full-body figure. If you only have a close-up, we design the body and outfit with you and show it in the preview." },
      { question: "Can we send separate photos for a couple?", answer: "Yes. One photo together keeps your pose; with two separate photos we design the pose and you approve it in the preview." },
      { question: "What if the photo is not good enough?", answer: "You see the free preview before paying. If the likeness is not right, send a different photo or ask for changes; nothing is printed until you approve the design." },
    ],
    links: [
      { href: "/3d-miniature-from-photo", label: "How a 3D miniature is made from a photo" },
      ...productLinks(f, [
        { id: "solo-figurine", label: "3D miniature of one person" },
        { id: "couple-figurine", label: "Couple 3D miniature" },
      ]),
      { href: "/studio", label: "Free design preview" },
    ],
    about: ["solo-figurine", "couple-figurine"],
    showcase: "solo-figurine",
  };
}

/* ------------------------------------------------------------------ */
/* (d) Printed vs hand-painted vs resin                                */
/* ------------------------------------------------------------------ */
function finishGuide(f: GuideFacts): Guide {
  const solo = fromOf(f, "solo-figurine");
  const days = totalDaysLine(f.window);
  const checked = sellersCheckedLabel();
  return {
    slug: "3d-printed-vs-hand-painted-vs-resin",
    name: "Printed vs hand-painted vs resin",
    h1: "3D printed vs hand-painted vs resin miniatures: honest pros and cons",
    metaTitle: "Printed vs Hand-Painted vs Resin Miniatures",
    description: fitSentences([
      "Multi-colour 3D printed, hand-painted or resin miniature from a photo?",
      "Honest pros and cons of each finish, and who each one suits.",
    ]),
    blurb: "The pros and cons of a multi-colour print, a hand-painted figure and resin, including where the others are better.",
    answer: {
      question: "Is a 3D printed, hand-painted or resin miniature better?",
      answer: join([
        "They suit different buyers: a multi-colour 3D print has the colour inside the material, so it is washable and cannot peel, but it has solid colours and fine layer lines up close.",
        "A hand-painted or resin figure has a smoother surface and painted shading, but the paint sits on the surface.",
        `${f.brand} makes only multi-colour PLA+ prints, with no paint and no resin.`,
      ]),
    },
    sections: [
      {
        id: "side-by-side",
        title: "Side by side",
        blocks: [
          {
            kind: "table",
            caption: "Multi-colour 3D printed, hand-painted and resin miniatures compared",
            head: ["", "Multi-colour 3D print (PLA+)", "Hand-painted", "Resin"],
            rows: [
              ["How the colour gets on", "Printed in: the colour is in the filament", "Painted by hand on the surface", "Printed plain or in colour, by seller; often painted afterwards"],
              ["Surface up close", "Fine horizontal layer lines", "Depends on the base print; paint adds shading", "Smoother, with finer detail at small sizes"],
              ["Colours", "Solid colours, no shading; patterns become solid colour", "Shading and gradients are possible", "Depends on the paint or print process"],
              ["Wear", "Washable; the colour cannot peel", "Paint can wear or scuff over time", "Painted resin: the paint can wear or scuff"],
              ["Good to know", "Very thin details are thickened so nothing snaps", "Each piece varies with the painter", "A different product from an FDM print: ask the seller how it is finished"],
            ],
          },
        ],
      },
      {
        id: "printed",
        title: "Multi-colour 3D printed: pros and cons",
        blocks: [
          {
            kind: "list",
            items: [
              "Pro: the colour is in the PLA+ filament itself, so it is washable and won't peel off like hand painting can.",
              "Pro: what you approve in the preview is what gets printed; there is no separate painting step.",
              "Con: fine horizontal layer lines are visible when you look closely. From arm's length the figure reads as smooth, solid colour.",
              "Con: colours are solid. There is no painted shading, and patterned fabric becomes a solid colour.",
            ],
          },
          p(join([`This is the only finish ${f.brand} makes.`, solo ? `One person starts at ${formatInr(solo)}, with the name base and delivery included.` : null, days ? `Delivery takes ${days}.` : null])),
        ],
        link: has(f, "solo-figurine") ? { href: "/products/solo-figurine", label: "3D miniature of one person: sizes and prices" } : undefined,
      },
      {
        id: "hand-painted",
        title: "Hand-painted: pros and cons",
        blocks: [
          {
            kind: "list",
            items: [
              "Pro: painted shading on the face and clothes, which a solid-colour print does not have.",
              "Pro: a paint-it-yourself kit is an activity as well as a gift, if you enjoy painting.",
              "Con: the paint sits on the surface, so it can wear or scuff over time.",
              "Con: painting is a second step after printing, so check the seller's stated delivery time.",
            ],
          },
          p(`We don't make hand-painted figures. Sellers that state a hand-painted or paint-it-yourself finish on their own sites (${checked}) include My Miniature and Bombay Print Lab.`),
        ],
      },
      {
        id: "resin",
        title: "Resin: pros and cons",
        blocks: [
          {
            kind: "list",
            items: [
              "Pro: a smoother surface and finer detail at very small sizes.",
              "Pro: suits painted shading and full-colour processes.",
              "Con: plain resin has to be painted, by the seller or by you.",
              "Con: it is a different material from PLA+, so ask the seller about care.",
            ],
          },
          p(`We never print in resin. Sellers that state resin on their own sites (${checked}) include Huminity and Bombay Print Lab.`),
        ],
        link: { href: "/3d-miniature-comparison", label: "Sellers in India compared" },
      },
      {
        id: "which",
        title: "Which one should you pick?",
        blocks: [
          {
            kind: "list",
            items: [
              "Pick a multi-colour print if you want to approve the design before paying, solid colours that cannot peel, and a clear delivery window.",
              "Pick hand-painted if painted facial shading matters most to you.",
              "Pick resin if you want the smoothest surface or very fine detail at a small size.",
              "Pick a paint-it-yourself kit if the painting is part of the gift.",
            ],
          },
        ],
      },
    ],
    faqs: [
      { question: "Does a 3D printed miniature need painting?", answer: "A multi-colour print does not. The colours are printed in from coloured PLA+ filament, so there is no paint layer to peel or scuff." },
      { question: "Can you see layer lines on a 3D printed miniature?", answer: "Up close, yes: fine horizontal layer lines are part of FDM 3D printing. From arm's length the figure reads as smooth, solid colour." },
      { question: "Is resin better than PLA+ for a miniature?", answer: "Resin gives a smoother surface and finer detail at very small sizes, and is usually painted. PLA+ printed in multiple colours needs no paint, so the colour cannot peel. Which is better depends on whether you want painted shading or colour that is part of the material." },
      { question: `Does ${f.brand} make hand-painted or resin figures?`, answer: `No. ${f.brand} prints only in multi-colour PLA+ filament: no paint and no resin. ${PREVIEW}` },
    ],
    links: [
      { href: "/3d-miniature-comparison", label: "Printed vs hand-painted vs marketplace: full comparison" },
      { href: "/3d-miniature-from-photo", label: "How a 3D miniature is made" },
      ...productLinks(f, [
        { id: "solo-figurine", label: "3D miniature of one person" },
        { id: "couple-figurine", label: "Couple 3D miniature" },
      ]),
    ],
    about: ["solo-figurine", "couple-figurine"],
    showcase: "couple-figurine",
  };
}

/* ------------------------------------------------------------------ */
/* (e) Order-by dates for Christmas, New Year, Valentine's             */
/* ------------------------------------------------------------------ */
export type SeasonRow = { slug: string; name: string; href: string; date: Date; orderBy: Date; daysLeft: number };

/** Christmas, New Year and Valentine's: the next date and its order-by day, from the delivery settings (lib/occasions.ts). */
export function seasonRows(window: Window, now = new Date()): SeasonRow[] {
  if (!window) return [];
  const w = { minDays: window.minDays, maxDays: window.maxDays, from: now, to: now };
  return SEASONAL_SLUGS.map((slug) => OCCASIONS.find((o) => o.slug === slug))
    .filter((o): o is NonNullable<typeof o> => Boolean(o))
    .map((o) => {
      const plan = occasionPlan(o, w, now);
      return { slug: o.slug, name: o.name, href: o.href, date: plan.date, orderBy: plan.orderBy, daysLeft: plan.daysLeft };
    })
    .sort((a, b) => a.date.getTime() - b.date.getTime());
}

const fullDay = (d: Date) => d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function seasonGuide(f: GuideFacts): Guide {
  const rows = seasonRows(f.window, f.now);
  const ahead = f.window ? f.window.maxDays + 2 : null;
  const open = rows.filter((r) => r.daysLeft >= 0);
  return {
    slug: "gift-order-by-dates",
    name: "Order-by dates: Christmas, New Year, Valentine's",
    h1: "Order-by dates for Christmas, New Year and Valentine's Day gifts",
    metaTitle: "Christmas, New Year, Valentine Order Dates",
    description: fitSentences([
      "The last safe day to order a custom 3D miniature for Christmas, New Year and Valentine's Day.",
      "Worked out from our delivery time across India.",
    ]),
    blurb: "The last safe day to order for Christmas, New Year and Valentine's Day, and how the date is worked out.",
    answer: {
      question: "When should I order a custom 3D miniature for Christmas, New Year or Valentine's Day?",
      answer: join([
        ahead ? `Order at least ${ahead} days before the day you need it.` : "Order as early as you can, and check the date with us on WhatsApp.",
        open.length ? `The order-by dates right now: ${open.map((r) => `${r.name}, ${formatDay(r.orderBy)}`).join("; ")}.` : null,
        f.window ? `That covers our slowest delivery time anywhere in India (${f.window.maxDays} days in total from order), plus 2 days for you to approve the design.` : null,
      ]),
    },
    sections: [
      {
        id: "dates",
        title: "Order-by dates",
        blocks: rows.length
          ? [
              {
                kind: "table",
                caption: "Order-by dates for Christmas, New Year and Valentine's Day",
                head: ["Occasion", "Date", "Order by"],
                rows: rows.map((r) => [r.name, fullDay(r.date), r.daysLeft >= 0 ? fullDay(r.orderBy) : `${fullDay(r.orderBy)} (passed: ask us on WhatsApp)`]),
                note: "These dates are worked out again every day from our delivery settings, for delivery anywhere in India.",
              },
            ]
          : [p("Order as early as you can, and check the date with us on WhatsApp before you order.")],
      },
      {
        id: "how-worked-out",
        title: "How the date is worked out",
        blocks: [
          p(
            f.window
              ? `Delivery takes ${f.window.minDays}–${f.window.maxDays} days in total from order, including the design, printing and the courier. We count back the full ${f.window.maxDays} days from the occasion, then 2 more days for you to look at the preview and approve it. That is why the safe gap is ${ahead} days. Many orders arrive sooner, but the order-by date uses the slowest case.`
              : "The order-by date counts back our delivery time and 2 more days for you to approve the design.",
          ),
          ...(homeCityLine(f.city) ? [p(`${homeCityLine(f.city)} For every other city and town in India, use the dates in the table.`)] : []),
        ],
      },
      {
        id: "own-date",
        title: "A birthday, anniversary or wedding date",
        blocks: [
          p(
            ahead
              ? `The same rule works for your own date: order at least ${ahead} days before it. At checkout, add the date under "Need it by a date?" and we confirm on WhatsApp.`
              : "For your own date, add it at checkout and we confirm on WhatsApp.",
          ),
        ],
        link: { href: "/3d-miniature-price-calculator", label: "Check a delivery date in the calculator" },
      },
      {
        id: "passed",
        title: "If the order-by date has passed",
        blocks: [p("Message us on WhatsApp with the date you need it before you order. We tell you honestly whether it can be met; we don't promise a faster date on this page.")],
      },
    ],
    faqs: [
      {
        question: "How many days before should I order a custom 3D miniature?",
        answer: ahead ? `At least ${ahead} days before you need it: up to ${f.window!.maxDays} days for delivery anywhere in India and 2 days to approve the design.` : "Order as early as you can and check the date with us on WhatsApp.",
      },
      ...open.map((r) => ({
        question: `What is the last day to order for ${r.name}?`,
        answer: `Order by ${fullDay(r.orderBy)} for delivery before ${r.name} (${fullDay(r.date)}), anywhere in India. The date is worked out from our delivery time and can move if that changes.`,
      })),
      {
        question: "Is the order-by date the same for every city in India?",
        answer: join(["Yes. We use one delivery time for all of India, so the order-by date is the same wherever the gift is going.", homeCityLine(f.city)]),
      },
    ],
    links: [
      { href: "/gifts/christmas", label: "Christmas gift ideas" },
      { href: "/gifts/new-year", label: "New Year gift ideas" },
      { href: "/gifts/valentines", label: "Valentine's Day gift ideas" },
      ...productLinks(f, [
        { id: "couple-figurine", label: "Couple 3D miniature" },
        { id: "solo-figurine", label: "3D miniature of one person" },
        { id: "piggy-bank", label: "Name piggy bank (gullak)" },
      ]),
    ],
    about: ["couple-figurine", "solo-figurine"],
    showcase: "couple-figurine",
  };
}

/* ------------------------------------------------------------------ */
/* (f) Couple / anniversary gift ideas from a photo                    */
/* ------------------------------------------------------------------ */
function coupleGuide(f: GuideFacts): Guide {
  const couple = f.products.find((x) => x.id === "couple-figurine");
  const coupleFrom = couple ? startingPrice(couple) : null;
  const sizeRows = couple ? couple.sizes.filter((z) => z.priceInr).map((z) => [withInches(z.label), formatInr(z.priceInr!)]) : [];
  const keychain = fromOf(f, "custom-keychains");
  const ahead = f.window ? f.window.maxDays + 2 : null;
  return {
    slug: "couple-anniversary-gift-ideas",
    name: "Couple and anniversary gift ideas from a photo",
    h1: "Couple and anniversary gift ideas made from a photo",
    metaTitle: "Couple & Anniversary Gifts from a Photo",
    description: fitSentences([
      `Couple and anniversary gift ideas made from one photo: a couple 3D miniature${coupleFrom ? ` from ${formatInr(coupleFrom)}` : ""}, a cake topper, a keychain.`,
      "Free preview and free delivery in India.",
    ]),
    blurb: "Seven ideas from one photo of the two of you: the wedding look, the first trip, a cake topper, a keychain and more.",
    answer: {
      question: "What is a good couple or anniversary gift made from a photo?",
      answer: join([
        "A couple 3D miniature: a small statue of the two of you on one base, designed from a photo you love and 3D printed in colour.",
        coupleFrom ? `At ${f.brand} it starts at ${formatInr(coupleFrom)}, with your names or the date on the base and ${deliveryPhrase(f.window)}.` : `${f.brand} makes it with your names or the date on the base and ${deliveryPhrase(f.window)}.`,
        "You see a free preview and approve it before anything is printed.",
      ]),
    },
    sections: [
      {
        id: "ideas",
        title: "Seven ideas from one photo",
        blocks: [
          {
            kind: "list",
            items: [
              "Your wedding look: the two of you in your wedding outfits, even if the photo you send is casual. Tell us the outfits in the design chat.",
              "The first trip or the first photo together: we keep the pose from the photo.",
              "Everyday you: your usual casual outfits often make the most recognisable miniature.",
              "With your pet: if your dog or cat is part of your story, they can stand with you on the base.",
              "On the cake: the same couple figure works as a cake topper for an anniversary, engagement or wedding cake, and is kept afterwards.",
              "A different style: ask for a bobblehead look or an anime look from the same photo.",
              `Something small: a photo keychain of the two of you${keychain ? `, ${formatInr(keychain)}` : ""}, which also works as a bag tag.`,
            ],
          },
        ],
        link: { href: "/cake-topper", label: "Custom cake topper from your photo" },
      },
      ...(sizeRows.length
        ? [
            {
              id: "sizes",
              title: "Couple 3D miniature sizes and prices",
              blocks: [
                { kind: "table" as const, caption: "Couple 3D miniature sizes and prices", head: ["Size (height)", "Price for the couple"], rows: sizeRows, note: "Each price is for both people on one base, with the free name base and free delivery across India." },
                p("Couples look best in the larger sizes, where there is more room for both faces and outfits."),
              ],
              link: { href: "/products/couple-figurine", label: "Couple 3D miniature: order or see a free preview" },
            },
          ]
        : []),
      {
        id: "base",
        title: "What to write on the base",
        blocks: [
          p("The free 3–4 cm black base takes a short line in white, with an emoji in colour if you like. Ideas: your two names and the year you met, “Happy 5th Anniversary”, or the wedding date."),
        ],
      },
      {
        id: "when",
        title: "When to order",
        blocks: [
          p(
            ahead
              ? `Order at least ${ahead} days before the anniversary: delivery takes ${f.window!.minDays}–${f.window!.maxDays} days in total anywhere in India, and you need a couple of days to approve the design.`
              : "Order as early as you can and add the date at checkout.",
          ),
        ],
        link: { href: `${GUIDES_PATH}/gift-order-by-dates`, label: "Order-by dates for Christmas, New Year and Valentine's Day" },
      },
    ],
    faqs: [
      { question: "Can you make a couple miniature from one photo?", answer: "Yes. One clear photo of the two of you, with both faces visible, keeps your natural pose. Two separate photos also work: we design the pose and show it in the free preview." },
      { question: "Can we be in our wedding outfits if the photo is casual?", answer: "Yes. Tell us in the design chat which outfits you want. You see the change in the preview before anything is printed." },
      { question: "Can it be a surprise sent to another city?", answer: `Yes. Delivery is free to any address in India, so you can send it straight to your partner or to the couple you are gifting, in ${list([...DELIVERY_CITIES.slice(0, 4)])} or anywhere else.` },
      { question: "Is the couple miniature painted?", answer: `No. ${FINISH}` },
    ],
    links: [
      ...productLinks(f, [{ id: "couple-figurine", label: "Couple 3D miniature: sizes and prices" }]),
      { href: "/gifts/anniversary", label: "Anniversary gifts" },
      { href: "/gifts/for-couples", label: "Gifts for couples" },
      { href: "/gifts/valentines", label: "Valentine's Day gifts" },
      { href: "/custom-bobblehead", label: "Custom bobblehead" },
      ...productLinks(f, [{ id: "custom-keychains", label: "Photo keychains and bag tags" }]),
    ],
    about: ["couple-figurine"],
    showcase: "couple-figurine",
  };
}

/* ------------------------------------------------------------------ */
/* Customer-question guides (14 Dec 2026)                              */
/* ------------------------------------------------------------------ */
/*
 * Written from the questions customers actually type in the design chat
 * (sizes in cm, "is the head bobbling?", "can this be full length?", "can we
 * tweak this?", "is it genuine?", refunds), ahead of Google's December 2026
 * core update (longer, more complex questions). Same rules as the rest of this
 * file: prices from the catalog and price list, delivery from the settings, and
 * every other claim already on the site or confirmed by the owner:
 * - sizes 13/15/18/20 cm are the figure; the free base adds 3–4 cm (lib/gifts.ts);
 * - bigger than 20 cm, up to 15 inches (about 38 cm), on request (owner, 2 Dec 2026);
 * - full-body semi-realistic only on request: 15 cm smallest, 18 or 20 cm
 *   recommended; at 13 cm the bust or the stylized figurine (owner, 7–8 Dec 2026);
 * - logos and readable text on clothes need custom work (lib/ai/prompt.ts);
 * - the refund, cancellation and photos-before-shipping steps are the published
 *   refund policy (settings.policies "refund-policy"); 70% back before printing
 *   starts and nothing after (owner, 19 Dec 2026), REFUND_PERCENT in lib/order-status.ts;
 * - the free transit reprint with an unboxing photo within 48 hours is the
 *   site's published guarantee (settings.site.guarantees).
 */
const CUSTOMER_GUIDES_PUBLISHED = "2026-12-14";

type SizeRow = { label: string; cm: number; solo: number | null; couple: number | null };

/** The figurine sizes in the catalog, smallest first, with the solo and couple price of each. */
function figurineSizes(f: GuideFacts): SizeRow[] {
  const solo = f.products.find((x) => x.id === "solo-figurine");
  const couple = f.products.find((x) => x.id === "couple-figurine");
  const base = solo ?? couple;
  if (!base) return [];
  return base.sizes
    .map((s) => {
      const cm = Number(/(\d+(?:\.\d+)?)\s*cm/i.exec(s.label)?.[1]);
      const price = (p: typeof solo) => p?.sizes.find((x) => x.id === s.id)?.priceInr ?? null;
      return { label: s.label.split("·")[0].trim(), cm, solo: price(solo), couple: price(couple) };
    })
    .filter((r) => Number.isFinite(r.cm) && r.cm > 0)
    .sort((a, b) => a.cm - b.cm);
}
const inches = (cm: number) => `${(cm / 2.54).toFixed(1)} in`;
const cmRange = (rows: SizeRow[]) => (rows.length ? (rows.length === 1 ? `${rows[0].cm} cm` : `${rows[0].cm} to ${rows[rows.length - 1].cm} cm`) : null);
const sizeCalled = (rows: SizeRow[], cm: number) => rows.find((r) => r.cm === cm);
/** "18 cm (Large) or 20 cm (XL)": a choice, not both. */
const either = (parts: string[]) => (parts.length <= 1 ? parts.join("") : `${parts.slice(0, -1).join(", ")} or ${parts[parts.length - 1]}`);
const named = (rows: SizeRow[], cm: number) => {
  const r = sizeCalled(rows, cm);
  return r ? `${cm} cm (${r.label})` : `${cm} cm`;
};

/* (g) Which size: 13, 15, 18 or 20 cm */
function sizeGuide(f: GuideFacts): Guide {
  const rows = figurineSizes(f);
  const range = cmRange(rows);
  const small = rows[0];
  const big = rows[rows.length - 1];
  const has18 = Boolean(sizeCalled(rows, 18));
  const has20 = Boolean(sizeCalled(rows, 20));
  const recommendFull = [has18 && named(rows, 18), has20 && named(rows, 20)].filter(Boolean) as string[];
  const l = pl(f);
  return {
    slug: "3d-miniature-size-guide",
    name: "Which 3D miniature size to choose",
    h1: "What size 3D miniature should I choose?",
    metaTitle: "3D Miniature Sizes: Which One to Choose",
    description: fitSentences([
      `How tall each custom 3D miniature size is${range ? ` (${range})` : ""}, how tall it stands on the base, what each costs and which size suits one person, a couple or a full-body figure.`,
    ]),
    blurb: "How tall each size is, with and without the base, what each costs, and which size suits one person, a couple or a full-body figure.",
    answer: {
      question: "What size 3D miniature should I choose?",
      answer: join([
        range
          ? `${f.brand} figurines come in ${rows.length} sizes from ${range} tall, and every one stands on a free 3–4 cm name base.`
          : `${f.brand} figurines come in several sizes, and every one stands on a free 3–4 cm name base.`,
        small ? `${small.cm} cm suits one person on a desk or shelf without looking bulky.` : null,
        recommendFull.length ? `For a couple or a full-body semi-realistic figure, choose ${either(recommendFull)}, where there is more room for faces and outfits.` : null,
      ]),
    },
    sections: [
      ...(rows.length
        ? [
            {
              id: "sizes",
              title: "Every size, its height and its price",
              blocks: [
                {
                  kind: "table" as const,
                  caption: "3D miniature sizes, heights and prices",
                  head: ["Size", "Figure height", "Standing on the base", "One person", "Couple"],
                  rows: rows.map((r) => [
                    r.label,
                    `${r.cm} cm (${inches(r.cm)})`,
                    `about ${r.cm + 3}–${r.cm + 4} cm`,
                    r.solo ? formatInr(r.solo) : "—",
                    r.couple ? formatInr(r.couple) : "—",
                  ]),
                  note: `Each price includes the design, a free preview, the name base and ${deliveryPhrase(f.window)}.`,
                },
                p("The height is the figure itself. The free black base adds 3–4 cm and carries a short name or message in white."),
              ],
              link: has(f, "solo-figurine") ? { href: "/products/solo-figurine", label: "See each size next to a phone for scale" } : undefined,
            },
          ]
        : []),
      {
        id: "which",
        title: "Which size for what",
        blocks: [
          {
            kind: "list",
            items: [
              small ? `One person, as a desk or shelf gift: ${small.cm} cm is the smallest size and is not bulky. Go one size up if you want more detail in the face and outfit.` : "One person, as a desk or shelf gift: the smallest size is not bulky.",
              recommendFull.length ? `A couple: ${either(recommendFull)}. Couples look best in the larger sizes, where there is more room for both faces and outfits.` : "A couple: the larger sizes, where there is more room for both faces and outfits.",
              recommendFull.length
                ? `A full-body semi-realistic figure (head to feet, natural proportions): we recommend ${either(recommendFull)} so the face keeps its detail, and 15 cm is the smallest. At 13 cm, choose the semi-realistic bust or the stylized figurine instead.`
                : "A full-body semi-realistic figure (head to feet, natural proportions): choose one of the larger sizes so the face keeps its detail.",
              `A family or group: the price starts at ${formatInr(l.familyBase3)} for 3 people at 13 cm, and each size up adds ${formatInr(l.familySizeStep)}.`,
            ],
          },
        ],
      },
      {
        id: "bigger",
        title: "Bigger than the largest size",
        blocks: [
          p(join([big ? `Beyond ${big.cm} cm, bigger pieces up to 15 inches (about 38 cm) are made on request.` : "Bigger pieces up to 15 inches (about 38 cm) are made on request.", "Ask in the design chat or on WhatsApp and we tell you the price for your design."])),
        ],
        link: { href: "/products/custom-model", label: "Custom size or custom 3D model" },
      },
      {
        id: "detail",
        title: "How much detail each size shows",
        blocks: [
          p("Every size keeps the likeness, the outfit colours and the overall pose. Very fine details, such as thin chains, straps and busy patterns, are simplified or made thicker so nothing snaps. You notice this most at the smallest size. The free preview shows the design before you choose and pay."),
        ],
        link: { href: `${GUIDES_PATH}/best-photo-for-3d-miniature`, label: "Which photo gives the best likeness" },
      },
    ],
    faqs: [
      { question: "Is the height with the base or without it?", answer: "Without it. The size is the height of the figure; the free black name base adds 3–4 cm." },
      ...(small ? [{ question: `How big is ${small.cm} cm in real life?`, answer: `About ${inches(small.cm)} for the figure, and about ${small.cm + 3}–${small.cm + 4} cm standing on the base: it sits on a desk or a shelf without looking bulky. The product page shows each size next to a phone for scale.` }] : []),
      { question: "Which size is best for a couple?", answer: recommendFull.length ? `${either(recommendFull)}. Both faces and outfits get more room in the larger sizes.` : "One of the larger sizes, where both faces and outfits get more room." },
      { question: "Can you make it bigger than 20 cm?", answer: "Yes. Pieces up to 15 inches (about 38 cm) are made on request, priced for your design. Ask in the design chat or on WhatsApp." },
      { question: "Does a bigger size cost more to deliver?", answer: `No. Delivery is free to any address in India for every size: ${totalDaysLine(f.window) ?? "ask us for the delivery time"}.` },
    ],
    links: [
      ...productLinks(f, [
        { id: "solo-figurine", label: "3D miniature of one person: sizes and prices" },
        { id: "couple-figurine", label: "Couple 3D miniature: sizes and prices" },
      ]),
      { href: "/3d-miniature-price-calculator", label: "Price and delivery calculator" },
      { href: `${GUIDES_PATH}/custom-3d-miniature-cost-india`, label: "What a custom 3D miniature costs in India" },
      { href: "/studio", label: "Free design preview" },
    ],
    about: ["solo-figurine", "couple-figurine"],
    showcase: "solo-figurine",
    published: CUSTOMER_GUIDES_PUBLISHED,
  };
}

/* (h) Which style: stylized, bust, bobblehead or full body */
function styleGuide(f: GuideFacts): Guide {
  const rows = figurineSizes(f);
  const solo = fromOf(f, "solo-figurine");
  const couple = fromOf(f, "couple-figurine");
  const at15 = sizeCalled(rows, 15)?.solo ?? null;
  const recommendFull = [sizeCalled(rows, 18) && named(rows, 18), sizeCalled(rows, 20) && named(rows, 20)].filter(Boolean) as string[];
  return {
    slug: "bobblehead-full-body-or-bust",
    name: "Bobblehead, full body or bust: which style",
    h1: "Bobblehead, full body or bust: which 3D miniature style should I choose?",
    metaTitle: "Bobblehead, Full Body or Bust: Which Style",
    description: fitSentences([
      "The four 3D miniature styles explained: the stylized full-length figurine, the semi-realistic bust, the bobblehead with a big head that bobbles, and the full-body semi-realistic figure.",
      "What each looks like, the size it needs and what it costs.",
    ]),
    blurb: "The stylized figurine, the semi-realistic bust, the bobblehead and the full-body semi-realistic figure: what each looks like and the size it needs.",
    answer: {
      question: "Which 3D miniature style should I choose?",
      answer: join([
        `${f.brand} makes four styles from the same photo: a stylized full-length figurine, a semi-realistic bust (head to mid-chest), a bobblehead with a big head that bobbles, and a full-body semi-realistic figure on request.`,
        "The stylized figurine is the one we recommend for most gifts, and the free preview shows it next to the semi-realistic bust so you can compare.",
        recommendFull.length ? `A full-body semi-realistic figure needs a bigger size: 15 cm is the smallest, and we recommend ${either(recommendFull)}.` : "A full-body semi-realistic figure needs one of the bigger sizes.",
      ]),
    },
    sections: [
      {
        id: "styles",
        title: "The four styles side by side",
        blocks: [
          {
            kind: "table",
            caption: "3D miniature styles compared",
            head: ["Style", "What it looks like", "Sizes", "Price"],
            rows: [
              ["Stylized figurine (recommended)", "Full length, head to feet, in a stylized look", "Every size", solo ? `From ${formatInr(solo)}` : "See the product page"],
              ["Semi-realistic bust", "Head to mid-chest, with natural proportions", "Every size", solo ? `From ${formatInr(solo)}` : "See the product page"],
              ["Bobblehead", "A big head that bobbles on a small body", "Every size", solo ? `From ${formatInr(solo)}` : "See the product page"],
              ["Full-body semi-realistic", "Head to feet with natural proportions; only when you ask for it", recommendFull.length ? `15 cm and up; ${either(recommendFull)} recommended` : "The bigger sizes", at15 ? `From ${formatInr(at15)}` : "See the product page"],
            ],
            note: couple ? `Couples come in the same styles, from ${formatInr(couple)} for both people on one base.` : undefined,
          },
        ],
      },
      {
        id: "bobblehead",
        title: "Does the head really bobble?",
        blocks: [
          p("In the bobblehead style, yes: it is made with a big head that bobbles on a small body. If you want that, ask for the bobblehead look in the design chat or start from the bobblehead page. You can add a pose or a prop, such as a cricket bat, a laptop or a guitar."),
        ],
        link: { href: "/custom-bobblehead", label: "Custom bobblehead from your photo" },
      },
      {
        id: "full-body",
        title: "Full length or half",
        blocks: [
          p("The stylized figurine is already full length, from head to feet. The semi-realistic bust stops at mid-chest. If you want the semi-realistic look from head to feet, ask for a full-body semi-realistic figure: we show it as a separate preview, and it is made at 15 cm or larger so the face keeps its detail."),
          p("If you only have a close-up photo, we design the body and outfit with you, and you see it in the preview before you pay."),
        ],
        link: { href: `${GUIDES_PATH}/3d-miniature-size-guide`, label: "Which size to choose" },
      },
      {
        id: "finish",
        title: "The same finish in every style",
        blocks: [p(`${FINISH} Every style stands on the free black base with a name or message.`)],
        link: { href: `${GUIDES_PATH}/3d-printed-vs-hand-painted-vs-resin`, label: "3D printed, hand-painted or resin: the finishes compared" },
      },
    ],
    faqs: [
      { question: "Does the head of the figurine move?", answer: "In the bobblehead style, yes: it has a big head that bobbles. Ask for the bobblehead look in the design chat if you want it." },
      { question: "Can the semi-realistic one be made full length?", answer: recommendFull.length ? `Yes, as a full-body semi-realistic figure. It is made at 15 cm or larger, and we recommend ${either(recommendFull)} so the face keeps its detail.` : "Yes, as a full-body semi-realistic figure in one of the bigger sizes." },
      { question: "Which style gives the best likeness?", answer: "All four are made from your photo and you approve the face in the free preview. The semi-realistic bust and the full-body semi-realistic figure keep natural proportions; the stylized figurine and the bobblehead are a little playful." },
      { question: "Can I see more than one style before choosing?", answer: "Yes. The free preview shows the stylized figurine and the semi-realistic bust together, and you can ask for the bobblehead look or a full-body semi-realistic figure in the same chat." },
      { question: "Does the style change the price?", answer: solo ? `Not for the stylized figurine, the bust or the bobblehead: one person starts at ${formatInr(solo)}. The full-body semi-realistic figure starts at the 15 cm price${at15 ? `, ${formatInr(at15)}` : ""}.` : "Not for the stylized figurine, the bust or the bobblehead. The full-body semi-realistic figure starts at the 15 cm price." },
    ],
    links: [
      { href: "/custom-bobblehead", label: "Custom bobblehead" },
      ...productLinks(f, [
        { id: "solo-figurine", label: "3D miniature of one person" },
        { id: "couple-figurine", label: "Couple 3D miniature" },
      ]),
      { href: "/studio", label: "See your photo in each style, free" },
    ],
    about: ["solo-figurine", "couple-figurine"],
    showcase: "couple-figurine",
    published: CUSTOMER_GUIDES_PUBLISHED,
  };
}

/* (i) What can be changed in the design */
function changesGuide(f: GuideFacts): Guide {
  const l = pl(f);
  return {
    slug: "what-you-can-change-in-a-3d-miniature",
    name: "What you can change in the design",
    h1: "What can I change in my 3D miniature design?",
    metaTitle: "What You Can Change in a 3D Miniature",
    description: fitSentences([
      "What you can change in a custom 3D miniature before it is printed: outfit, pose, hair and colours, props, pets and vehicles, and the name on the base.",
      "What needs our team, and what gets simplified.",
    ]),
    blurb: "Outfits, pose, colours, props, pets and the name on the base: what you can change before printing, and what gets simplified.",
    answer: {
      question: "What can I change in my 3D miniature design?",
      answer: join([
        "Almost everything you see in the preview: the outfit, pose, expression, hair and colours, props such as a guitar or a cricket bat, and the name or message on the base.",
        "Ask in the design chat as many times as you like; nothing is printed until you approve the design and pay.",
        "Very thin details become thicker or are left out so nothing snaps, and logos or readable text on clothes need our team.",
      ]),
    },
    sections: [
      {
        id: "changes",
        title: "What you can change, and how",
        blocks: [
          {
            kind: "table",
            caption: "Changes you can ask for in a 3D miniature design",
            head: ["Change", "Can it be done?", "Good to know"],
            rows: [
              ["Outfit (for example wedding clothes from a casual photo)", "Yes", "Shown in the preview before anything is printed"],
              ["Pose and expression", "Yes", "Poses may be adjusted slightly so the figure stands steadily"],
              ["Hair, skin, eye and clothing colours", "Yes", "Each colour comes from the filament, so patterns become solid colours"],
              ["Props: guitar, bat, laptop, dumbbell, suitcase, sunglasses", "Yes, free", "Kept solid and printable"],
              ["A pet with the person", "Yes", `From ${formatInr(l.personPlusBase)} at 13 cm`],
              ["A bike or car with the person", "Yes", `From ${formatInr(l.personVehicleBase)} at 13 cm`],
              ["Name or message on the base", "Yes, free", "White text on the black base, with an emoji in colour"],
              ["Brand logos or readable text on clothes", "Custom work", "Ask in the chat and our team tells you what is possible"],
              ["Very thin chains, straps and wisps of hair", "Simplified", "Made thicker or left out so nothing snaps"],
            ],
          },
        ],
      },
      {
        id: "how",
        title: "How changes work",
        blocks: [
          {
            kind: "list",
            items: [
              "Upload a photo and the studio makes a free preview.",
              "Ask for changes in plain words, such as “lighter hair”, “make the text on the base straight, not cursive” or “add the backpack”. You get a new preview each time.",
              "When you are happy, choose the size and the base text and pay. Printing starts only after that, from the design you approved.",
            ],
          },
          p("The preview is a design made with AI. When we prepare it for printing, very fine details and busy patterns are simplified and the pose may be adjusted slightly for stability, while the likeness and the overall feel stay as close as possible."),
        ],
        link: { href: "/studio", label: "Upload a photo and try changes, free" },
      },
      {
        id: "reference",
        title: "Working from a reference picture",
        blocks: [
          p("You can share a picture of the look you want, such as a cake topper style or a pose, along with the photo of the person. The studio designs the figure in that style with your face, and you approve it in the preview."),
        ],
        link: { href: "/cake-topper", label: "Custom cake topper from your photo" },
      },
    ],
    faqs: [
      { question: "How many times can I ask for changes?", answer: "As many as you need before you order. Each change gives a new preview, and nothing is printed until you approve the design and pay." },
      { question: "Can you put a brand logo on the clothes?", answer: "Logos and readable text on clothes need custom work, so ask in the design chat and our team tells you what is possible. Short text on the base is always fine." },
      { question: "Can the text on the base be in a different style?", answer: "Yes. Tell the design chat how you want it, for example straight letters instead of cursive. The base text is white on the black base, with an emoji in colour if you like." },
      { question: "Can I change the design after I have paid?", answer: "Once you approve the design and pay, the design is confirmed and printing begins, so make every change in the preview first. If you need a change after that, message us on WhatsApp straight away." },
      { question: "Will it look exactly like the preview?", answer: "It follows the approved design closely. Very fine details and busy patterns are simplified for printing, and you see photos of the finished piece before it ships." },
    ],
    links: [
      { href: "/studio", label: "Free design preview" },
      ...productLinks(f, [
        { id: "solo-figurine", label: "3D miniature of one person" },
        { id: "couple-figurine", label: "Couple 3D miniature" },
      ]),
      { href: `${GUIDES_PATH}/best-photo-for-3d-miniature`, label: "Which photo to send" },
      { href: `${GUIDES_PATH}/bobblehead-full-body-or-bust`, label: "Bobblehead, full body or bust" },
    ],
    about: ["solo-figurine", "couple-figurine"],
    showcase: "solo-figurine",
    published: CUSTOMER_GUIDES_PUBLISHED,
  };
}

/* (j) What happens after you order: approval, photos, delivery, refunds */
function afterOrderGuide(f: GuideFacts): Guide {
  const total = totalDaysLine(f.window);
  const home = homeCityLine(f.city);
  return {
    slug: "what-happens-after-you-order",
    name: "What happens after you order",
    h1: "What happens after I order a custom 3D miniature?",
    metaTitle: "After You Order: Approval, Photos, Refunds",
    description: fitSentences([
      "Every step after you order a custom 3D miniature: design approval, printing, photos of the finished piece before shipping, delivery across India, and what happens if something is wrong.",
    ]),
    blurb: "Design approval, printing, photos before shipping, delivery and refunds, step by step.",
    answer: {
      question: "What happens after I order a custom 3D miniature?",
      answer: join([
        "You approve the final design first, and printing starts only after that approval and full payment.",
        "When the piece is printed we send you photos of it before it ships, and you can raise anything you are not happy with.",
        total ? `Delivery is free anywhere in India, ${total}.` : "Delivery is free anywhere in India.",
      ]),
    },
    sections: [
      {
        id: "steps",
        title: "The steps, one by one",
        blocks: [
          {
            kind: "table",
            caption: "What happens after you order",
            head: ["Step", "What happens"],
            rows: [
              ["1. Design", "You see a free preview from your photo and ask for changes until you are happy."],
              ["2. Approval and payment", "You approve the final design and pay in full. Nothing is printed before this."],
              ["3. Printing", `Your piece is 3D printed in multi-colour PLA+ in ${f.city}. The colour is in the filament; nothing is painted.`],
              ["4. Photos before shipping", "We send you photos of the finished piece before it is dispatched."],
              ["5. Delivery", join(["Free to any address in India.", total ? `${total.charAt(0).toUpperCase()}${total.slice(1)}.` : null, home])],
            ],
          },
        ],
        link: { href: "/shipping-policy", label: "Shipping and delivery policy" },
      },
      {
        id: "not-right",
        title: "If something is not right",
        blocks: [
          {
            kind: "list",
            items: [
              "Damaged in transit: we reprint it free. Send us an unboxing photo within 48 hours of delivery.",
              "A printing defect, or a piece that is materially different from the design you approved: send clear photos or a video as soon as possible after delivery, and we review it and give a resolution.",
              `Cancelling after you pay but before printing starts: ${REFUND_PERCENT}% of what you paid comes back to the way you paid, within 5–7 working days. The rest covers the design work and payment charges.`,
              "Once printing has started, the order can't be cancelled or refunded, because the piece is made only for you.",
              "After delivery, there is no refund for a change of mind, because you approved the design and saw the finished piece before it shipped.",
            ],
          },
        ],
        link: { href: "/refund-policy", label: "Refund and cancellation policy" },
      },
      {
        id: "genuine",
        title: "How to check that we are genuine",
        blocks: [
          p("You pay only after you have seen and approved your design, and you see photos of your own finished piece before it ships. You can also see real photos of finished prints and read customer reviews before you order."),
        ],
        link: { href: "/recent-orders", label: "Real photos of recent orders" },
      },
    ],
    faqs: [
      { question: "Do I see the finished piece before it ships?", answer: "Yes. We send you photos of your finished piece before it is dispatched." },
      { question: "When does printing start?", answer: "Only after you approve the final design and pay in full." },
      { question: "What if it arrives broken?", answer: "We reprint it free. Send us an unboxing photo within 48 hours of delivery." },
      { question: "Can I get a refund?", answer: `If you cancel before printing starts, yes: ${REFUND_PERCENT}% of what you paid comes back within 5–7 working days. Once printing has started there is no refund, because the piece is made only for you. Damage in transit is reprinted free; defects and pieces materially different from the approved design are reviewed and resolved.` },
      { question: "How long does delivery take?", answer: join([total ? `${total.charAt(0).toUpperCase()}${total.slice(1)}, free to any address in India.` : "Delivery is free to any address in India.", home]) },
      { question: `Is ${f.brand} genuine?`, answer: "You pay only after approving your design, and you see photos of your finished piece before it ships. Real photos of finished prints are on our recent orders page, and customer reviews are on our reviews page." },
    ],
    links: [
      { href: "/recent-orders", label: "Recent orders: real photos" },
      { href: "/reviews", label: "Customer reviews" },
      { href: "/refund-policy", label: "Refund and cancellation policy" },
      { href: "/shipping-policy", label: "Shipping and delivery policy" },
      { href: `${GUIDES_PATH}/gift-order-by-dates`, label: "Order-by dates for gifts" },
    ],
    about: ["solo-figurine", "couple-figurine"],
    showcase: "couple-figurine",
    published: CUSTOMER_GUIDES_PUBLISHED,
  };
}

const BUILDERS: ((f: GuideFacts) => Guide)[] = [costGuide, sizeGuide, styleGuide, changesGuide, afterOrderGuide, corporateGuide, photoGuide, finishGuide, seasonGuide, coupleGuide];

/** Slugs in hub order. Built with an empty catalog: a slug never depends on a price. */
export const GUIDE_SLUGS: string[] = BUILDERS.map((b) => b({ brand: "", city: "", products: [], window: null }).slug);

export function buildGuides(f: GuideFacts): Guide[] {
  return BUILDERS.map((b) => b(f));
}

export function buildGuide(slug: string, f: GuideFacts): Guide | null {
  return buildGuides(f).find((g) => g.slug === slug) ?? null;
}

export const guidePath = (slug: string) => `${GUIDES_PATH}/${slug}`;

/** All text of a guide in one string (tests, word checks). */
export function guideText(g: Guide): string {
  return JSON.stringify([g.h1, g.metaTitle, g.description, g.blurb, g.answer, g.sections, g.faqs, g.links]);
}
