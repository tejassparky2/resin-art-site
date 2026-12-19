import "server-only";
import { isSparky } from "@/lib/theme";
import { withInches } from "@/lib/utils";
import { asc, desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { faqs, galleryItems, products, settings } from "@/lib/db/schema";
import {
  DEFAULT_SETTINGS,
  type Faq,
  type GalleryItem,
  type NewGalleryItem,
  type Product,
  type SiteSettings,
} from "@/lib/site-types";
import {
  EMPTY_POLICY,
  POLICY_PAGES,
  type PolicyPage,
  type PolicyPages,
  type PolicySlug,
} from "@/lib/policies";

export async function getSettings(): Promise<SiteSettings> {
  const db = await getDb();
  const [row] = await db.select().from(settings).where(eq(settings.key, "site")).limit(1);
  const stored = (row?.value as Partial<SiteSettings>) ?? {};
  // Nested: a saved price list missing a newer field still gets its default.
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    priceList: { ...DEFAULT_SETTINGS.priceList, ...(stored.priceList ?? {}) },
    costs: { ...DEFAULT_SETTINGS.costs, ...(stored.costs ?? {}) },
  };
}

export async function saveSettings(patch: Partial<SiteSettings>): Promise<SiteSettings> {
  const db = await getDb();
  const next = { ...(await getSettings()), ...patch };
  await db
    .insert(settings)
    .values({ key: "site", value: next })
    .onConflictDoUpdate({ target: settings.key, set: { value: next, updatedAt: new Date() } });
  return next;
}

function toProduct(row: typeof products.$inferSelect): Product {
  return {
    id: row.id,
    name: row.name,
    tagline: row.tagline,
    description: row.description,
    imageUrl: row.imageUrl,
    images: row.images ?? [],
    sizes: row.sizes,
    aiNotes: row.aiNotes,
    active: row.active,
    sortOrder: row.sortOrder,
  };
}

export async function listProducts(opts: { includeInactive?: boolean } = {}): Promise<Product[]> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(products)
    .where(opts.includeInactive ? undefined : eq(products.active, true))
    .orderBy(asc(products.sortOrder), asc(products.name));
  return rows.map(toProduct);
}

/** When each product was last saved (id → date): a real date for the sitemap's lastmod. */
export async function productUpdatedAt(): Promise<Map<string, Date>> {
  const db = await getDb();
  const rows = await db.select({ id: products.id, updatedAt: products.updatedAt }).from(products);
  return new Map(rows.map((r) => [r.id, r.updatedAt]));
}

export async function getProduct(id: string): Promise<Product | null> {
  const db = await getDb();
  const [row] = await db.select().from(products).where(eq(products.id, id)).limit(1);
  return row ? toProduct(row) : null;
}

export async function upsertProduct(p: Product): Promise<void> {
  const db = await getDb();
  const values = { ...p, updatedAt: new Date() };
  await db
    .insert(products)
    .values(values)
    .onConflictDoUpdate({ target: products.id, set: values });
}

export async function deleteProduct(id: string): Promise<void> {
  const db = await getDb();
  await db.delete(products).where(eq(products.id, id));
}

/**
 * Gallery for public pages. Sparky3D Craft Co's gallery still holds pieces
 * copied from Yours3D, so the Sparky site shows none until Darshan adds his own
 * (then drop this check).
 */
export async function listPublicGallery() {
  return isSparky() ? [] : listGalleryForDisplay();
}

/** Gallery for customer pages: sizes in titles and captions also in inches ("15 cm (5.9 in)"), as buyers search by inch (19 Dec 2026). Admin keeps the raw text. */
export async function listGalleryForDisplay(): Promise<GalleryItem[]> {
  const items = await listGallery();
  return items.map((g) => ({ ...g, title: g.title ? withInches(g.title) : g.title, caption: g.caption ? withInches(g.caption) : g.caption }));
}

export async function listGallery(): Promise<GalleryItem[]> {
  const db = await getDb();
  return db
    .select({
      id: galleryItems.id,
      imageUrl: galleryItems.imageUrl,
      title: galleryItems.title,
      caption: galleryItems.caption,
      sortOrder: galleryItems.sortOrder,
      city: galleryItems.city,
      productId: galleryItems.productId,
      orderId: galleryItems.orderId,
      consentAt: galleryItems.consentAt,
      createdAt: galleryItems.createdAt,
    })
    .from(galleryItems)
    // Newest first within the same sort order ("Recent orders").
    .orderBy(asc(galleryItems.sortOrder), desc(galleryItems.createdAt));
}

export async function addGalleryItem(item: NewGalleryItem): Promise<void> {
  const db = await getDb();
  await db.insert(galleryItems).values({ id: crypto.randomUUID(), ...item });
}

export async function updateGalleryItem(
  id: string,
  patch: Partial<Pick<GalleryItem, "title" | "caption" | "sortOrder" | "city">>,
): Promise<void> {
  const db = await getDb();
  await db.update(galleryItems).set(patch).where(eq(galleryItems.id, id));
}

export async function deleteGalleryItem(id: string): Promise<void> {
  const db = await getDb();
  await db.delete(galleryItems).where(eq(galleryItems.id, id));
}

export async function listFaqs(): Promise<Faq[]> {
  const db = await getDb();
  return db
    .select({ id: faqs.id, question: faqs.question, answer: faqs.answer, sortOrder: faqs.sortOrder })
    .from(faqs)
    .orderBy(asc(faqs.sortOrder), asc(faqs.createdAt));
}

export async function upsertFaq(f: Faq): Promise<void> {
  const db = await getDb();
  await db
    .insert(faqs)
    .values(f)
    .onConflictDoUpdate({
      target: faqs.id,
      set: { question: f.question, answer: f.answer, sortOrder: f.sortOrder },
    });
}

export async function deleteFaq(id: string): Promise<void> {
  const db = await getDb();
  await db.delete(faqs).where(eq(faqs.id, id));
}

// ---------------------------------------------------------------- policy pages

export async function getPolicies(): Promise<PolicyPages> {
  const db = await getDb();
  const [row] = await db.select().from(settings).where(eq(settings.key, "policies")).limit(1);
  const stored = (row?.value as Partial<PolicyPages>) ?? {};
  return Object.fromEntries(
    POLICY_PAGES.map((p) => [p.slug, { ...EMPTY_POLICY, ...(stored[p.slug] ?? {}) }]),
  ) as PolicyPages;
}

export async function savePolicy(slug: PolicySlug, page: Omit<PolicyPage, "updatedAt">): Promise<void> {
  const db = await getDb();
  const next = { ...(await getPolicies()), [slug]: { ...page, updatedAt: new Date().toISOString() } };
  await db
    .insert(settings)
    .values({ key: "policies", value: next })
    .onConflictDoUpdate({ target: settings.key, set: { value: next, updatedAt: new Date() } });
}

/** Published policy pages only (for the footer, pages and the assistant). */
export async function getPublishedPolicies(): Promise<{ slug: PolicySlug; title: string; body: string }[]> {
  const all = await getPolicies();
  return POLICY_PAGES.filter((p) => all[p.slug].published && all[p.slug].body.trim()).map((p) => ({
    slug: p.slug,
    title: p.title,
    body: all[p.slug].body,
  }));
}
