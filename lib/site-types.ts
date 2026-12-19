import { DEFAULT_COSTS, type CostSettings } from "@/lib/profit";
/**
 * Business details edited in /admin/settings. Nothing here is hard-coded
 * into pages or the assistant's prompt: empty fields are simply hidden, and
 * the assistant says "our team will confirm" for anything not provided.
 */
export type SiteSettings = {
  brandName: string;
  tagline: string;
  /** WhatsApp number with country code, digits only (e.g. 919876543210). */
  whatsapp: string;
  email: string;
  phone: string;
  /** City the prints are made/shipped from. */
  city: string;
  instagram: string;
  /** Full profile URLs (optional). */
  facebook: string;
  youtube: string;
  /** LinkedIn page or profile URL (optional) — LinkedIn is one of the most-cited sources in Google's AI Mode. */
  linkedin: string;
  address: string;
  /** Production + delivery timeline, in the owner's words. */
  shippingInfo: string;
  /** Material / finish description, in the owner's words. */
  materials: string;
  /** Extra facts the assistant may use when answering customers. */
  aiFacts: string;
  /** Optional banner shown at the top of the site. */
  announcement: string;
  /** Set once the owner has reviewed the sample catalog after install. */
  catalogReviewed: boolean;
  /** Business details Indian e-commerce rules ask every online seller to show. */
  legalName: string;
  /** Government registration (e.g. Udyam / GSTIN), shown with the seller details. */
  registrationNo: string;
  grievanceName: string;
  grievanceEmail: string;
  /** "Arrives by" maths (days): design approval + production + courier. */
  designDays: number;
  productionDaysMin: number;
  productionDaysMax: number;
  deliveryDaysMin: number;
  deliveryDaysMax: number;
  /** Referral reward in ₹ for the friend's first order (0 = referrals off). */
  referralDiscountInr: number;
  /** Promises shown next to Add to cart, one per line (empty = hidden). */
  guarantees: string;
  /** UPI ID for direct payments, e.g. name@okhdfcbank. */
  upiId: string;
  /** Name shown in the customer's UPI app (the account holder). */
  upiName: string;
  /** Checkout collects payment by UPI (QR / UPI app) instead of the gateway. */
  upiEnabled: boolean;
  /** The person behind the studio, shown on About and in the footer ("Made by …"). Empty = hidden. */
  founderName: string;
  /** Google Analytics 4 measurement ID (G-XXXXXXX). Empty = no analytics script. */
  ga4Id: string;
  /** Google Business Profile "write a review" link (g.page/r/…). Shown to customers after shipping. */
  googleReviewUrl: string;
  /** Prices for pieces outside the catalog (Admin → Products → Price list). */
  priceList: PriceList;
  /** Running costs for the profit figure (Admin → Analytics → Profit). */
  costs: CostSettings;
};

/**
 * The owner's price list for pieces that aren't catalog products (family,
 * pets, person + pet / big object, person + vehicle, corporate). Used by the admin
 * price calculator and by the studio AI (its quotes and order card).
 */
export type PriceList = {
  /** Family / group of 3 at 13 cm. */
  familyBase3: number;
  /** Added per size step (13 → 15 → 18 → 20 cm). */
  familySizeStep: number;
  /** Added per person beyond 3. */
  familyExtraPerson: number;
  /** Pet-only figurine at 13 cm. */
  petBase: number;
  petSizeStep: number;
  /** One person + pet or any big object, at 13 cm. */
  personPlusBase: number;
  personPlusSizeStep: number;
  /** One person + their bike or car, at 13 cm: the couple price (owner, 15 Dec 2026). */
  personVehicleBase: number;
  personVehicleSizeStep: number;
  /** Each pet beyond the first with a person (owner, 1 Dec 2026: 1 person + 2 pets = ₹7,499 at 13 cm). */
  extraPet: number;
  /** Corporate mini-me price each, from the minimum quantity. */
  corporateEach: number;
  corporateMinQty: number;
};

