import { DEFAULT_PRICE_LIST, unitPrice, type PriceList, type Product } from "@/lib/site-types";

/**
 * Price calculator (Admin → Orders) and the studio AI's off-catalog prices.
 * Catalog items (solo, couple, religious, keychains) use the live catalog
 * prices; the rest use the owner's price list (Admin → Products → Price list,
 * stored in settings.priceList). A person with a pet or any big object (e.g.
 * sitting on a giant hand) share one price; a person with their bike or car
 * has its own, the couple price (owner, 15 Dec 2026).
 */
export const QUOTE_FREE = ["delivery across India", "pose", "props (e.g. a guitar)", "name or message on the base"] as const;

export const QUOTE_SIZES = [
  { step: 0, label: "Small · 13 cm" },
  { step: 1, label: "Standard · 15 cm" },
  { step: 2, label: "Large · 18 cm" },
  // Owner, 7 Dec 2026: 20 cm added at +₹1,000 over 18 cm, like every size step.
  { step: 3, label: "XL · 20 cm" },
] as const;

export const QUOTE_TYPES = [
  { id: "solo", label: "Solo (1 person)" },
  { id: "couple", label: "Couple (2 people)" },
  { id: "family", label: "Family / group (3+ people)" },
  { id: "personPet", label: "Person + pet" },
  { id: "personVehicle", label: "Person + vehicle (bike / car)" },
  { id: "personObject", label: "Person + big object (e.g. giant hand)" },
  { id: "pet", label: "Pet only" },
  { id: "religious", label: "Religious model" },
  { id: "keychain", label: "Keychains" },
  { id: "corporate", label: "Corporate mini-me (team)" },
] as const;

export type QuoteType = (typeof QUOTE_TYPES)[number]["id"];

/** Pets with one person: 1 by default; each pet beyond the first adds priceList.extraPet. */
export type QuoteInput = { type: QuoteType; sizeStep: number; people: number; qty: number; pets?: number };

/** Most pets with one person the price list covers; more goes to the team to quote. */
export const PERSON_PET_MAX_PETS = 4;

export type Quote =
  | {
      ok: true;
      /** Price of one piece. */
      each: number;
      qty: number;
      total: number;
      /** How the price was worked out, one line each. */
      lines: string[];
      /** Short description for the payment link / customer. */
      title: string;
      /** Catalog product behind it, for the payment link's photo. */
      productId?: string;
      sizeId?: string;
      note?: string;
    }
  | { ok: false; error: string };

const CATALOG_ID: Partial<Record<QuoteType, string>> = {
  solo: "solo-figurine",
  couple: "couple-figurine",
  religious: "religious-models",
  keychain: "custom-keychains",
  corporate: "solo-figurine",
};

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const clampInt = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number.isFinite(n) ? n : min)));

