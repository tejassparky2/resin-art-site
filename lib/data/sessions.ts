import "server-only";
import { and, asc, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import type { UIMessage } from "ai";
import { getDb } from "@/lib/db/client";
import { aiUsage, messages, orders, sessions } from "@/lib/db/schema";
import { deriveWorkspace, fallbackTitle, type WorkspaceImage } from "@/lib/workspace";
import type { Attribution } from "@/lib/attribution";
import type { DeliveryAddress } from "@/lib/address";

export type SessionRow = typeof sessions.$inferSelect;

export async function getSession(id: string): Promise<SessionRow | null> {
  const db = await getDb();
  const [row] = await db.select().from(sessions).where(eq(sessions.id, id)).limit(1);
  return row ?? null;
}

/**
 * Make sure the session exists and belongs to this browser. First writer
 * claims it; returns false when another browser already owns it.
 */
export async function claimSession(id: string, ownerId: string, attribution?: Attribution | null): Promise<boolean> {
  const db = await getDb();
  await db.insert(sessions).values({ id, ownerId, attribution: attribution ?? null }).onConflictDoNothing();
  const rows = await db
    .update(sessions)
    .set({
      ownerId: sql`coalesce(${sessions.ownerId}, ${ownerId})`,
      ...(attribution ? { attribution: sql`coalesce(${sessions.attribution}, ${JSON.stringify(attribution)}::jsonb)` } : {}),
    })
    .where(and(eq(sessions.id, id), or(isNull(sessions.ownerId), eq(sessions.ownerId, ownerId))))
    .returning({ id: sessions.id });
  return rows.length > 0;
}

/** Adds fields a chat's saved source doesn't have yet (city, GA visitor); existing values stay. */
export async function addToSessionSource(id: string, extra: Pick<Attribution, "city" | "ga">): Promise<void> {
  const patch = Object.fromEntries(Object.entries(extra).filter(([, v]) => v));
  if (Object.keys(patch).length === 0) return;
  const db = await getDb();
  await db
    .update(sessions)
    .set({ attribution: sql`${JSON.stringify(patch)}::jsonb || ${sessions.attribution}` })
    .where(and(eq(sessions.id, id), sql`${sessions.attribution} is not null`));
}

export async function loadMessages(sessionId: string): Promise<UIMessage[]> {
  const db = await getDb();
  const rows = await db
    .select({ message: messages.message })
    .from(messages)
    .where(eq(messages.sessionId, sessionId))
    // Same seq happens when the AI's reply and a team message are saved in the same moment
    // (22 Nov 2026): the earlier one first, so the order never flips between loads.
    .orderBy(asc(messages.seq), asc(messages.createdAt));
  return rows.map((r) => r.message as UIMessage);
}

/** Upsert the full, ordered message list (idempotent: ids are stable). */
export async function saveMessages(sessionId: string, msgs: UIMessage[]): Promise<void> {
  if (msgs.length === 0) return;
  const db = await getDb();
  await db
    .insert(messages)
    .values(
      msgs.map((m, seq) => ({
        id: m.id || `${sessionId}:${seq}`,
        sessionId,
        seq,
        message: m,
      })),
    )
    .onConflictDoUpdate({
      target: messages.id,
      set: { message: sql`excluded.message`, seq: sql`excluded.seq` },
    });
  await db.update(sessions).set({ updatedAt: new Date() }).where(eq(sessions.id, sessionId));
}

/** True while a reply is being generated (bounded by the chat route's max duration). */
export function isTurnActive(session: Pick<SessionRow, "activeTurnAt"> | null): boolean {
  const startedAt = session?.activeTurnAt ? new Date(session.activeTurnAt).getTime() : 0;
  return startedAt > 0 && Date.now() - startedAt < 6 * 60_000;
}

export async function setActiveTurn(sessionId: string, active: boolean): Promise<void> {
  const db = await getDb();
  await db
    .update(sessions)
    .set({ activeTurnAt: active ? new Date() : null })
    .where(eq(sessions.id, sessionId));
}

export async function saveContact(
  sessionId: string,
  ownerId: string,
  whatsapp: string,
  name?: string,
  attribution?: Attribution | null,
  /** Delivery address from the studio order card (already checked). */
  shipping?: DeliveryAddress,
): Promise<boolean> {
  // The number usually comes before the first message, so the source is saved here too.
  const claimed = await claimSession(sessionId, ownerId, attribution);
  if (!claimed) return false;
  const db = await getDb();
  await db
    .update(sessions)
    .set({
      customerWhatsapp: whatsapp,
      // When this chat became a lead (the first number given), for "lead → first message" minutes.
      leadAt: sql`coalesce(${sessions.leadAt}, now())`,
      ...(name ? { customerName: name } : {}),
      ...(shipping ? { shipping } : {}),
      updatedAt: new Date(),
    })
    .where(eq(sessions.id, sessionId));
  return true;
}

export async function setTitle(sessionId: string, title: string): Promise<void> {
  const db = await getDb();
  await db
    .update(sessions)
    .set({ title })
    .where(and(eq(sessions.id, sessionId), isNull(sessions.title)));
}

export async function flagHandoff(sessionId: string, reason: string, whatsapp?: string) {
  const db = await getDb();
  await db
    .update(sessions)
    .set({
      handoffAt: new Date(),
      handoffReason: reason,
      ...(whatsapp ? { customerWhatsapp: whatsapp } : {}),
    })
    .where(eq(sessions.id, sessionId));
}

export async function recordUsage(
  sessionId: string,
  inputTokens: number,
  outputTokens: number,
  costUsd: number,
): Promise<void> {
  if (inputTokens === 0 && outputTokens === 0) return;
  const db = await getDb();
  await db
    .update(sessions)
    .set({
      inputTokens: sql`${sessions.inputTokens} + ${inputTokens}`,
      outputTokens: sql`${sessions.outputTokens} + ${outputTokens}`,
      costUsd: sql`${sessions.costUsd} + ${costUsd}`,
    })
    .where(eq(sessions.id, sessionId));
  // Per-call record for "AI spend per day" in admin → Analytics.
  const { llmProvider } = await import("@/lib/ai/model");
  await db
    .insert(aiUsage)
    .values({ id: crypto.randomUUID(), sessionId, inputTokens, outputTokens, costUsd, provider: llmProvider(), kind: "chat" })
    .catch(() => {});
}

/**
 * One image call (preview, edit, background removal) with who made it: "openai" runs on the
 * trust's ChatGPT Business API credits, "fal" is paid. Never throws.
 */
export async function recordImageUsage(
  sessionId: string,
  provider: "openai" | "fal",
  costUsd: number,
  tokens: { input?: number; output?: number } = {},
): Promise<void> {
  try {
    const db = await getDb();
    await db.insert(aiUsage).values({
      id: crypto.randomUUID(),
      sessionId,
      inputTokens: tokens.input ?? 0,
      outputTokens: tokens.output ?? 0,
      costUsd,
      provider,
      kind: "image",
    });
  } catch {
    /* spend tracking must never break a render */
  }
}

/**
 * A message tapped/sent within this window (30 minutes) counts once, so WhatsApp + "Followed up"
 * isn't two messages. The database works out the cutoff: a JS Date inside a raw sql`` fragment has
 * no column type and the live Postgres driver refuses it ("Something went wrong" after tapping
 * Followed up, 12 Nov 2026).
 */
const recentFollowUp = sql`now() - interval '30 minutes'`;

/**
 * "Followed up" (dashboard, Telegram, or a team reply in the chat): done for now.
 * It also counts as one message of the follow-up sequence unless one was just recorded.
 */
export async function setFollowedUp(sessionId: string, followedUp: boolean): Promise<void> {
  const db = await getDb();
  if (!followedUp) {
    await db.update(sessions).set({ followedUpAt: null }).where(eq(sessions.id, sessionId));
    return;
  }
  await db
    .update(sessions)
    .set({
      followedUpAt: new Date(),
      followUpCount: sql`case when ${sessions.lastFollowUpAt} is null or ${sessions.lastFollowUpAt} < ${recentFollowUp} then ${sessions.followUpCount} + 1 else ${sessions.followUpCount} end`,
      firstFollowUpAt: sql`coalesce(${sessions.firstFollowUpAt}, now())`,
      lastFollowUpAt: sql`case when ${sessions.lastFollowUpAt} is null or ${sessions.lastFollowUpAt} < ${recentFollowUp} then now() else ${sessions.lastFollowUpAt} end`,
    })
    .where(eq(sessions.id, sessionId));
}

/** The owner tapped WhatsApp on the dashboard: one message of the sequence, and done for now. */
export async function recordFollowUp(sessionId: string): Promise<void> {
  const db = await getDb();
  await db
    .update(sessions)
    .set({
      followedUpAt: new Date(),
      // Tapping twice within 30 minutes is the same message.
      followUpCount: sql`case when ${sessions.lastFollowUpAt} is null or ${sessions.lastFollowUpAt} < ${recentFollowUp} then ${sessions.followUpCount} + 1 else ${sessions.followUpCount} end`,
      firstFollowUpAt: sql`coalesce(${sessions.firstFollowUpAt}, now())`,
      lastFollowUpAt: new Date(),
    })
    .where(eq(sessions.id, sessionId));
}

/** Bought, said no, or asked to stop: no more reminders for this lead. */
export async function stopFollowUps(sessionId: string, stop = true): Promise<void> {
  const db = await getDb();
  await db
    .update(sessions)
    .set(stop ? { followUpStoppedAt: new Date(), followedUpAt: new Date() } : { followUpStoppedAt: null })
    .where(eq(sessions.id, sessionId));
}

/** Remember the message number the owner was reminded about on Telegram. */
export async function markFollowUpReminded(sessionIds: string[], step: number): Promise<void> {
  if (!sessionIds.length) return;
  const db = await getDb();
  await db.update(sessions).set({ followUpReminded: step }).where(inArray(sessions.id, sessionIds));
}

export type SessionListItem = {
  id: string;
  title: string;
  updatedAt: Date;
  messageCount: number;
};

const messageCount = sql<number>`(select count(*)::int from ${messages} m where m.session_id = ${sessions}.id)`;
const firstMessage = sql<UIMessage | null>`(
  select m.message from ${messages} m where m.session_id = ${sessions}.id order by m.seq asc limit 1
)`;

/** A browser's own design sessions, newest first (empty ones skipped). */
export async function listOwnerSessions(ownerId: string | null, limit = 100): Promise<SessionListItem[]> {
  if (!ownerId) return [];
  const db = await getDb();
  const rows = await db
    .select({
      id: sessions.id,
      title: sessions.title,
      updatedAt: sessions.updatedAt,
      messageCount,
      firstMessage,
    })
    .from(sessions)
    .where(eq(sessions.ownerId, ownerId))
    .orderBy(desc(sessions.updatedAt))
    .limit(limit);
  return rows
    .filter((r) => Number(r.messageCount) > 0)
    .map((r) => ({
      id: r.id,
      title: r.title ?? fallbackTitle(r.firstMessage),
      updatedAt: new Date(r.updatedAt),
      messageCount: Number(r.messageCount),
    }));
}

export type GalleryImage = WorkspaceImage & { sessionId: string; sessionTitle: string };

/** Every image across a browser's sessions (uploads + designs). */
export async function listOwnerImages(ownerId: string | null): Promise<GalleryImage[]> {
  if (!ownerId) return [];
  const list = await listOwnerSessions(ownerId, 100);
  if (list.length === 0) return [];
  const db = await getDb();
  const rows = await db
    .select({ sessionId: messages.sessionId, message: messages.message })
    .from(messages)
    .where(inArray(messages.sessionId, list.map((s) => s.id)))
    .orderBy(asc(messages.sessionId), asc(messages.seq));
  const bySession = new Map<string, UIMessage[]>();
  for (const r of rows) {
    const arr = bySession.get(r.sessionId) ?? [];
    arr.push(r.message as UIMessage);
    bySession.set(r.sessionId, arr);
  }
  const gallery: GalleryImage[] = [];
  for (const s of list) {
    const msgs = bySession.get(s.id);
    if (!msgs) continue;
    for (const img of deriveWorkspace(msgs).reverse()) {
      gallery.push({ ...img, sessionId: s.id, sessionTitle: s.title });
    }
  }
  return gallery;
}

/** Recent sessions for the admin list, with usage for the cost column. */
export async function listAllSessions(limit = 200) {
  const db = await getDb();
  const rows = await db
    .select({
      id: sessions.id,
      title: sessions.title,
      customerName: sessions.customerName,
      customerWhatsapp: sessions.customerWhatsapp,
      ownerId: sessions.ownerId,
      updatedAt: sessions.updatedAt,
      createdAt: sessions.createdAt,
      inputTokens: sessions.inputTokens,
      outputTokens: sessions.outputTokens,
      costUsd: sessions.costUsd,
      attribution: sessions.attribution,
      messageCount,
      firstMessage,
      imageOps: sql<{ previews: number; edits: number }>`(
        select jsonb_build_object(
          'previews', count(*) filter (where p ->> 'type' = 'tool-createFigurinePreviews'),
          'edits', count(*) filter (where p ->> 'type' in ('tool-quickEdit','tool-restyleImage','tool-makePrintReady','tool-createSemiRealisticFullBody'))
        )
        from ${messages} m, lateral jsonb_array_elements(m.message -> 'parts') p
        where m.session_id = ${sessions}.id
          and p ->> 'state' in ('output-available', 'output-error')
      )`,
    })
    .from(sessions)
    .orderBy(desc(sessions.updatedAt))
    .limit(limit);
  return rows
    .filter((r) => Number(r.messageCount) > 0)
    .map((r) => ({
      ...r,
      title: r.title ?? fallbackTitle(r.firstMessage),
      messageCount: Number(r.messageCount),
      updatedAt: new Date(r.updatedAt),
      createdAt: new Date(r.createdAt),
      imageOps: {
        previews: Number(r.imageOps?.previews ?? 0),
        edits: Number(r.imageOps?.edits ?? 0),
      },
    }));
}

export type Lead = {
  id: string;
  title: string;
  customerName: string | null;
  whatsapp: string;
  messageCount: number;
  updatedAt: Date;
  handoffAt: Date | null;
  handoffReason: string | null;
  followedUpAt: Date | null;
  /** When the number was given (null for very old chats). */
  leadAt: Date | null;
  /** Follow-up sequence: messages sent so far, first/last, stopped. */
  followUpCount: number;
  firstFollowUpAt: Date | null;
  lastFollowUpAt: Date | null;
  followUpStoppedAt: Date | null;
  /** The message number already reminded about on Telegram. */
  followUpReminded: number;
  /** Where they first came from (null for leads before tracking started). */
  attribution: Attribution | null;
  latestOrder: {
    id: string;
    productName: string;
    sizeLabel: string;
    priceInr: number | null;
    status: string;
    createdAt: Date;
  } | null;
  orderCount: number;
  /** Newest of message activity, handoff and order. */
  activityAt: Date;
};

/**
 * This session's orders: placed from it, or by the same WhatsApp number after
 * the chat started (owner, 20 Nov 2026, order #00027: designed in the studio,
 * then ordered from the shop in another browser, and the Dashboard kept
 * reminding to follow up). A paid one ends the follow-up sequence.
 */
const ownOrder = sql`(o.session_id = ${sessions}.id or (
  ${sessions}.customer_whatsapp is not null
  and length(regexp_replace(${sessions}.customer_whatsapp, '[^0-9]', '', 'g')) >= 10
  and right(regexp_replace(o.whatsapp, '[^0-9]', '', 'g'), 10) = right(regexp_replace(${sessions}.customer_whatsapp, '[^0-9]', '', 'g'), 10)
  and o.created_at >= ${sessions}.created_at
))`;

/** Every session the owner should see on /admin: a captured WhatsApp, an order, or a hand-off to a human (even before the customer leaves a number). */
export async function listLeads(): Promise<Lead[]> {
  const db = await getDb();
  const rows = await db
    .select({
      id: sessions.id,
      title: sessions.title,
      customerName: sessions.customerName,
      customerWhatsapp: sessions.customerWhatsapp,
      updatedAt: sessions.updatedAt,
      handoffAt: sessions.handoffAt,
      handoffReason: sessions.handoffReason,
      followedUpAt: sessions.followedUpAt,
      leadAt: sessions.leadAt,
      followUpCount: sessions.followUpCount,
      firstFollowUpAt: sessions.firstFollowUpAt,
      lastFollowUpAt: sessions.lastFollowUpAt,
      followUpStoppedAt: sessions.followUpStoppedAt,
      followUpReminded: sessions.followUpReminded,
      attribution: sessions.attribution,
      messageCount,
      firstMessage,
      orderCount: sql<number>`(select count(*)::int from ${orders} o where ${ownOrder})`,
      latestOrder: sql<Record<string, unknown> | null>`(
        select jsonb_build_object(
          'id', o.id, 'productName', o.product_name, 'sizeLabel', o.size_label,
          'priceInr', o.price_inr, 'status', o.status, 'whatsapp', o.whatsapp,
          'createdAt', to_char(o.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
        )
        from ${orders} o where ${ownOrder}
        order by o.created_at desc limit 1
      )`,
    })
    .from(sessions)
    .where(
      sql`${sessions.customerWhatsapp} is not null or ${sessions.handoffAt} is not null or exists (select 1 from ${orders} o where o.session_id = ${sessions}.id)`,
    )
    .orderBy(desc(sessions.updatedAt));

  return rows.map((r) => {
    const o = r.latestOrder;
    const latestOrder = o
      ? {
          id: String(o.id),
          productName: String(o.productName),
          sizeLabel: String(o.sizeLabel),
          priceInr: o.priceInr == null ? null : Number(o.priceInr),
          status: String(o.status),
          createdAt: new Date(String(o.createdAt)),
        }
      : null;
    const updatedAt = new Date(r.updatedAt);
    const handoffAt = r.handoffAt ? new Date(r.handoffAt) : null;
    let activityAt = updatedAt;
    if (handoffAt && handoffAt > activityAt) activityAt = handoffAt;
    if (latestOrder && latestOrder.createdAt > activityAt) activityAt = latestOrder.createdAt;
    return {
      id: r.id,
      title: r.title ?? fallbackTitle(r.firstMessage),
      customerName: r.customerName,
      whatsapp: r.customerWhatsapp ?? (o ? String(o.whatsapp) : ""),
      messageCount: Number(r.messageCount),
      updatedAt,
      handoffAt,
      handoffReason: r.handoffReason,
      followedUpAt: r.followedUpAt ? new Date(r.followedUpAt) : null,
      leadAt: r.leadAt ? new Date(r.leadAt) : null,
      followUpCount: Number(r.followUpCount ?? 0),
      firstFollowUpAt: r.firstFollowUpAt ? new Date(r.firstFollowUpAt) : null,
      lastFollowUpAt: r.lastFollowUpAt ? new Date(r.lastFollowUpAt) : null,
      followUpStoppedAt: r.followUpStoppedAt ? new Date(r.followUpStoppedAt) : null,
      followUpReminded: Number(r.followUpReminded ?? 0),
      attribution: r.attribution ?? null,
      latestOrder,
      orderCount: Number(r.orderCount),
      activityAt,
    };
  });
}
