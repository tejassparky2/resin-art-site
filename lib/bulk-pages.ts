import { keychainFacts, type KeychainFacts } from "@/lib/landing-meta";
import { bulkTimingLine } from "@/lib/bulk-timing";
import { fitSentences } from "@/lib/meta-text";
import { DEFAULT_PRICE_LIST, hasBulk, startingPrice, type PriceList, type Product } from "@/lib/site-types";
import { formatInr, withInches } from "@/lib/utils";

/**
 * Yours3D's bulk and return-gift pages (plan of 3 Dec 2026, sections 5 to 7):
 * /3d-printed-return-gifts, /bulk-3d-miniatures, /employee-award-mementos, and
 * the bulk parts of /corporate-gifts, the keychain page and the New Year guide.
 *
 * Every price is read from the live catalog (`listProducts()`) or the price
 * list (`settings.priceList`) passed in; nothing is typed here. Owner's answers
 * (3 Dec 2026) used below:
 * - the keychain bulk price applies even when every keychain is different;
 * - there is a lower price for 50 or more, with no number: "ask us";
 * - name plates, pen stands and trophies are still sold, quoted by the team.
 * Left out on purpose until the owner answers: bulk lead time for 50 to 100
 * pieces, sample price, free delivery to many addresses, logo keychains, kids'
 * safety, monthly awards at the bulk price, same-deity religious sets, GST.
 */
type CatalogItem = Pick<Product, "id" | "name" | "sizes">;
type Window = { minDays: number; maxDays: number } | null;

export const RETURN_GIFTS_PATH = "/3d-printed-return-gifts";
/** Name piggy bank (owner, 3 Dec 2026): name only, coin plug at the bottom, same price as the keychain. */
export const PIGGY_BANK_ID = "piggy-bank";
export const BULK_MINIATURES_PATH = "/bulk-3d-miniatures";
export const AWARDS_PATH = "/employee-award-mementos";
export const BULK_PAGE_PATHS = [RETURN_GIFTS_PATH, BULK_MINIATURES_PATH, AWARDS_PATH] as const;

/** The line every keychain bulk mention ends with (owner, 3 Dec 2026: a lower price exists, no number given). */
export const FIFTY_PLUS_LINE = "For 50 or more, ask us for a better price.";

/** One priced size of a catalog product, with its bulk price when it has one. */
export type BulkRow = {
  productId: string;
  product: string;
  size: string;
  each: number;
  bulkEach: number | null;
  bulkMinQty: number | null;
};

/** Every priced size of the given products, in the order asked, with cm and inches. */
export function bulkRows(products: CatalogItem[], ids: string[], opts: { firstSizeOnly?: boolean } = {}): BulkRow[] {
  return ids.flatMap((id) => {
    const p = products.find((x) => x.id === id);
    if (!p) return [];
    const sizes = p.sizes.filter((z) => z.priceInr);
    return (opts.firstSizeOnly ? sizes.slice(0, 1) : sizes).map((z) => ({
      productId: p.id,
      product: p.name,
      size: withInches(z.label),
      each: z.priceInr!,
      bulkEach: hasBulk(z) ? z.bulkPriceInr : null,
      bulkMinQty: hasBulk(z) ? z.bulkMinQty : null,
    }));
  });
}

/** Table cells: piece and size, price each, bulk price each (or "No bulk price"). */
export function priceTableRows(rows: BulkRow[]): string[][] {
  return rows.map((r) => [
    r.size && r.size !== r.product ? `${r.product}, ${r.size}` : r.product,
    formatInr(r.each),
    r.bulkEach && r.bulkMinQty ? `${formatInr(r.bulkEach)} each for ${r.bulkMinQty} or more` : "No bulk price",
  ]);
}

export const PRICE_TABLE_HEAD = ["Piece", "Price each", "Bulk price"];

/** The solo figurine's smallest size: its normal and bulk price (what the cart charges). */
function soloFacts(products: CatalogItem[]) {
  const [row] = bulkRows(products, ["solo-figurine"], { firstSizeOnly: true });
  const solo = products.find((p) => p.id === "solo-figurine");
  return { from: solo ? startingPrice(solo) : null, bulkEach: row?.bulkEach ?? null, bulkMinQty: row?.bulkMinQty ?? null };
}

const bulkPhrase = (each: number | null, min: number | null) => (each && min ? `${formatInr(each)} each for ${min} or more` : null);

