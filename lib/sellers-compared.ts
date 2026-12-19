import { formatInr } from "@/lib/utils";

/**
 * Yours3D /3d-miniature-comparison and /guides: "Sellers in India compared"
 * (owner, 7 Dec 2026: OK to name other sellers factually).
 *
 * Every cell about another seller is a fact read on that seller's own public
 * website on SELLERS_CHECKED, in their own terms, with the page it came from in
 * `source`. No opinions, no ratings, nothing negative. Before changing a
 * number, open the source page again and move SELLERS_CHECKED to that day; drop
 * a seller whose price can no longer be seen on its site. Our own row is never
 * typed here: it is built from the live catalog and delivery settings.
 */
export const SELLERS_CHECKED = "2026-12-07";

export type SellerRow = {
  /** Seller name as written on its own site. */
  name: string;
  /** Where its site says the pieces are made (or, with `addressOnly`, the business address its site gives). */
  madeIn: string;
  /** The site gives an address but does not say the pieces are made there. */
  addressOnly?: boolean;
  finish: string;
  /** Lowest listed price for one person, with the size when the site gives one. */
  startingPrice: string;
  preview: string;
  delivery: string;
  /** The seller's own page(s) the row was read from (shown as plain text, not a link). */
  source: string;
  ours?: boolean;
};

/** Other sellers, in A to Z order (no ranking). Checked on SELLERS_CHECKED. */
export const OTHER_SELLERS: SellerRow[] = [
  {
    name: "Bombay Print Lab",
    madeIn: "Siliguri",
    finish: "Resin figurine sent primed white with numbered paints and brushes, to paint yourself (DIY kit)",
    startingPrice: "₹2,299 for one person (13–14 cm)",
    preview: "Preview approved before paying",
    delivery: "About 5–6 working days to make, then 2–12 days by courier. Free delivery.",
    source: "make.bombayprintlab.com/pricing and /how-it-works",
  },
  {
    name: "Everything 3D India",
    madeIn: "Bengaluru",
    finish: "Multi-colour 3D print in PLA Pro, solid colours (up to 5), hand-finished",
    startingPrice: "₹4,499 for one person (13 cm)",
    preview: "Free previews and revisions until you approve a design",
    delivery: "Made and dispatched within 7 days, then 2–5 business days in transit. Figurines ship free.",
    source: "everything3dindia.com/llms.txt",
  },
  {
    name: "Huminity",
    madeIn: "Noida",
    addressOnly: true,
    finish: "Resin, with full-colour printing",
    startingPrice: "From ₹4,999 for one person (sizes 9–21 cm)",
    preview: "₹399 preview fee, deducted from the order amount",
    delivery: "About 15–20 business days to make, then 3–5 days. Free delivery.",
    source: "huminity.in and huminity.in/faq",
  },
  {
    name: "IdeaFarms",
    madeIn: "Pune",
    finish: "Printed in PLA or resin, on an acrylic stand",
    startingPrice: "From ₹2,000 for one person, full body (5 in); prices listed excluding GST",
    preview: "Free preview after a ₹499 design fee, which is adjusted in the total",
    delivery: "Made in 4–6 days, then shipped (7–14 days stated at the top of the page). Free shipping over ₹3,499.",
    source: "ideafarms.in/custom-miniature",
  },
  {
    name: "My Miniature",
    madeIn: "Jaipur",
    finish: "3D printed in PLA+ and hand-painted",
    startingPrice: "From ₹3,000 for one person (8 in)",
    preview: "Free 3D preview, approved before production",
    delivery: "Usually 12–14 days. Free delivery on prepaid orders.",
    source: "myminiature.in and its solo full body product page",
  },
  {
    name: "Myprus",
    madeIn: "Kozhikode",
    finish: "Single colour, typically white",
    startingPrice: "₹1,499 (15 cm)",
    preview: "The team checks your photos before production",
    delivery: "Timeline confirmed on WhatsApp. Free shipping across India.",
    source: "myprus.com/store/custom-miniature",
  },
  {
    name: "ThreeDots Creations",
    madeIn: "Faridabad",
    finish: "3D printed in up to 4 colours, with hand-painted details where needed",
    startingPrice: "From ₹1,499 (figurines of a person, a family or a pet; size not stated)",
    preview: "₹100 preview fee, returned as store credit",
    delivery: "Ready to ship in 4–7 business days, then 2–5 business days by courier.",
    source: "threedotscreations.in and /pages/figurine-studio",
  },
];

export type OwnSellerFacts = {
  brand: string;
  city: string;
  /** The solo figurine's lowest live price, or null when the catalog has none. */
  from: number | null;
  /** The size that price is for, e.g. "13 cm", when known. */
  fromSize?: string | null;
  window: { minDays: number; maxDays: number } | null;
};

