import "server-only";
import { desc, eq, sql } from "drizzle-orm";
import { adChannel, adOf, type Attribution } from "@/lib/attribution";
import { getDb } from "@/lib/db/client";
import { sessions, settings } from "@/lib/db/schema";
import type { OrderRow } from "@/lib/data/orders";
import { getSettings } from "@/lib/data/site";
import { errStr, log } from "@/lib/log";
import { isAdsSendTo } from "@/lib/google-ads-tag";

/**
 * Teaching Google Ads who buys (owner, 5 Nov 2026: "change Google from
 * clicks to conversions").
 *
 * - Leads: the studio sends the GA4 event `studio_lead` when a customer gives
 *   their WhatsApp number (browser, components/studio/studio.tsx).
 * - Sales: when a Google Ads visitor pays in ANOTHER browser (the website link
 *   opened inside WhatsApp, or a later normal search), GA4 would credit the
 *   sale to WhatsApp/direct and Google Ads would never see it. The order is
 *   matched to the ad by WhatsApp number (adTouchByPhone), and this server
 *   sends the purchase to GA4 (Measurement Protocol) as the GA visitor who
 *   clicked the ad — saved when they gave their number in the studio. The
 *   order page then skips its own GA4 purchase for that order, so it counts once.
 */

const KEY = "google";

export type GaIds = { cid: string; sid?: string };
type GoogleConfig = {
  mpSecret: string;
  /** Google Ads lead conversion, AW-<id>/<label> (public; "" = off). See lib/google-ads-tag.ts. */
  adsLeadSendTo?: string;
  last?: { at: string; ok: boolean; orderNumber?: number; error?: string };
};

async function getGoogleConfig(): Promise<GoogleConfig> {
  const db = await getDb();
  const [row] = await db.select().from(settings).where(eq(settings.key, KEY)).limit(1);
  return { mpSecret: "", ...((row?.value as Partial<GoogleConfig>) ?? {}) };
}

async function saveGoogleConfig(patch: Partial<GoogleConfig>): Promise<void> {
  const db = await getDb();
  const next = { ...(await getGoogleConfig()), ...patch };
  await db
    .insert(settings)
    .values({ key: KEY, value: next })
    .onConflictDoUpdate({ target: settings.key, set: { value: next, updatedAt: new Date() } });
}

export const isMpSecret = (v: string) => /^[A-Za-z0-9_-]{10,64}$/.test(v);

export async function saveMeasurementSecret(secret: string): Promise<void> {
  await saveGoogleConfig({ mpSecret: secret });
}

export async function saveAdsLeadSendTo(sendTo: string): Promise<void> {
  await saveGoogleConfig({ adsLeadSendTo: sendTo });
}

/** For the page layout: the Google Ads lead conversion to fire, or "". */
export async function adsLeadSendTo(): Promise<string> {
  const v = (await getGoogleConfig()).adsLeadSendTo ?? "";
  return isAdsSendTo(v) ? v : "";
}

/** What Admin → Ads shows (never the secret itself). */
export async function googleLearningStatus(): Promise<{ measurementId: string; hasSecret: boolean; adsLeadSendTo: string; last: GoogleConfig["last"] | null }> {
  const [c, s] = await Promise.all([getGoogleConfig(), getSettings()]);
  const sendTo = c.adsLeadSendTo ?? "";
  return { measurementId: s.ga4Id, hasSecret: Boolean(c.mpSecret), adsLeadSendTo: isAdsSendTo(sendTo) ? sendTo : "", last: c.last ?? null };
}

/**
 * The GA4 visitor in this browser, from Google's own cookies:
 *   _ga            = GA1.1.<random>.<first-seen>        → client id "<random>.<first-seen>"
 *   _ga_<stream>   = GS1.1.<session>.… or GS2.1.s<session>$o…  → session id
 */
export function gaIdsFromCookies(get: (name: string) => string | undefined, measurementId: string): GaIds | null {
  const ga = get("_ga") ?? "";
  const m = /^GA\d\.\d+\.(\d{5,20}\.\d{5,20})$/.exec(ga.trim());
  if (!m) return null;
  const stream = measurementId.replace(/^G-/i, "");
  const gs = (get(`_ga_${stream}`) ?? "").trim();
  const sid = /^GS1\.\d+\.(\d{5,20})\./.exec(gs)?.[1] ?? /^GS2\.\d+\.s(\d{5,20})/.exec(gs)?.[1];
  return sid ? { cid: m[1], sid } : { cid: m[1] };
}

