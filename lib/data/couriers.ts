import "server-only";
import { eq } from "drizzle-orm";
import { DEFAULT_COURIERS, type Courier } from "@/lib/couriers";
import { getDb } from "@/lib/db/client";
import { settings } from "@/lib/db/schema";

const KEY = "couriers";

export async function listCouriers(): Promise<Courier[]> {
  const db = await getDb();
  const [row] = await db.select().from(settings).where(eq(settings.key, KEY)).limit(1);
  return Array.isArray(row?.value) ? (row.value as Courier[]) : DEFAULT_COURIERS;
}

export async function saveCouriers(value: Courier[]): Promise<void> {
  const db = await getDb();
  await db.insert(settings).values({ key: KEY, value }).onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: new Date() } });
}