/** Our own row, from the live catalog and the delivery settings. */
export function ownSellerRow(f: OwnSellerFacts): SellerRow {
  return {
    name: f.brand,
    madeIn: f.city,
    finish: "Multi-colour 3D print: the colour is in the PLA+ filament itself, no paint",
    startingPrice: f.from ? `${formatInr(f.from)} for one person${f.fromSize ? ` (${f.fromSize})` : ""}` : "See the price guide",
    preview: "Free preview before you pay anything",
    delivery: f.window
      ? `${f.window.minDays}–${f.window.maxDays} days in total from order, often sooner. Free delivery.`
      : "Free delivery across India; dates are on each product page.",
    source: "this website",
    ours: true,
  };
}

/** Our row first, then the other sellers A to Z. */
export function sellerRows(f: OwnSellerFacts): SellerRow[] {
  return [ownSellerRow(f), ...OTHER_SELLERS];
}

export const SELLER_TABLE_HEAD = ["Seller (made in)", "Finish", "Starting price", "Preview", "Delivery, as the seller states it"];

/** Plain cells for a FactsTable, in SELLER_TABLE_HEAD order. */
export function sellerTableRows(rows: SellerRow[]): string[][] {
  return rows.map((r) => [`${r.name} (${r.madeIn})`, r.finish, r.startingPrice, r.preview, r.delivery]);
}

/** "Made in Pune", or "Based in Noida" when the site gives only an address. */
export function sellerPlaceLabel(r: Pick<SellerRow, "madeIn" | "addressOnly">): string {
  return `${r.addressOnly ? "Based in" : "Made in"} ${r.madeIn}`;
}

/** "7 December 2026" */
export function sellersCheckedLabel(): string {
  return new Date(`${SELLERS_CHECKED}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/** The four kinds of finish in the table, in plain words. */
export const FINISH_KINDS: { title: string; text: string }[] = [
  { title: "Multi-colour printed", text: "The colours are printed in as the piece is made, so there is no paint layer. Colours are solid, without shading." },
  { title: "Hand-painted", text: "The piece is printed in one material and then painted by hand, which allows shading. Paint sits on the surface." },
  { title: "DIY, unpainted", text: "The figure arrives unpainted with paints and brushes, and you paint it yourself." },
  { title: "Single colour", text: "The whole figure is one colour, usually white. It shows the shape and pose, not skin or clothing colours." },
];

/** The first rupee figure in a seller's starting price, or null. */
export function sellerPriceInr(row: Pick<SellerRow, "startingPrice">): number | null {
  const n = Number((row.startingPrice.match(/₹([\d,]+)/)?.[1] ?? "").replace(/,/g, ""));
  return n > 0 ? n : null;
}

/** Lowest and highest starting price listed by the other sellers, or null. */
export function otherSellerPriceRange(): { min: number; max: number } | null {
  const prices = OTHER_SELLERS.map(sellerPriceInr).filter((n): n is number => n !== null);
  return prices.length ? { min: Math.min(...prices), max: Math.max(...prices) } : null;
}

/** Questions for the "Sellers in India compared" section (FAQPage markup on the page). */
export function sellerFaqs(f: OwnSellerFacts): { question: string; answer: string }[] {
  const checked = sellersCheckedLabel();
  const prices = OTHER_SELLERS.map(sellerPriceInr).filter((n): n is number => n !== null);
  const all = f.from ? [...prices, f.from] : prices;
  const range = all.length ? `${formatInr(Math.min(...all))} to ${formatInr(Math.max(...all))}` : null;
  return [
    {
      question: "Who makes custom 3D miniatures from a photo in India?",
      answer: `Sellers with prices on their own websites on ${checked} include ${[f.brand, ...OTHER_SELLERS.map((s) => s.name)].join(", ")}. They differ mainly in finish: multi-colour printed, hand-painted, a paint-it-yourself kit or a single colour. The table on this page lists each seller's finish, starting price, preview and delivery as stated on its own site.`,
    },
    {
      question: "What is the starting price of a custom 3D miniature in India?",
      answer: `${range ? `For one person, the starting prices listed by the sellers in our table run from ${range} (checked ${checked}). ` : ""}The price depends on the finish (multi-colour printed, hand-painted, a paint-it-yourself kit or a single colour), the height and what is included.${f.from ? ` At ${f.brand} a multi-colour figure of one person starts at ${formatInr(f.from)}, with the name base and delivery across India included.` : ""} Compare prices at the same height, and check what is included.`,
    },
    {
      question: "Which sellers show a preview before you pay?",
      answer: `On ${checked}, ${f.brand}, Everything 3D India, Bombay Print Lab and My Miniature stated a free preview or a preview before paying. Huminity, ThreeDots Creations and IdeaFarms stated a preview or design fee (₹399, ₹100 and ₹499) that is adjusted against the order or returned as store credit. Check each seller's site for its current terms.`,
    },
  ];
}