export function quotePrice(input: QuoteInput, products: Pick<Product, "id" | "name" | "sizes">[], pl: PriceList = DEFAULT_PRICE_LIST): Quote {
  const qty = clampInt(input.qty, 1, 500);
  const step = clampInt(input.sizeStep, 0, QUOTE_SIZES.length - 1);
  const size = QUOTE_SIZES[step];
  const sizeExtra = (perStep: number) => step * perStep;
  const done = (each: number, lines: string[], title: string, extra: Partial<Extract<Quote, { ok: true }>> = {}): Quote => ({
    ok: true,
    each,
    qty,
    total: each * qty,
    lines: qty > 1 ? [...lines, `${inr(each)} × ${qty} = ${inr(each * qty)}`] : lines,
    title: qty > 1 ? `${title} ×${qty}` : title,
    ...extra,
  });

  if (input.type === "family") {
    const people = clampInt(input.people, 3, 20);
    const base = pl.familyBase3 + sizeExtra(pl.familySizeStep);
    const extras = (people - 3) * pl.familyExtraPerson;
    const lines = [`Family of 3 · ${size.label}: ${inr(base)}`];
    if (extras) lines.push(`+ ${people - 3} extra ${people - 3 === 1 ? "person" : "people"} × ${inr(pl.familyExtraPerson)} = ${inr(extras)}`);
    return done(base + extras, lines, `Family figurine (${people} people), ${size.label}`);
  }
  if (input.type === "pet" || input.type === "personPet" || input.type === "personVehicle" || input.type === "personObject") {
    // A person with any big object is priced like a person with their pet (owner, 4 Nov 2026);
    // a person with their bike or car costs the couple price (owner, 15 Dec 2026).
    const base =
      input.type === "pet"
        ? pl.petBase + sizeExtra(pl.petSizeStep)
        : input.type === "personVehicle"
          ? pl.personVehicleBase + sizeExtra(pl.personVehicleSizeStep)
          : pl.personPlusBase + sizeExtra(pl.personPlusSizeStep);
    // Each pet beyond the first with a person adds extraPet (owner, 1 Dec 2026).
    const pets = input.type === "personPet" ? clampInt(input.pets ?? 1, 1, PERSON_PET_MAX_PETS) : 1;
    const extras = (pets - 1) * pl.extraPet;
    const name = {
      pet: "Pet figurine",
      personPet: pets > 1 ? `Person + ${pets} pets figurine` : "Person + pet figurine",
      personVehicle: "Person + vehicle figurine",
      personObject: "Person + big object figurine",
    }[input.type];
    const lines = [`${extras ? "Person + pet figurine" : name} · ${size.label}: ${inr(base)}`];
    if (extras) lines.push(`+ ${pets - 1} extra ${pets - 1 === 1 ? "pet" : "pets"} × ${inr(pl.extraPet)} = ${inr(extras)}`);
    return done(base + extras, lines, `${name}, ${size.label}`);
  }

  const product = products.find((p) => p.id === CATALOG_ID[input.type]);
  if (!product) return { ok: false, error: "That product isn't in the catalog right now." };

  if (input.type === "corporate") {
    const r = { each: pl.corporateEach, minQty: pl.corporateMinQty };
    if (qty >= r.minQty) {
      return done(r.each, [`Corporate mini-me: ${inr(r.each)} each (${r.minQty}+ pieces)`], "Corporate mini-me figurines", { productId: product.id, sizeId: product.sizes[0]?.id });
    }
    const solo = product.sizes[0];
    if (!solo?.priceInr) return { ok: false, error: "Solo figurine has no price in the catalog." };
    return done(solo.priceInr, [`Under ${r.minQty} pieces: solo price ${inr(solo.priceInr)} each`], `Solo figurines, ${solo.label}`, {
      productId: product.id,
      sizeId: solo.id,
      note: `Add ${r.minQty - qty} more to get ${inr(r.each)} each.`,
    });
  }

  // Keychains have one size; others follow the size picker.
  const catalogSize = input.type === "keychain" ? product.sizes[0] : product.sizes[step];
  if (!catalogSize?.priceInr) return { ok: false, error: `${product.name} has no price for that size in the catalog.` };
  const each = unitPrice(catalogSize, qty)!;
  const lines = [`${product.name} · ${catalogSize.label}: ${inr(catalogSize.priceInr)}`];
  if (each !== catalogSize.priceInr) lines.push(`Bulk price from ${catalogSize.bulkMinQty} pieces: ${inr(each)} each`);
  const note =
    catalogSize.bulkMinQty && catalogSize.bulkPriceInr && each === catalogSize.priceInr && qty < catalogSize.bulkMinQty
      ? `${catalogSize.bulkMinQty}+ pieces drop to ${inr(catalogSize.bulkPriceInr)} each.`
      : undefined;
  return done(each, lines, `${product.name}, ${catalogSize.label}`, { productId: product.id, sizeId: catalogSize.id, ...(note ? { note } : {}) });
}

