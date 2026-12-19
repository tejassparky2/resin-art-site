import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { settings, sessions } from "@/lib/db/schema";

/**
 * Visitors the owner blocked from the studio (owner, 2 Dec 2026: "Please block
 * him from studio"). Stored in the settings row "studio_blocks" as
 * { ownerIds: [browser ids], phones: [WhatsApp numbers] }. A blocked browser or
 * number can't chat, upload photos or leave a number in the studio.
 */
export type StudioBlocks = { ownerIds: string[]; phones: string[] };

export const STUDIO_BLOCKED_MESSAGE = "The design studio isn't available for you. Please contact us directly.";

/** Last 10 digits, so +91 98765 00001 and 9876500001 match. */
export const phoneKey = (p: string | null | undefined) => (p ?? "").replace(/\D/g, "").slice(-10);

export function isBlockedBy(blocks: StudioBlocks, who: { ownerId?: string | null; phones?: (string | null | undefined)[] }): boolean {
  if (who.ownerId && blocks.ownerIds.includes(who.ownerId)) return true;
  const blocked = new Set(blocks.phones.map(phoneKey).filter((k) => k.length === 10));
  return (who.phones ?? []).some((p) => blocked.has(phoneKey(p)));
}

export async function getStudioBlocks(): Promise<StudioBlocks> {
  try {
    const db = await getDb();
    const [row] = await db.select().from(settings).where(eq(settings.key, "studio_blocks")).limit(1);
    const v = (row?.value ?? {}) as Partial<StudioBlocks>;
    return { ownerIds: Array.isArray(v.ownerIds) ? v.ownerIds.map(String) : [], phones: Array.isArray(v.phones) ? v.phones.map(String) : [] };
  } catch {
    return { ownerIds: [], phones: [] };
  }
}

/** True when this browser, the number given, or any number this browser left before is blocked. */
export async function isStudioBlocked(ownerId: string | null, phone?: string | null): Promise<boolean> {
  const blocks = await getStudioBlocks();
  if (!blocks.ownerIds.length && !blocks.phones.length) return false;
  if (isBlockedBy(blocks, { ownerId, phones: [phone] })) return true;
  if (!ownerId || !blocks.phones.length) return false;
  const db = await getDb();
  const rows = await db.select({ w: sessions.customerWhatsapp }).from(sessions).where(eq(sessions.ownerId, ownerId));
  return isBlockedBy(blocks, { phones: rows.map((r) => r.w) });
}

/** Admin → Design chats: block (or unblock) the browser and number behind one chat. */
export async function setStudioBlock(sessionId: string, block: boolean): Promise<boolean> {
  const db = await getDb();
  const [s] = await db.select({ ownerId: sessions.ownerId, w: sessions.customerWhatsapp }).from(sessions).where(eq(sessions.id, sessionId)).limit(1);
  if (!s) return false;
  const cur = await getStudioBlocks();
  const phone = phoneKey(s.w);
  const next: StudioBlocks = block
    ? {
        ownerIds: s.ownerId && !cur.ownerIds.includes(s.ownerId) ? [...cur.ownerIds, s.ownerId] : cur.ownerIds,
        phones: phone.length === 10 && !cur.phones.map(phoneKey).includes(phone) ? [...cur.phones, phone] : cur.phones,
      }
    : { ownerIds: cur.ownerIds.filter((o) => o !== s.ownerId), phones: cur.phones.filter((p) => phone.length !== 10 || phoneKey(p) !== phone) };
  await db
    .insert(settings)
    .values({ key: "studio_blocks", value: next })
    .onConflictDoUpdate({ target: settings.key, set: { value: next, updatedAt: new Date() } });
  return true;
}