/** Owner's prices, 4 Nov 2026. */
export const DEFAULT_PRICE_LIST: PriceList = {
  familyBase3: 7499,
  familySizeStep: 1000,
  familyExtraPerson: 1500,
  petBase: 2499,
  petSizeStep: 1000,
  personPlusBase: 5499,
  personPlusSizeStep: 1000,
  personVehicleBase: 5999,
  personVehicleSizeStep: 1000,
  extraPet: 2000,
  corporateEach: 2099,
  corporateMinQty: 10,
};

export const DEFAULT_SETTINGS: SiteSettings = {
  brandName: "Yours3D",
  tagline: "3D PRINTING STUDIO · INDIA",
  whatsapp: "",
  email: "",
  phone: "",
  city: "",
  instagram: "",
  facebook: "",
  youtube: "",
  linkedin: "https://www.linkedin.com/in/yours-3d-india-62b77a444",
  address: "",
  shippingInfo: "",
  materials: "",
  aiFacts: "",
  announcement: "",
  catalogReviewed: false,
  legalName: "",
  registrationNo: "",
  grievanceName: "",
  grievanceEmail: "",
  designDays: 1,
  productionDaysMin: 4,
  productionDaysMax: 6,
  deliveryDaysMin: 2,
  deliveryDaysMax: 3,
  referralDiscountInr: 300,
  guarantees: "Damaged in transit? We reprint it free — just send an unboxing photo within 48 hours.\nNot happy with the design? We keep refining it with you before we print.",
  upiId: "",
  upiName: "",
  upiEnabled: false,
  founderName: "",
  ga4Id: "",
  googleReviewUrl: "",
  priceList: DEFAULT_PRICE_LIST,
  costs: DEFAULT_COSTS,
};

export type Product = {
  id: string;
  name: string;
  tagline: string;
  description: string;
  imageUrl: string | null;
  /** More photos after the main one. */
  images: string[];
  sizes: { id: string; label: string; priceInr: number | null; bulkMinQty?: number | null; bulkPriceInr?: number | null }[];
  aiNotes: string;
  active: boolean;
  sortOrder: number;
};

export type GalleryItem = {
  id: string;
  imageUrl: string;
  title: string;
  caption: string;
  sortOrder: number;
  /** City the piece went to ("Recent orders"), or "". */
  city: string;
  productId: string | null;
  orderId: string | null;
  /** When the customer agreed to show it; null for older items. */
  consentAt: Date | null;
  createdAt: Date;
};

/** Fields an admin sets when adding a gallery / recent-order photo. */
export type NewGalleryItem = Omit<GalleryItem, "id" | "createdAt">;

export type Faq = {
  id: string;
  question: string;
  answer: string;
  sortOrder: number;
};

/** Lowest fixed price across a product's sizes, or null if all are quoted. */
type PricedSize = { priceInr: number | null; bulkMinQty?: number | null; bulkPriceInr?: number | null };

/** True when the size has a working bulk price (cheaper, from 2+ pieces). */
export function hasBulk(size: PricedSize): size is PricedSize & { bulkMinQty: number; bulkPriceInr: number } {
  return Boolean(size.priceInr && size.bulkMinQty && size.bulkMinQty >= 2 && size.bulkPriceInr && size.bulkPriceInr < size.priceInr);
}

/** Price per piece when ordering `qty` pieces of this size (the bulk price from bulkMinQty pieces). */
export function unitPrice(size: PricedSize, qty: number): number | null {
  if (!size.priceInr) return null;
  return hasBulk(size) && qty >= size.bulkMinQty ? size.bulkPriceInr : size.priceInr;
}

/** "₹499 each for 10 or more", or null. */
export function bulkNote(size: PricedSize): string | null {
  return hasBulk(size) ? `₹${size.bulkPriceInr.toLocaleString("en-IN")} each for ${size.bulkMinQty} or more` : null;
}

export function startingPrice(product: Pick<Product, "sizes">): number | null {
  const prices = product.sizes
    .map((s) => s.priceInr)
    .filter((p): p is number => typeof p === "number" && p > 0);
  return prices.length ? Math.min(...prices) : null;
}