/** The same price list, written for the studio AI's instructions (kept in sync with the calculator). */
export function priceListForAi(pl: PriceList = DEFAULT_PRICE_LIST): string {
  const steps = (base: number, step: number) => QUOTE_SIZES.map((s) => `₹${(base + s.step * step).toLocaleString("en-IN")} (${s.label.split(" · ")[1]})`).join(", ");
  return [
    `Sizes: ${QUOTE_SIZES.map((s) => s.label).join(", ")}.`,
    `- Family / group figurine with 3 people: ${steps(pl.familyBase3, pl.familySizeStep)}; each extra person beyond 3: +₹${pl.familyExtraPerson.toLocaleString("en-IN")}.`,
    `- Pet-only figurine: ${steps(pl.petBase, pl.petSizeStep)}.`,
    `- One person with their pet or any big object (e.g. sitting on a giant hand): ${steps(pl.personPlusBase, pl.personPlusSizeStep)}.`,
    `- One person with their vehicle (bike, scooter, car…): ${steps(pl.personVehicleBase, pl.personVehicleSizeStep)}.`,
    `- One person with 2–${PERSON_PET_MAX_PETS} pets: each pet beyond the first adds ₹${pl.extraPet.toLocaleString("en-IN")} — with 2 pets: ${steps(pl.personPlusBase + pl.extraPet, pl.personPlusSizeStep)}.`,
    `- Corporate / team mini-me figurines: ₹${pl.corporateEach.toLocaleString("en-IN")} each for ${pl.corporateMinQty} or more pieces; under ${pl.corporateMinQty} pieces the normal catalog prices apply.`,
    `- Free on every order: ${QUOTE_FREE.join(", ")}.`,
  ].join("\n");
}

/**
 * Off-catalog pieces as order-card "products" for the studio AI, so it can take
 * the order and send the payment link itself. Prices always come from
 * the owner's price list on the server — the AI only picks the id and the size.
 * Family ids carry the number of people: "family-figurine-4".
 */
export const QUOTE_PRODUCT_IDS = {
  pet: "pet-figurine",
  personPet: "person-pet-figurine",
  personVehicle: "person-vehicle-figurine",
  personObject: "person-object-figurine",
} as const;
export const FAMILY_ID_PREFIX = "family-figurine-";
export const FAMILY_MAX_PEOPLE = 12;

const SIZE_IDS = ["13cm", "15cm", "18cm", "20cm"] as const;

export function quoteProduct(productId: string, pl: PriceList = DEFAULT_PRICE_LIST): { id: string; name: string; sizes: { id: string; label: string; priceInr: number }[] } | null {
  let type: QuoteType | null = null;
  let people = 3;
  let pets = 1;
  const family = productId.startsWith(FAMILY_ID_PREFIX) ? /^(\d{1,2})$/.exec(productId.slice(FAMILY_ID_PREFIX.length)) : null;
  // "person-pet-figurine-2": one person with 2 pets.
  const morePets = productId.startsWith(`${QUOTE_PRODUCT_IDS.personPet}-`) ? /^(\d)$/.exec(productId.slice(QUOTE_PRODUCT_IDS.personPet.length + 1)) : null;
  if (family) {
    people = Number(family[1]);
    if (people < 3 || people > FAMILY_MAX_PEOPLE) return null;
    type = "family";
  } else if (morePets) {
    pets = Number(morePets[1]);
    if (pets < 2 || pets > PERSON_PET_MAX_PETS) return null;
    type = "personPet";
  } else {
    type = (Object.entries(QUOTE_PRODUCT_IDS).find(([, id]) => id === productId)?.[0] as QuoteType | undefined) ?? null;
  }
  if (!type) return null;
  type GhostSize = { id: string; label: string; priceInr: number };
  const sizes: GhostSize[] = [];
  for (const s of QUOTE_SIZES) {
    const q = quotePrice({ type, sizeStep: s.step, people, pets, qty: 1 }, [], pl);
    if (q.ok) sizes.push({ id: SIZE_IDS[s.step], label: s.label, priceInr: q.each });
  }
  const name =
    type === "family"
      ? `Family figurine (${people} people)`
      : {
          pet: "Pet figurine",
          personPet: pets > 1 ? `Person + ${pets} pets figurine` : "Person + pet figurine",
          personVehicle: "Person + vehicle figurine",
          personObject: "Person + big object figurine",
        }[type as "pet"];
  return sizes.length ? { id: productId, name, sizes } : null;
}

