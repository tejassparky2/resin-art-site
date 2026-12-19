import { fitSentences } from "@/lib/meta-text";
import { keychain3dProduct, KEYCHAIN_3D_PREFIX, PERSON_PET_MAX_PETS, QUOTE_PRODUCT_IDS, quoteProduct } from "@/lib/quote";
import { DEFAULT_PRICE_LIST, hasBulk, isPetOnly, startingPrice, type PriceList, type Product } from "@/lib/site-types";
import { formatInr } from "@/lib/utils";

/**
 * Search titles and descriptions for Yours3D's landing pages (plan B, Dec
 * 2026). Every price is read from the live catalog passed in, never typed
 * here; when the catalog has no price the words simply leave it out. The
 * root layout adds the brand name to each title.
 */
type CatalogItem = Pick<Product, "id" | "name" | "sizes">;

const fromPrice = (products: CatalogItem[], id: string): number | null => {
  const p = products.find((x) => x.id === id);
  return p ? startingPrice(p) : null;
};

/** /cake-topper: both occasions people ask for. */
export const CAKE_TOPPER_TITLE = "Wedding & Engagement Cake Topper from Photo";

/** /cake-topper description with the couple price; whole sentences, 155 characters at most. */
export function cakeTopperDescription(products: CatalogItem[], city: string): string {
  const from = fromPrice(products, "couple-figurine");
  const lead = [`Custom wedding and engagement cake toppers made from your photo${from ? `, from ${formatInr(from)}` : ""}.`, `3D printed in ${city}.`];
  // The shorter "Free design preview." only when the full line doesn't fit (it used to appear twice without a price).
  const full = fitSentences([...lead, "Free design preview and free delivery across India."]);
  return full.includes("Free design preview") ? full : fitSentences([...lead, "Free design preview."]);
}

/** The keychain product in the catalog. */
export const KEYCHAIN_ID = "custom-keychains";

/**
 * The two kinds of keychain, in numbers. 2.5D: the catalog price and its bulk
 * price. Full 3D: the matching figurine's Small price, exactly as the
 * studio's order card prices it (`keychain3dProduct`, owner 11 Nov 2026).
 */
export type KeychainFacts = {
  flatEach: number | null;
  bulkEach: number | null;
  bulkMinQty: number | null;
  full3dSolo: number | null;
  full3dCouple: number | null;
};

export function keychainFacts(products: CatalogItem[], pl: PriceList = DEFAULT_PRICE_LIST): KeychainFacts {
  const keychain = products.find((p) => p.id === KEYCHAIN_ID);
  const size = keychain?.sizes.find((z) => z.priceInr) ?? null;
  const bulk = size && hasBulk(size) ? size : null;
  const full3d = (figurineId: string) => keychain3dProduct(`${KEYCHAIN_3D_PREFIX}${figurineId}`, products, pl)?.sizes[0]?.priceInr ?? null;
  return {
    flatEach: size?.priceInr ?? null,
    bulkEach: bulk?.bulkPriceInr ?? null,
    bulkMinQty: bulk?.bulkMinQty ?? null,
    // Only figurines that are in the catalog: no price is shown for a product the shop doesn't list.
    full3dSolo: products.some((p) => p.id === "solo-figurine") ? full3d("solo-figurine") : null,
    full3dCouple: products.some((p) => p.id === "couple-figurine") ? full3d("couple-figurine") : null,
  };
}

/** "Custom Photo Keychain India: 2.5D from ₹999 & Full 3D" */
export function keychainTitle(products: CatalogItem[]): string {
  const from = fromPrice(products, KEYCHAIN_ID);
  return `Photo Keychains: 2.5D${from ? ` from ${formatInr(from)}` : ""} & Full 3D`;
}

/**
 * Yours3D product-page titles that carry a live price (plan B4–B6). Returns
 * null for products that keep their fixed title.
 */
export function productPriceTitle(product: CatalogItem, products: CatalogItem[]): string | null {
  if (product.id === KEYCHAIN_ID) return keychainTitle(products);
  if (isPetOnly(product)) return petTitle(product);
  if (startingPrice(product) === null) return quoteTitle(product);
  return null;
}

/**
 * A product with no fixed price (the custom model) is a quote page: its title
 * says so, instead of "from Your Photo" (audit C3, open since 30 Nov 2026).
 */
export function quoteTitle(product: Pick<Product, "name"> & { id?: string }): string {
  // All-India lift (14 Dec 2026): the custom model page names buildings (owner: "you can mention buildings").
  if (product.id === "custom-model") return "Custom 3D Model or Building: Get a Quote";
  return `${product.name}: Made to Order, Get a Quote`;
}

/** "Custom Pet Figurine from Photo India, from ₹2,499" (the pet-only product's own lowest price). */
export function petTitle(product: CatalogItem): string {
  const from = startingPrice(product);
  return `Pet Figurine from Photo${from ? `, from ${formatInr(from)}` : ""}`;
}

/**
 * "You and your pet on one base": the owner's price list (Admin → Products →
 * Price list), priced by the same code as the studio's order card, so the
 * page and the order can never disagree.
 */
export type PersonPetFacts = {
  /** One person + one pet, per size, smallest first. */
  sizes: { label: string; priceInr: number }[];
  /** Added for each pet beyond the first. */
  extraPet: number;
  /** One person with two pets, smallest size. */
  twoPetsFrom: number | null;
  maxPets: number;
};

