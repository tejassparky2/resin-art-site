import "server-only";
import { createHmac } from "node:crypto";
import { and, eq, gt, lt } from "drizzle-orm";
import type { Attribution } from "@/lib/attribution";
import { getDb } from "@/lib/db/client";
import { orders, sessions, sourceHints } from "@/lib/db/schema";
import { errStr, log } from "@/lib/log";

/**
 * Keeps a visitor's real source when they switch apps on the same phone.
 *
 * A customer finds the shop in ChatGPT (Chrome), then opens the design link in
 * WhatsApp's own browser, or comes back next day in Safari. Each app has its
 * own cookies and WhatsApp sends no referrer, so the second visit looks
 * "Direct". We remember known arrivals under a one-way hash of
 *   network (IPv6: the /64 block, which on Indian mobile networks is
 *   per-phone; IPv4: the exact address) + device type (Android / iPhone with
 *   iOS version / Windows / Mac…)
 * and give a later Direct visit with the same hash that source. IPv4 is
 * often shared by many people on mobile data (carrier NAT), so it gets a much
 * shorter window. Nothing here stores an IP address.
 */

const V6_WINDOW_MS = 72 * 3600 * 1000;
const V4_WINDOW_MS = 12 * 3600 * 1000;
const KEEP_MS = 72 * 3600 * 1000;

/** "android" | "ios-18_1" | "ipad-18_1" | "windows" | "mac" | "linux" | "other" */
export function deviceSignature(ua: string | null | undefined): string {
  const u = ua ?? "";
  const ios = u.match(/\b(iPhone|iPad|iPod)\b.*?\bOS (\d+)(?:_(\d+))?/);
  if (ios) return `${ios[1] === "iPad" ? "ipad" : "ios"}-${ios[2]}_${ios[3] ?? "0"}`;
  if (/Android/.test(u)) return /Mobile/.test(u) ? "android" : "android-tablet";
  if (/Windows/.test(u)) return "windows";
  if (/Macintosh|Mac OS X/.test(u)) return "mac";
  if (/CrOS/.test(u)) return "chromeos";
  if (/Linux/.test(u)) return "linux";
  return "other";
}

/** Network part of an address: the /64 for IPv6, the full address for IPv4. */
export function networkPart(ip: string | null | undefined): { part: string; v6: boolean } | null {
  const a = (ip ?? "").trim().toLowerCase();
  if (!a || a === "local" || a === "unknown") return null;
  if (a.includes(":")) {
    // Expand "::" so equal blocks compare equal, then keep the first 4 groups.
    const [head, tail = ""] = a.split("::");
    const h = head ? head.split(":") : [];
    const t = tail ? tail.split(":") : [];
    const groups = a.includes("::") ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill("0"), ...t] : h;
    return { part: groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":"), v6: true };
  }
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(a) ? { part: a, v6: false } : null;
}

function secret(): string {
  return process.env.ADMIN_SESSION_SECRET || `yi3d-src:${process.env.ADMIN_PASSWORD ?? ""}`;
}

export function hintKey(ip: string | null | undefined, ua: string | null | undefined): { key: string; v6: boolean } | null {
  const net = networkPart(ip);
  if (!net) return null;
  const key = createHmac("sha256", secret()).update(`${net.part}|${deviceSignature(ua)}`).digest("hex").slice(0, 40);
  return { key, v6: net.v6 };
}

/** Remember a known (non-Direct) arrival for this connection + device. */
export async function rememberSource(ip: string | null, ua: string | null, a: Attribution, visitorId?: string | null): Promise<void> {
  if (a.source === "Direct" || a.matched) return;
  const k = hintKey(ip, ua);
  if (!k) return;
  try {
    const db = await getDb();
    await db
      .insert(sourceHints)
      .values({ key: k.key, attribution: a, visitorId: visitorId ?? null, ts: new Date() })
      .onConflictDoUpdate({ target: sourceHints.key, set: { attribution: a, ts: new Date(), ...(visitorId ? { visitorId } : {}) } });
    if (Math.random() < 0.05) await db.delete(sourceHints).where(lt(sourceHints.ts, new Date(Date.now() - KEEP_MS)));
  } catch (err) {
    log("warn", "source_hint_save_failed", { err: errStr(err) });
  }
}

/** A recent known source for this connection + device, if any. */
export async function recallSource(ip: string | null, ua: string | null): Promise<{ attribution: Attribution; visitorId: string | null } | null> {
  const k = hintKey(ip, ua);
  if (!k) return null;
  try {
    const db = await getDb();
    const since = new Date(Date.now() - (k.v6 ? V6_WINDOW_MS : V4_WINDOW_MS));
    const [row] = await db.select().from(sourceHints).where(and(eq(sourceHints.key, k.key), gt(sourceHints.ts, since))).limit(1);
    return row ? { attribution: { ...row.attribution, matched: "device" }, visitorId: row.visitorId } : null;
  } catch (err) {
    log("warn", "source_hint_read_failed", { err: errStr(err) });
    return null;
  }
}

/** The source a design link (/s/<id>) was started from, when it was a known one. */
export async function designLinkSource(path: string): Promise<Attribution | null> {
  const id = path.match(/^\/s\/([0-9a-f-]{36})/i)?.[1];
  if (!id) return null;
  try {
    const db = await getDb();
    const [row] = await db.select({ a: sessions.attribution }).from(sessions).where(eq(sessions.id, id)).limit(1);
    return row?.a && row.a.source !== "Direct" ? { ...row.a, matched: "design" } : null;
  } catch {
    return null;
  }
}

/** The source an order page (/order/<id>) belongs to: the order's own, when it is a known one. */
export async function orderLinkSource(path: string): Promise<Attribution | null> {
  const id = path.match(/^\/order\/([0-9a-f-]{36})/i)?.[1];
  if (!id) return null;
  try {
    const db = await getDb();
    const [row] = await db.select({ a: orders.attribution }).from(orders).where(eq(orders.id, id)).limit(1);
    return row?.a && row.a.source !== "Direct" ? { ...row.a, matched: "design" } : null;
  } catch {
    return null;
  }
}

/**
 * Final source for a request: a known source is remembered; a Direct one is
 * upgraded from the design link being viewed, or from the same phone's recent
 * known arrival.
 */
export async function resolveSource(
  a: Attribution | null,
  ctx: { ip: string | null; ua: string | null; path?: string; visitorId?: string | null },
): Promise<{ attribution: Attribution | null; visitorId: string | null; upgraded: boolean }> {
  if (a && a.source !== "Direct") {
    await rememberSource(ctx.ip, ctx.ua, a, ctx.visitorId);
    return { attribution: a, visitorId: null, upgraded: false };
  }
  // A recovered source replaces "Direct", but an ad click already recorded on this browser stays.
  const keepAd = a?.ad ? { ad: a.ad } : {};
  // A design link or an order page (e.g. back from the payment page) carries its own source.
  const design = ctx.path ? ((await designLinkSource(ctx.path)) ?? (await orderLinkSource(ctx.path))) : null;
  if (design) return { attribution: { ...design, at: a?.at ?? design.at, ...keepAd }, visitorId: null, upgraded: true };
  const hint = await recallSource(ctx.ip, ctx.ua);
  if (hint) return { attribution: { ...hint.attribution, ...keepAd }, visitorId: hint.visitorId, upgraded: true };
  return { attribution: a, visitorId: null, upgraded: false };
}