/** "Order at least 12 days before the party" from the delivery settings (slowest delivery + 2 days to approve). */
const daysAhead = (window: Window) => (window ? window.maxDays + 2 : null);

/** Delivery for a normal order, plus the honest line for big orders (lead time for 50 to 100 pieces isn't confirmed). */
export function bulkDeliveryLine(window: Window): string {
  return window
    ? `A normal order arrives within ${window.minDays}–${window.maxDays} days, often sooner. For a large order or a close date, check the date with us on WhatsApp before you order.`
    : "Each piece is made to order. For a large order or a close date, check the date with us on WhatsApp before you order.";
}

export type Faq = { question: string; answer: string };
export type Section = { id: string; title: string; text: string };

/* ------------------------------------------------------------------ */
/* /3d-printed-return-gifts                                           */
/* ------------------------------------------------------------------ */

/** "3D Printed Return Gifts: Photo Keychains, ₹599 Each (10+)", from the keychain's live bulk price. */
export function returnGiftsTitle(products: CatalogItem[]): string {
  const k = keychainFacts(products);
  if (k.bulkEach && k.bulkMinQty) return `3D Printed Return Gifts: Photo Keychains, ${formatInr(k.bulkEach)} Each (${k.bulkMinQty}+)`;
  if (k.flatEach) return `3D Printed Return Gifts: Photo Keychains from ${formatInr(k.flatEach)}`;
  return "3D Printed Return Gifts: Custom Photo Keychains";
}

export function returnGiftsDescription(products: CatalogItem[], city: string): string {
  const k = keychainFacts(products);
  const bulk = bulkPhrase(k.bulkEach, k.bulkMinQty);
  return fitSentences([
    `3D printed photo keychains as return gifts${bulk ? `, ${bulk}` : k.flatEach ? `, ${formatInr(k.flatEach)} each` : ""}.`,
    "See the design before we print.",
    "Free delivery across India.",
    `Made in ${city}.`,
  ]);
}

export type ReturnGiftsContent = {
  title: string;
  description: string;
  summary: string;
  keychain: KeychainFacts;
  /** Quantity the "Add to cart" button puts in: the bulk minimum, or 10 when there is no bulk price. */
  cartQty: number;
  priceRows: string[][];
  sections: Section[];
  occasions: { title: string; text: string }[];
  faqs: Faq[];
};

