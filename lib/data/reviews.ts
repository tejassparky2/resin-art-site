import "server-only";
import { and, avg, count, desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { reviews } from "@/lib/db/schema";

export type ReviewRow = typeof reviews.$inferSelect;
export type RatingSummary = { average: number; count: number };

export async function createReview(r: typeof reviews.$inferInsert): Promise<void> {
  const db = await getDb();
  await db.insert(reviews).values(r);
}

/** Approved reviews, newest first (a product's, or all of them). */
export async function listApprovedReviews(opts: { productId?: string; limit?: number } = {}): Promise<ReviewRow[]> {
  const db = await getDb();
  return db
    .select()
    .from(reviews)
    .where(and(eq(reviews.status, "approved"), opts.productId ? eq(reviews.productId, opts.productId) : undefined))
    .orderBy(desc(reviews.approvedAt), desc(reviews.createdAt))
    .limit(opts.limit ?? 50);
}

export async function ratingSummary(productId?: string): Promise<RatingSummary> {
  const db = await getDb();
  const [r] = await db
    .select({ average: avg(reviews.rating), count: count() })
    .from(reviews)
    .where(and(eq(reviews.status, "approved"), productId ? eq(reviews.productId, productId) : undefined));
  return { average: Number(r?.average ?? 0), count: Number(r?.count ?? 0) };
}

/**
 * How many approved reviews gave each star rating, for the "5★ ▇▇▇ 4" breakdown.
 * Index 0 is 1 star … index 4 is 5 stars. A product's, or all of them.
 */
export async function ratingCounts(productId?: string): Promise<number[]> {
  const db = await getDb();
  const rows = await db
    .select({ rating: reviews.rating, count: count() })
    .from(reviews)
    .where(and(eq(reviews.status, "approved"), productId ? eq(reviews.productId, productId) : undefined))
    .groupBy(reviews.rating);
  const counts = [0, 0, 0, 0, 0];
  for (const r of rows) if (r.rating >= 1 && r.rating <= 5) counts[r.rating - 1] += Number(r.count);
  return counts;
}

/** Approved-review stars for every product (catalog cards). */
export async function ratingsByProduct(): Promise<Map<string, RatingSummary>> {
  const db = await getDb();
  const rows = await db
    .select({ productId: reviews.productId, average: avg(reviews.rating), count: count() })
    .from(reviews)
    .where(eq(reviews.status, "approved"))
    .groupBy(reviews.productId);
  return new Map(rows.filter((r) => r.productId).map((r) => [r.productId!, { average: Number(r.average), count: Number(r.count) }]));
}

export async function getReviewForOrder(orderId: string): Promise<ReviewRow | null> {
  const db = await getDb();
  const [row] = await db.select().from(reviews).where(eq(reviews.orderId, orderId)).limit(1);
  return row ?? null;
}

export async function listReviewsAdmin(): Promise<ReviewRow[]> {
  const db = await getDb();
  return db
    .select()
    .from(reviews)
    .orderBy(sql`case ${reviews.status} when 'pending' then 0 when 'approved' then 1 else 2 end`, desc(reviews.createdAt))
    .limit(500);
}

export async function setReviewStatus(id: string, status: ReviewRow["status"]): Promise<void> {
  const db = await getDb();
  const [row] = await db.select({ approvedAt: reviews.approvedAt }).from(reviews).where(eq(reviews.id, id)).limit(1);
  await db
    .update(reviews)
    .set({ status, ...(status === "approved" && !row?.approvedAt ? { approvedAt: new Date() } : {}) })
    .where(eq(reviews.id, id));
}

export async function setReviewReply(id: string, reply: string): Promise<void> {
  const db = await getDb();
  await db.update(reviews).set({ reply }).where(eq(reviews.id, id));
}

export async function setReviewProof(id: string, proofUrl: string | null): Promise<void> {
  const db = await getDb();
  await db.update(reviews).set({ proofUrl }).where(eq(reviews.id, id));
}

export async function deleteReview(id: string): Promise<void> {
  const db = await getDb();
  await db.delete(reviews).where(eq(reviews.id, id));
}

export async function pendingReviewCount(): Promise<number> {
  const db = await getDb();
  const [r] = await db.select({ n: count() }).from(reviews).where(eq(reviews.status, "pending"));
  return Number(r?.n ?? 0);
}