/** Small add-ons (keychains, magnets) aren't figurines: "a figure from ₹X" must not use their price. */
export const isAccessory = (p: Pick<Product, "id" | "name">) => /keychain|key-chain|magnet/i.test(`${p.id} ${p.name}`);

/** Lowest price of an actual figurine (the Solo figurine when it exists). */
export function figurineFrom(products: Pick<Product, "id" | "name" | "sizes">[]): number | null {
  const solo = products.find((p) => p.id === "solo-figurine");
  const soloFrom = solo ? startingPrice(solo) : null;
  if (soloFrom) return soloFrom;
  const prices = products.filter((p) => !isAccessory(p) && !isNameItem(p)).map(startingPrice).filter((n): n is number => n !== null);
  return prices.length ? Math.min(...prices) : null;
}

/** Name items (the name piggy bank, owner 3 Dec 2026): made from a typed name, not a photo; no base. */
export const isNameItem = (p: Pick<Product, "id" | "name">) => /piggy|money-box/i.test(p.id);

/** Idols and devotional pieces: made to order, not "from your photo". */
export const isDevotional = (p: Pick<Product, "id" | "name">) => /religious|devotional|idol|murti/i.test(`${p.id} ${p.name}`);

/** A pet-only figurine ("pet-figurine" / "Pet figurine"), not a person-with-pet piece. */
export const isPetOnly = (p: Pick<Product, "id" | "name">) => /^pets?\b/i.test(p.id) && !/person|\+/i.test(p.name);

/** Lowest price of any figurine, pets included (keychains and name items like piggy banks left out). */
export function lowestFigurinePrice(products: Pick<Product, "id" | "name" | "sizes">[]): number | null {
  const prices = products.filter((p) => !isAccessory(p) && !isNameItem(p)).map(startingPrice).filter((n): n is number => n !== null);
  return prices.length ? Math.min(...prices) : null;
}

/** Lowest and highest size price across figurines (accessories and name items left out), or null. */
export function figurineRange(products: Pick<Product, "id" | "name" | "sizes">[]): { min: number; max: number } | null {
  const prices = products
    .filter((p) => !isAccessory(p) && !isNameItem(p))
    .flatMap((p) => p.sizes.map((s) => s.priceInr))
    .filter((n): n is number => typeof n === "number" && n > 0);
  return prices.length ? { min: Math.min(...prices), max: Math.max(...prices) } : null;
}

/**
 * Starting prices for copy that names one: people start at the Solo
 * figurine, and a pet-only figurine can start lower (₹2,499 against ₹3,499
 * in Dec 2026). `pet` is set only when it really is cheaper than `person`,
 * so "a single figure starts at ₹X" is never undercut by a cheaper pet piece.
 */
export function entryPrices(products: Pick<Product, "id" | "name" | "sizes">[]): { person: number | null; pet: number | null } {
  const person = figurineFrom(products.filter((p) => !isPetOnly(p)));
  const petPrices = products.filter(isPetOnly).map(startingPrice).filter((n): n is number => n !== null);
  const pet = petPrices.length ? Math.min(...petPrices) : null;
  return { person, pet: pet !== null && (person === null || pet < person) ? pet : null };
}

/**
 * The `count` products after this one in catalog order, wrapping round, for
 * "More from the catalog": every product page links to a different set, so
 * keychains, religious models and custom models get links too (audit 1 Dec
 * 2026: they had 4–6 internal links against 26 for the solo figurine).
 */
export function nextInCatalog<T extends { id: string }>(products: T[], currentId: string, count: number): T[] {
  const at = products.findIndex((p) => p.id === currentId);
  const rest = at < 0 ? products : [...products.slice(at + 1), ...products.slice(0, at)];
  return rest.filter((p) => p.id !== currentId).slice(0, count);
}

/** Lowest accessory (keychain…) price, for "keychains from ₹X". */
export function accessoryFrom(products: Pick<Product, "id" | "name" | "sizes">[]): number | null {
  const prices = products.filter(isAccessory).map(startingPrice).filter((n): n is number => n !== null);
  return prices.length ? Math.min(...prices) : null;
}