export function personPetFacts(pl: PriceList = DEFAULT_PRICE_LIST): PersonPetFacts | null {
  const one = quoteProduct(QUOTE_PRODUCT_IDS.personPet, pl);
  if (!one?.sizes.length) return null;
  const two = quoteProduct(`${QUOTE_PRODUCT_IDS.personPet}-2`, pl);
  return {
    sizes: one.sizes.map((z) => ({ label: z.label, priceInr: z.priceInr })),
    extraPet: pl.extraPet,
    twoPetsFrom: two?.sizes[0]?.priceInr ?? null,
    maxPets: PERSON_PET_MAX_PETS,
  };
}

/** "Custom Bobblehead India from Your Photo, from ₹3,499" (the solo figurine's lowest price). */
export function bobbleheadTitle(products: CatalogItem[]): string {
  const from = fromPrice(products, "solo-figurine");
  return `Custom Bobblehead India${from ? `, from ${formatInr(from)}` : ""}`;
}

export function bobbleheadDescription(products: CatalogItem[], city: string, window: { minDays: number; maxDays: number } | null): string {
  const from = fromPrice(products, "solo-figurine");
  return fitSentences([
    `Custom bobblehead-style figurine made from your photo${from ? `, from ${formatInr(from)}` : ""}.`,
    "Free design preview.",
    window ? `Free delivery across India in ${window.minDays}–${window.maxDays} days.` : "Free delivery across India.",
    `3D printed in ${city}.`,
  ]);
}

/** One row per size the solo or couple figurine is sold in: its label and both prices, from the catalog. */
export function bobbleheadPriceRows(products: CatalogItem[]): { label: string; solo: number | null; couple: number | null }[] {
  const solo = products.find((p) => p.id === "solo-figurine");
  const couple = products.find((p) => p.id === "couple-figurine");
  const ids = [...new Set([...(solo?.sizes ?? []), ...(couple?.sizes ?? [])].filter((z) => z.priceInr).map((z) => z.id))];
  return ids.map((id) => {
    const s = solo?.sizes.find((z) => z.id === id);
    const c = couple?.sizes.find((z) => z.id === id);
    return { label: (s ?? c)!.label, solo: s?.priceInr ?? null, couple: c?.priceInr ?? null };
  });
}

/** /3d-miniature-with-bike-or-car: 40 chars so total with brand stays <= 60. */
export const VEHICLE_TITLE = "3D Miniature with Bike or Car from Photo";

/** Person + bike/car prices from the owner's price list (same source as studio order card). */
export function personVehicleFacts(pl: PriceList = DEFAULT_PRICE_LIST): { sizes: { label: string; priceInr: number }[] } | null {
  const q = quoteProduct(QUOTE_PRODUCT_IDS.personVehicle, pl);
  if (!q?.sizes.length) return null;
  return { sizes: q.sizes.map((z) => ({ label: z.label, priceInr: z.priceInr })) };
}

export function vehicleDescription(pl: PriceList, city: string, window: { minDays: number; maxDays: number } | null): string {
  const from = personVehicleFacts(pl)?.sizes[0]?.priceInr ?? null;
  return fitSentences([
    `Custom 3D miniature of a person with their bike, scooter or car from your photo${from ? `, from ${formatInr(from)}` : ""}.`,
    "Free design preview.",
    window ? `Free delivery across India in ${window.minDays}–${window.maxDays} days.` : "Free delivery across India.",
    `Made in ${city}.`,
  ]);
}

/**
 * New Year plan (part A, owner approved 8 Dec 2026): the gym and fitness
 * mini-me page and the travel and holiday figurine page. Yours3D only.
 * Titles stay at 43 characters or fewer, so with " · Yours 3D India" added
 * by the root layout the whole title is 60 characters at most.
 */
export const GYM_PATH = "/gym-fitness-figurine";
export const GYM_TITLE = "Gym & Fitness Mini-Me Figurine from Photo";
export const TRAVEL_PATH = "/travel-figurine";
export const TRAVEL_TITLE = "Travel & Honeymoon Figurine from Photo";

type DeliveryWindow = { minDays: number; maxDays: number } | null;

const freeDelivery = (window: DeliveryWindow) =>
  window ? `Delivered free across India in ${window.minDays}–${window.maxDays} days.` : "Delivered free anywhere in India.";

/** /gym-fitness-figurine description with the solo figurine's live price; whole sentences, 155 characters at most. India comes before the extras. */
export function gymDescription(products: CatalogItem[], city: string, window: DeliveryWindow): string {
  const from = fromPrice(products, "solo-figurine");
  return fitSentences([
    `A mini-me in your gym clothes with a dumbbell, kettlebell or yoga mat, 3D printed from your photo${from ? `, from ${formatInr(from)}` : ""}.`,
    freeDelivery(window),
    "Free design preview.",
    `Made in ${city}.`,
  ]);
}

/** /travel-figurine description with the couple figurine's live price; whole sentences, 155 characters at most. India comes before the extras. */
export function travelDescription(products: CatalogItem[], city: string, window: DeliveryWindow): string {
  const from = fromPrice(products, "couple-figurine");
  return fitSentences([
    `Your trip or honeymoon photo as a 3D printed couple, solo or family figurine${from ? `, couples from ${formatInr(from)}` : ""}.`,
    freeDelivery(window),
    "Free design preview.",
    `Made in ${city}.`,
  ]);
}