const last10 = (phone: string) => phone.replace(/\D/g, "").slice(-10);

/**
 * The GA visitor to report a sale as: only for orders credited to a Google ad
 * by WhatsApp number (paid in another browser), and only when that number
 * gave it in the studio from a browser with Google Analytics.
 */
export async function gaVisitorForOrder(order: Pick<OrderRow, "attribution" | "whatsapp" | "createdAt">): Promise<GaIds | null> {
  const ad = adOf(order.attribution as Attribution | null);
  if (!ad || ad.via !== "phone" || adChannel(ad.source) !== "Google") return null;
  const digits = last10(order.whatsapp ?? "");
  if (digits.length < 10) return null;
  const db = await getDb();
  const rows = await db
    .select({ a: sessions.attribution })
    .from(sessions)
    .where(sql`right(regexp_replace(${sessions.customerWhatsapp}, '\\D', '', 'g'), 10) = ${digits} and ${sessions.attribution}->'ga'->>'cid' is not null`)
    .orderBy(desc(sessions.updatedAt))
    .limit(10);
  const ga = rows.map((r) => (r.a as Attribution | null)?.ga).find((g): g is GaIds => Boolean(g?.cid));
  return ga ?? null;
}

/** Does the server report this order's purchase to GA4 (so the order page must not)? */
export async function serverReportsPurchase(order: Pick<OrderRow, "attribution" | "whatsapp" | "createdAt">): Promise<boolean> {
  const [c, s] = await Promise.all([getGoogleConfig(), getSettings()]);
  if (!c.mpSecret || !/^G-[A-Z0-9]{4,20}$/.test(s.ga4Id)) return false;
  return Boolean(await gaVisitorForOrder(order).catch(() => null));
}

const orderValue = (o: Pick<OrderRow, "priceInr" | "items">) => o.priceInr ?? (o.items ?? []).reduce((n, i) => n + i.unitPriceInr * i.qty, 0);

/** Send a paid order to GA4 as the ad visitor. Never throws. */
export async function reportPurchaseToGoogle(order: OrderRow): Promise<"sent" | "skipped" | "failed"> {
  try {
    const [c, s] = await Promise.all([getGoogleConfig(), getSettings()]);
    if (!c.mpSecret || !/^G-[A-Z0-9]{4,20}$/.test(s.ga4Id)) return "skipped";
    const ga = await gaVisitorForOrder(order);
    if (!ga) return "skipped";
    const items = order.items?.length
      ? order.items.map((i) => ({ item_id: i.productId, item_name: i.productName, item_variant: i.sizeLabel, price: i.unitPriceInr, quantity: i.qty }))
      : [{ item_id: order.productId ?? "custom", item_name: order.productName, item_variant: order.sizeLabel ?? undefined, price: order.priceInr ?? 0, quantity: 1 }];
    const body = {
      client_id: ga.cid,
      timestamp_micros: Date.now() * 1000,
      events: [
        {
          name: "purchase",
          params: {
            // Same transaction id as the order page's browser purchase.
            transaction_id: order.id,
            currency: "INR",
            value: orderValue(order),
            items,
            engagement_time_msec: 100,
            ...(ga.sid ? { session_id: ga.sid } : {}),
          },
        },
      ],
    };
    const url = `https://www.google-analytics.com/mp/collect?measurement_id=${encodeURIComponent(s.ga4Id)}&api_secret=${encodeURIComponent(c.mpSecret)}`;
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(8_000) });
    // GA4 answers 2xx even for events it drops; a non-2xx means a wrong id or secret.
    const ok = res.ok;
    await saveGoogleConfig({ last: { at: new Date().toISOString(), ok, orderNumber: order.orderNumber, ...(ok ? {} : { error: `Google answered HTTP ${res.status}` }) } });
    log(ok ? "info" : "warn", "ga4_purchase_sent", { orderId: order.id, ok, status: res.status });
    return ok ? "sent" : "failed";
  } catch (err) {
    log("warn", "ga4_purchase_failed", { orderId: order.id, error: errStr(err) });
    await saveGoogleConfig({ last: { at: new Date().toISOString(), ok: false, orderNumber: order.orderNumber, error: errStr(err).slice(0, 200) } }).catch(() => {});
    return "failed";
  }
}