export function returnGiftsContent(products: CatalogItem[], s: { brandName: string; city: string; window: Window }): ReturnGiftsContent {
  const k = keychainFacts(products);
  const bulk = bulkPhrase(k.bulkEach, k.bulkMinQty);
  const religious = products.find((p) => p.id === "religious-models");
  const religiousFrom = religious ? startingPrice(religious) : null;
  const ahead = daysAhead(s.window);
  const priceLine = k.flatEach
    ? `A photo keychain is ${formatInr(k.flatEach)}${bulk ? `, or ${bulk}, even when every keychain has a different name or photo` : ""}.`
    : "";

  const summary = [
    `${s.brandName} makes 3D printed return gifts: photo keychains with the birthday child, the baby or the couple on them, printed in multiple colours in ${s.city}.`,
    priceLine,
    "You see the design before we print, and delivery across India is free.",
    s.window ? `A normal order arrives within ${s.window.minDays}–${s.window.maxDays} days, often sooner.` : "",
  ]
    .filter(Boolean)
    .join(" ");

  const rows = [
    ...bulkRows(products, ["custom-keychains"], { firstSizeOnly: true }).map((r) => ({ ...r, product: "Photo keychain (2.5D)", size: "" })),
    ...bulkRows(products, [PIGGY_BANK_ID], { firstSizeOnly: true }).map((r) => ({ ...r, product: "Name piggy bank", size: "" })),
    // For close family or the guests of honour: the couple figure, smallest size.
    ...bulkRows(products, ["couple-figurine"], { firstSizeOnly: true }),
  ];

  const [piggy] = bulkRows(products, [PIGGY_BANK_ID], { firstSizeOnly: true });
  const piggyBulk = piggy ? bulkPhrase(piggy.bulkEach, piggy.bulkMinQty) : null;

  const sections: Section[] = [
    {
      id: "one-design",
      title: "One photo on every keychain",
      text: `Pick one photo, like the birthday child or the two of you, and we print it on every keychain. Add the keychains to the cart and set how many you need.${bulk ? ` The bulk price of ${formatInr(k.bulkEach!)} each starts at ${k.bulkMinQty} pieces by itself, with no code to enter.` : ""}`,
    },
    {
      id: "each-guest",
      title: "A different name or photo for each guest",
      text: `Want each guest's name, or a different face on each keychain? Send us the list and the photos on WhatsApp.${bulk ? ` The price stays ${formatInr(k.bulkEach!)} each from ${k.bulkMinQty}, even when every keychain is different.` : ""} You see the designs before we print.`,
    },
    ...(piggy
      ? [
          {
            id: "piggy-bank",
            title: "A piggy bank with each child's name",
            text: `A money box shaped like the child's name: big bubble letters in two colours, with a coin slot on top. ${formatInr(piggy.each)}${piggyBulk ? `, or ${piggyBulk}` : ""}. Coins come out through a plug at the bottom, so it never has to be broken. Add one to the cart for each child and type their name; up to 20 names fit in one cart order, and for more, send the list on WhatsApp.`,
          },
        ]
      : []),
    {
      id: "housewarming",
      title: "Housewarming and pooja",
      text: `For a housewarming or a pooja, some families give close relatives a small deity figure. Our religious models are made to order in multiple colours${religiousFrom ? `, from ${formatInr(religiousFrom)}` : ""}. For a set for your guests, ask us on WhatsApp.`,
    },
    {
      id: "budget",
      title: k.bulkEach ? `Is ${formatInr(k.bulkEach)} right for your party?` : "Is a photo keychain right for your party?",
      text: `Many return gifts cost less than this. A photo keychain is made for your event, with your own photo on it, so it suits close family, a small party or a prize for a game. ${FIFTY_PLUS_LINE}`,
    },
  ];

  const occasions = [
    { title: "Kids' birthdays", text: "The birthday child's photo on every keychain. Guests take home a small thank-you with the star of the day on it." },
    { title: "First birthday", text: "A clear, close photo of the baby's face works best. We show you the design before anything is printed." },
    { title: "Naming ceremony", text: "The baby's photo or the new name on the keychain, as a thank-you for the family who came." },
    { title: "Baby shower", text: "The parents-to-be together, from a photo you already have." },
    { title: "Wedding and engagement guests", text: "The couple's photo on a keychain, as a small thank-you for the guests." },
    { title: "Parents' anniversary", text: "The couple's wedding photo or a recent one, for the family and friends at the party." },
  ];

  const faqs: Faq[] = [
    ...(k.flatEach && bulk
      ? [{ question: "How many do I need for the bulk price?", answer: `The bulk price of ${formatInr(k.bulkEach!)} each starts at ${k.bulkMinQty} keychains. Under ${k.bulkMinQty}, each keychain is ${formatInr(k.flatEach)}.` }]
      : []),
    {
      question: "Can every keychain have a different name or photo?",
      answer: `Yes.${bulk ? " The bulk price stays the same when each keychain is different." : ""} Up to 20 different designs fit in one cart order; for more, send the list of names and photos on WhatsApp.`,
    },
    { question: "Can we use our baby's photo for a first birthday?", answer: "Yes. A clear, close photo of the baby's face works best. You see the design before we print." },
    {
      question: "How early should we order?",
      answer: `${ahead ? `Order at least ${ahead} days before the party. ` : ""}${bulkDeliveryLine(s.window)}`,
    },
    { question: "Can you deliver to the party venue?", answer: "Yes, to any address in India. Delivery is free." },
    { question: "Is there a better price for a big order?", answer: `${FIFTY_PLUS_LINE} Message us on WhatsApp with the number you need.` },
  ];

  return {
    title: returnGiftsTitle(products),
    description: returnGiftsDescription(products, s.city),
    summary,
    keychain: k,
    cartQty: k.bulkMinQty ?? 10,
    priceRows: priceTableRows(rows),
    sections,
    occasions,
    faqs,
  };
}

/* ------------------------------------------------------------------ */
/* /bulk-3d-miniatures                                                */
/* ------------------------------------------------------------------ */