/**
 * Full 3D keychain (owner, 11 Nov 2026: "Full 3d Keychain same as figurine
 * charge"): priced as the matching figurine at its Small (lowest-priced)
 * size, one size only. Ids name the figurine: "3d-keychain-solo-figurine",
 * "3d-keychain-couple-figurine", "3d-keychain-family-figurine-4"…
 */
export const KEYCHAIN_3D_PREFIX = "3d-keychain-";

type OrderableProduct = { id: string; name: string; sizes: { id: string; label: string; priceInr: number | null }[] };

export function keychain3dProduct(productId: string, catalog: OrderableProduct[], pl: PriceList = DEFAULT_PRICE_LIST): OrderableProduct | null {
  if (!productId.startsWith(KEYCHAIN_3D_PREFIX)) return null;
  const figurineId = productId.slice(KEYCHAIN_3D_PREFIX.length);
  if (/keychain/i.test(figurineId)) return null;
  const figurine = catalog.find((p) => p.id === figurineId) ?? quoteProduct(figurineId, pl);
  if (!figurine || /keychain/i.test(figurine.name)) return null;
  const standard = figurine.sizes
    .filter((z): z is { id: string; label: string; priceInr: number } => Boolean(z.priceInr))
    .sort((x, y) => x.priceInr - y.priceInr)[0];
  if (!standard) return null;
  return { id: productId, name: `Full 3D keychain (${figurine.name})`, sizes: [{ id: "keychain", label: "Full 3D keychain", priceInr: standard.priceInr }] };
}

/** What the studio order card can sell: catalog products, the full 3D keychain, then the price-list pieces. */
export function orderProduct(productId: string, catalog: OrderableProduct[], pl: PriceList = DEFAULT_PRICE_LIST): OrderableProduct | null {
  return catalog.find((p) => p.id === productId) ?? keychain3dProduct(productId, catalog, pl) ?? quoteProduct(productId, pl);
}

/** How the AI orders these (appended to the price list in its instructions). */
export function quoteOrderingForAi(pl: PriceList = DEFAULT_PRICE_LIST): string {
  return [
    `To order these, call showOrderCard with one of these productIds (same card, sizes and secure payment link as catalog products):`,
    `- family / group of N people (3–${FAMILY_MAX_PEOPLE}): "${FAMILY_ID_PREFIX}N" — e.g. "${FAMILY_ID_PREFIX}4" for four people`,
    `- pet only: "${QUOTE_PRODUCT_IDS.pet}"`,
    `- one person with their pet: "${QUOTE_PRODUCT_IDS.personPet}"`,
    `- one person with N pets (2–${PERSON_PET_MAX_PETS}): "${QUOTE_PRODUCT_IDS.personPet}-N" — e.g. "${QUOTE_PRODUCT_IDS.personPet}-2" for two pets`,
    `- one person with their vehicle (bike, car…): "${QUOTE_PRODUCT_IDS.personVehicle}"`,
    `- one person with any other big object (e.g. sitting on a giant hand): "${QUOTE_PRODUCT_IDS.personObject}"`,
    `Count the people in the approved design; a couple (2 people) uses the catalog couple product, one person alone uses the solo product.`,
    `Corporate / team orders (${pl.corporateMinQty}+ different people, one photo each), more than ${FAMILY_MAX_PEOPLE} people, and combinations not listed (e.g. a couple with a pet, several pets without a person, more than ${PERSON_PET_MAX_PETS} pets): say the team will quote it and hand off with requestHuman — never add up a price yourself.`,
  ].join("\n");
}
