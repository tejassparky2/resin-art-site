import "server-only";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { corporateEnquiries } from "@/lib/db/schema";

export type CorporateEnquiryRow = typeof corporateEnquiries.$inferSelect;

export async function createCorporateEnquiry(e: typeof corporateEnquiries.$inferInsert): Promise<void> {
  const db = await getDb();
  await db.insert(corporateEnquiries).values(e);
}

/** Newest first, for the admin. */
export async function listCorporateEnquiries(limit = 200): Promise<CorporateEnquiryRow[]> {
  const db = await getDb();
  return db.select().from(corporateEnquiries).orderBy(desc(corporateEnquiries.createdAt)).limit(limit);
}

export async function setCorporateStatus(id: string, status: CorporateEnquiryRow["status"]): Promise<void> {
  const db = await getDb();
  await db.update(corporateEnquiries).set({ status }).where(eq(corporateEnquiries.id, id));
}