/** "Bulk 3D Miniatures from Photos: ₹2,499 Each for 10+", from the solo figurine's live bulk price. */
export function bulkMiniaturesTitle(products: CatalogItem[]): string {
  const solo = soloFacts(products);
  return solo.bulkEach && solo.bulkMinQty
    ? `Bulk 3D Miniatures from Photos: ${formatInr(solo.bulkEach)} Each for ${solo.bulkMinQty}+`
    : "Bulk 3D Miniatures from Photos for Groups and Teams";
}

export function bulkMiniaturesDescription(products: CatalogItem[], city: string): string {
  const solo = soloFacts(products);
  const bulk = bulkPhrase(solo.bulkEach, solo.bulkMinQty);
  return fitSentences([
    `3D miniatures of everyone in your group, from one photo each${bulk ? `, ${bulk}` : ""}.`,
    "You approve every face before we print.",
    "Free delivery across India.",
    `Made in ${city}.`,
  ]);
}

export type BulkMiniaturesContent = {
  title: string;
  description: string;
  summary: string;
  priceRows: string[][];
  sections: Section[];
  groups: { title: string; text: string }[];
  faqs: Faq[];
};

export function bulkMiniaturesContent(products: CatalogItem[], s: { brandName: string; city: string; window: Window }): BulkMiniaturesContent {
  const solo = soloFacts(products);
  const bulk = bulkPhrase(solo.bulkEach, solo.bulkMinQty);
  const rows = bulkRows(products, ["solo-figurine", "couple-figurine"]);
  const couple = rows.find((r) => r.productId === "couple-figurine");
  const summary = [
    `${s.brandName} makes 3D printed miniatures for groups, from one photo per person: sports teams, college batches, clubs, bridesmaids and groomsmen, and family reunions.`,
    solo.from ? `A single figurine is ${formatInr(solo.from)}${bulk ? `, or ${bulk} of the same size` : ""}.` : "",
    "You see every face before we print, and delivery across India is free.",
  ]
    .filter(Boolean)
    .join(" ");

  const sections: Section[] = [
    {
      id: "same-size",
      title: "Different people, one bulk price",
      text: `The bulk price counts every piece of the same product and size together, so ${solo.bulkMinQty ?? 10} different people as single figurines in the same size all get it. A couple figurine is a different product, so couples count towards their own bulk price.${couple?.bulkEach ? ` A couple figurine is ${formatInr(couple.bulkEach)} each for ${couple.bulkMinQty} or more in the ${couple.size} size.` : ""} Sizes count separately too.`,
    },
    {
      id: "photos",
      title: "One photo per person",
      text: "Send one clear photo of each person, facing the camera, in good light, with nothing covering the face. If you want their own outfit on the figure, send a photo that shows it. A shared folder or WhatsApp both work.",
    },
    {
      id: "preview",
      title: "See every face first",
      text: "We design each person and send you the previews. Changes are free until you approve, and nothing is printed before that. You also get photos of the finished pieces before they ship.",
    },
    {
      id: "delivery",
      title: "Delivery",
      // Delivery to many addresses is not confirmed by the owner yet (3 Dec 2026): don't promise it.
      // Timing (owner, 7 Dec 2026): up to 39 figurines in the normal time, 40 or more about 18–20 days after approval.
      text: `The whole order is delivered free to one address in India. ${bulkTimingLine(s.window)} If the pieces need to go to different people, ask us on WhatsApp before you order.`,
    },
  ];

  const groups = [
    { title: "Sports teams", text: "Every player in the team kit, with their name or number on the base." },
    { title: "College batch farewell", text: "A figure of each friend in the batch, with the year on the base." },
    { title: "Clubs and societies", text: "Members in the club T-shirt, for an anniversary or a send-off." },
    { title: "Bridesmaids and groomsmen", text: "Each one in their outfit from the day, as a thank-you from the couple." },
    { title: "Family reunions", text: "A figure of each family member, or each couple, from your favourite photos." },
    { title: "Temple or community events", text: "Figures of the volunteers or the committee, as a thank-you for their work." },
  ];

  const faqs: Faq[] = [
    {
      question: "How much does a group order cost?",
      answer: solo.from
        ? `A single figurine is ${formatInr(solo.from)}${bulk ? `, or ${bulk} of the same size` : ""}. The table on this page shows every size. The name base and delivery across India are included.`
        : "Every size and price is on the solo and couple product pages. The name base and delivery across India are included.",
    },
    { question: "Do all the pieces need the same pose?", answer: "No. Each person is designed from their own photo, so poses can differ. If you want them all to match, tell us and we keep the same pose for everyone." },
    {
      question: "Can we mix couples and single people?",
      answer: "Yes. The bulk price counts per product and size: single figurines in one size count together, and couple figurines in one size count together.",
    },
    { question: "We have more than 20 people. How do we order?", answer: "The cart takes up to 20 different designs. For more, use the form on this page or WhatsApp, and we send one payment link for the whole order." },
    { question: "How long does a group order take?", answer: `${bulkTimingLine(s.window)} Send the photos early, so every design can be approved quickly.` },
    { question: "Can we try the style before we order?", answer: "Yes. Upload one person's photo in the design studio and see a free preview before you order anything." },
  ];

  return { title: bulkMiniaturesTitle(products), description: bulkMiniaturesDescription(products, s.city), summary, priceRows: priceTableRows(rows), sections, groups, faqs };
}

/* ------------------------------------------------------------------ */
/* /employee-award-mementos                                           */
/* ------------------------------------------------------------------ */

export const AWARDS_TITLE = "Employee Award Mementos: The Winner's Own 3D Figure";

export function awardsDescription(products: CatalogItem[], city: string): string {
  const solo = soloFacts(products);
  return fitSentences([
    `Employee award mementos with a 3D figure of the winner on a named base${solo.from ? `, from ${formatInr(solo.from)}` : ""}.`,
    "Preview before printing.",
    "Free delivery across India.",
    `Made in ${city}.`,
  ]);
}

export type AwardsContent = {
  title: string;
  description: string;
  summary: string;
  priceRows: string[][];
  sections: Section[];
  ideas: { title: string; text: string }[];
  faqs: Faq[];
};

export function awardsContent(products: CatalogItem[], s: { brandName: string; city: string; window: Window }): AwardsContent {
  const solo = soloFacts(products);
  const bulk = bulkPhrase(solo.bulkEach, solo.bulkMinQty);
  const ahead = daysAhead(s.window);
  const summary = [
    `${s.brandName} makes employee award mementos with a 3D figure of the winner, made from one photo and printed in multiple colours, on a base with the award name.`,
    solo.from ? `A figure is ${formatInr(solo.from)}${bulk ? `, or ${bulk} of the same size` : ""}.` : "",
    "You approve every design before we print, and delivery across India is free.",
  ]
    .filter(Boolean)
    .join(" ");

  const sections: Section[] = [
    {
      id: "base",
      title: "What goes on the base",
      text: "The free black base takes a short line in white: the award name, the winner's name and the year. Emoji print in colour. For a company logo, ask us on WhatsApp first.",
    },
    {
      id: "trophies",
      title: "Trophies without a figure",
      text: "We also make trophies and award pieces without a figure, with names and dates. These are quoted by the team on WhatsApp once we know the design.",
    },
  ];

  const ideas = [
    { title: "Employee of the month", text: "Keep the same style and base each time and change the face. Every winner gets a figure with their own face on it." },
    { title: "Annual day", text: `One figure for every award category, ordered together.${bulk ? ` Ten or more in the same size get the bulk price by themselves.` : ""}` },
    { title: "Long service", text: "The years with the company on the base, like “10 years with the team”." },
    { title: "Sales and contest winners", text: "The winner holding a prop that fits the win, like a trophy or a laptop." },
    { title: "Hackathons", text: "The winning team as one set, each person from their own photo." },
    { title: "Work anniversaries", text: "A small figure on the desk to mark the date, with the year on the base." },
  ];

  const faqs: Faq[] = [
    { question: "Can the base say “Employee of the Year 2027”?", answer: "Yes. A short line of text on the free black base is included, such as the award name and the year." },
    { question: "Can the figure hold a trophy?", answer: "Yes. Tell us the prop, like a trophy or a laptop, and you see it in the preview before you order. Very fine details are simplified so they print cleanly." },
    {
      question: "How much does an award figure cost?",
      answer: solo.from ? `A figure starts at ${formatInr(solo.from)}${bulk ? `, or ${bulk} of the same size` : ""}. The base text and delivery across India are included.` : "See the solo figurine page for every size and price. The base text and delivery across India are included.",
    },
    { question: "Do you make trophies without a figure?", answer: "Yes. Trophies and award pieces without a figure are quoted by the team on WhatsApp once we know the design." },
    { question: "What do you need from us?", answer: "One clear photo of each winner, facing the camera, and the text for each base." },
    {
      question: "How early should we order?",
      answer: `${ahead ? `Order at least ${ahead} days before the event. ` : ""}${bulkDeliveryLine(s.window)}`,
    },
  ];

  return { title: AWARDS_TITLE, description: awardsDescription(products, s.city), summary, priceRows: priceTableRows(bulkRows(products, ["solo-figurine"])), sections, ideas, faqs };
}

/* ------------------------------------------------------------------ */
/* /corporate-gifts (body only), keychain page, New Year guide        */
/* ------------------------------------------------------------------ */

/**
 * /corporate-gifts title (compete plan, 7 Dec 2026): "Corporate Gifts India: Mini-Me ₹2,499 (10+)", 43 characters, so
 * with the brand the whole title stays near 60. "Made in Bangalore" no longer fits; the description says where pieces are made.
 */
export function corporateTitle(each: number, minQty: number): string {
  return `Corporate Gifts India: Mini-Me ${formatInr(each)} (${minQty}+)`;
}

/** "₹2,499 each for 10 or more" from the price list. */
export function corporatePrice(pl: PriceList = DEFAULT_PRICE_LIST): string {
  return `${formatInr(pl.corporateEach)} each for ${pl.corporateMinQty} or more`;
}

export type CorporateExtras = {
  priceRows: string[][];
  /** "Under ₹3,000 per person", only while the mini-me fits under it. */
  budget: Section | null;
  joiners: Section;
  ways: Section;
  faqs: Faq[];
};

export function corporateExtras(products: CatalogItem[], pl: PriceList = DEFAULT_PRICE_LIST): CorporateExtras {
  const k = keychainFacts(products, pl);
  const keyBulk = bulkPhrase(k.bulkEach, k.bulkMinQty);
  const rows = [
    ...bulkRows(products, ["solo-figurine"]),
    ...bulkRows(products, ["couple-figurine"], { firstSizeOnly: true }),
    ...bulkRows(products, ["custom-keychains"], { firstSizeOnly: true }).map((r) => ({ ...r, product: "Photo keychain (2.5D)", size: "" })),
  ];
  const budget: Section | null =
    pl.corporateEach < 3000
      ? {
          id: "under-3000",
          title: "Under ₹3,000 per person",
          text: `A mini-me figurine of each person is ${corporatePrice(pl)}.${keyBulk ? ` A photo keychain is ${keyBulk}.` : ""} Both include the design preview and free delivery across India.`,
        }
      : null;
  return {
    priceRows: priceTableRows(rows),
    budget,
    joiners: {
      id: "new-joiners",
      title: "New joiners",
      text: `A welcome gift for someone new: their own mini-me on the desk${k.flatEach ? ", or a photo keychain" : ""}. One clear photo is all we need.`,
    },
    ways: {
      id: "ways-to-order",
      title: "Two ways to order",
      text: `For 10 to 20 people, add each person to the cart: the bulk price applies by itself once there are ${pl.corporateMinQty} pieces of the same size. For more than 20 people, use the form below or WhatsApp, and we send one payment link for the whole order.`,
    },
    faqs: [
      {
        question: "Can we order 10 different people and still get the bulk price?",
        answer: "Yes. Every piece of the same product and size counts together, so 10 different people as single figurines in one size all get the bulk price, in the cart or by quote.",
      },
      { question: "What if we have more than 20 people?", answer: "The cart takes up to 20 different designs. For more, send the list through the form or on WhatsApp, and we send one payment link for the full order." },
    ],
  };
}

/** Keychain page: what 10 and 25 cost at the live bulk price (the 50+ price is "ask us", owner 3 Dec 2026). */
export function keychainBulkExamples(k: Pick<KeychainFacts, "bulkEach" | "bulkMinQty">): { qty: number; total: number }[] {
  if (!k.bulkEach || !k.bulkMinQty) return [];
  return [...new Set([k.bulkMinQty, 25])].filter((q) => q >= k.bulkMinQty! && q < 50).map((qty) => ({ qty, total: qty * k.bulkEach! }));
}

/** Words the bulk pages must never say: not our finish, not our material, the sister brand. */
export const FORBIDDEN_WORDS = [/full[\s-]?colou?r/i, /\bresin\b/i, /roz3d/i, /\bpixar\b/i, /\bfunko\b/i];
