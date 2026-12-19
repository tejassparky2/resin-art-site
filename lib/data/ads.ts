import "server-only";
import { isRefunded, netValue } from "@/lib/order-status";
import { and, desc, gte, isNotNull, lt, lte, or, sql, eq } from "drizzle-orm";
import { adChannel, adOf, cleanCity, landingPage, type AdTouch, type Attribution } from "@/lib/attribution";
import { getDb } from "@/lib/db/client";
import { adSpend, orders, sessions, type OrderItem } from "@/lib/db/schema";
import type { Range } from "@/lib/data/analytics";
import type { ClickLead } from "@/lib/google-ads-upload";

/**
 * Admin → Ads: what paid ads (Google Ads, Meta ads) bring in.
 *
 * - Visits and on-site actions come from analytics sessions that started
 *   from an ad click (medium "ad": gclid, or utm_medium=cpc/paid/ad…).
 * - Leads and orders are credited when the visitor's browser recorded an ad
 *   click (attribution.ad, kept for 90 days next to the first-touch source),
 *   so an order placed days after the click still counts.
 * - Spend (ad_spend), for cost per lead / order: read every morning from
 *   Google Ads and Meta Ads Manager in the owner's Chrome and sent to
 *   /api/ad-spend/sync (one row per channel and day), or typed in by hand.
 */

export type AdChannelFilter = "all" | "Google" | "Meta";
export const AD_CHANNELS: AdChannelFilter[] = ["all", "Google", "Meta"];

const IST_MS = 5.5 * 60 * 60 * 1000;
/** India date (YYYY-MM-DD) of an instant. */
export const istDay = (d: Date | number) => new Date(new Date(d).getTime() + IST_MS).toISOString().slice(0, 10);

const matches = (source: string, channel: AdChannelFilter) => channel === "all" || adChannel(source) === channel;

type Row = Record<string, unknown>;
async function q<T extends Row>(query: ReturnType<typeof sql>): Promise<T[]> {
  const db = await getDb();
  const res = (await db.execute(query)) as unknown;
  return (Array.isArray(res) ? res : ((res as { rows?: T[] }).rows ?? [])) as T[];
}
const n = (v: unknown) => Number(v ?? 0) || 0;

// ---------------------------------------------------------------- visits

export type AdSession = {
  source: string;
  term: string | null;
  landing: string;
  /** From Cloudflare (null when it didn't say). */
  city: string | null;
  day: string;
  viewedProduct: boolean;
  addedToCart: boolean;
  checkout: boolean;
  preview: boolean;
  whatsapp: boolean;
  corporateLead: boolean;
  bounced: boolean;
  startedAt: Date;
  pages: number;
  /** First event → last event (incl. leaving the page); null when only one event was recorded. */
  seconds: number | null;
};

async function adSessions(from: Date, to: Date, channel: AdChannelFilter): Promise<AdSession[]> {
  const rows = await q(sql`
    select
      (array_agg(source order by ts))[1] as src,
      (array_agg(medium order by ts))[1] as med,
      (array_agg(term order by ts))[1] as term,
      (array_agg(path order by ts))[1] as landing,
      (array_agg(city order by ts) filter (where city is not null and city <> ''))[1] as city,
      min(ts) as start,
      count(*) filter (where name = 'page_view') as pv,
      count(*) filter (where name <> 'page_leave') as ev,
      count(*) as all_ev,
      extract(epoch from max(ts) - min(ts)) as dur,
      bool_or(name = 'view_item') as vi,
      bool_or(name = 'add_to_cart') as atc,
      bool_or(name = 'begin_checkout') as co,
      bool_or(name = 'preview_created') as prev,
      bool_or(name = 'whatsapp_click') as wa,
      bool_or(name = 'generate_lead') as lead
    from analytics_events
    where ts >= ${from.toISOString()} and ts < ${to.toISOString()}
    group by session_id`);
  return rows
    .filter((r) => r.med === "ad" && matches(String(r.src), channel))
    .map((r) => ({
      source: String(r.src),
      term: r.term ? String(r.term) : null,
      landing: landingPage(String(r.landing ?? "/")),
      city: cleanCity(r.city as string | null),
      day: istDay(new Date(String(r.start))),
      viewedProduct: Boolean(r.vi),
      addedToCart: Boolean(r.atc),
      checkout: Boolean(r.co),
      preview: Boolean(r.prev),
      whatsapp: Boolean(r.wa),
      corporateLead: Boolean(r.lead),
      bounced: n(r.pv) <= 1 && n(r.ev) <= 1,
      startedAt: new Date(String(r.start)),
      pages: n(r.pv),
      seconds: n(r.all_ev) >= 2 ? Math.round(n(r.dur)) : null,
    }));
}

// ---------------------------------------------------------------- orders & leads

export type AdOrder = {
  id: string;
  orderNumber: number;
  kind: "studio" | "shop" | "custom";
  productName: string;
  value: number;
  status: string;
  customerName: string | null;
  /** Delivery city, else the city they visited from. */
  city: string | null;
  createdAt: Date;
  paidAt: Date | null;
  ad: AdTouch;
};

const orderValue = (o: { priceInr: number | null; items: OrderItem[] | null; refundedInr: number | null }) => netValue(o);

async function adOrders(from: Date, to: Date, channel: AdChannelFilter): Promise<AdOrder[]> {
  const db = await getDb();
  const rows = await db
    .select({
      id: orders.id,
      orderNumber: orders.orderNumber,
      source: orders.source,
      productName: orders.productName,
      priceInr: orders.priceInr,
      refundedInr: orders.refundedInr,
      items: orders.items,
      status: orders.status,
      customerName: orders.customerName,
      shipping: orders.shipping,
      createdAt: orders.createdAt,
      paidAt: orders.paidAt,
      attribution: orders.attribution,
    })
    .from(orders)
    .where(
      and(
        isNotNull(orders.attribution),
        or(and(gte(orders.createdAt, from), lt(orders.createdAt, to)), and(isNotNull(orders.paidAt), gte(orders.paidAt, from), lt(orders.paidAt, to))),
      ),
    )
    .orderBy(desc(orders.createdAt));
  const out: AdOrder[] = [];
  for (const o of rows) {
    const ad = adOf(o.attribution as Attribution | null);
    if (!ad || !matches(ad.source, channel)) continue;
    out.push({
      id: o.id,
      orderNumber: o.orderNumber,
      kind: o.source === "shop" ? "shop" : o.source === "custom" ? "custom" : "studio",
      productName: o.productName,
      value: orderValue(o),
      status: o.status,
      customerName: o.customerName,
      city: cleanCity(o.shipping?.city) ?? cleanCity((o.attribution as Attribution | null)?.city),
      createdAt: new Date(o.createdAt),
      paidAt: o.paidAt ? new Date(o.paidAt) : null,
      ad,
    });
  }
  return out;
}

export type AdLead = { id: string; title: string | null; customerName: string | null; whatsapp: string; city: string | null; createdAt: Date; ad: AdTouch };

/** Studio chats that left a WhatsApp number after an ad click. */
async function adLeads(from: Date, to: Date, channel: AdChannelFilter): Promise<AdLead[]> {
  const db = await getDb();
  const rows = await db
    .select({ id: sessions.id, title: sessions.title, customerName: sessions.customerName, whatsapp: sessions.customerWhatsapp, createdAt: sessions.createdAt, attribution: sessions.attribution })
    .from(sessions)
    .where(and(isNotNull(sessions.customerWhatsapp), isNotNull(sessions.attribution), gte(sessions.createdAt, from), lt(sessions.createdAt, to)))
    .orderBy(desc(sessions.createdAt));
  const out: AdLead[] = [];
  for (const s of rows) {
    const ad = adOf(s.attribution as Attribution | null);
    if (!ad || !matches(ad.source, channel)) continue;
    out.push({ id: s.id, title: s.title, customerName: s.customerName, whatsapp: s.whatsapp!, city: cleanCity((s.attribution as Attribution | null)?.city), createdAt: new Date(s.createdAt), ad });
  }
  return out;
}

// ---------------------------------------------------------------- Google click uploads

/**
 * Studio leads (a WhatsApp number was left) whose visit carried a Google
 * click id, with the click time and the lead time (first chat message, else
 * when the chat opened). Feeds the Google Ads upload file (lib/google-ads-upload.ts).
 */
export async function googleClickLeads(): Promise<ClickLead[]> {
  const rows = await q<{ attribution: Attribution | null; created_at: unknown; first_msg: unknown }>(sql`
    select s.attribution, s.created_at,
      (select min(m.created_at) from messages m where m.session_id = s.id) as first_msg
    from sessions s
    where s.customer_whatsapp is not null and s.attribution is not null`);
  const out: ClickLead[] = [];
  for (const r of rows) {
    const a = r.attribution;
    const click = a?.ad?.clickId?.type === "gclid" ? a.ad.clickId : a?.clickId?.type === "gclid" ? a.clickId : null;
    if (!click) continue;
    const clickAt = new Date(a?.ad?.clickId ? a.ad.at : (a?.at ?? ""));
    out.push({
      gclid: click.value,
      clickAt: Number.isNaN(clickAt.getTime()) ? null : clickAt,
      leadAt: (() => {
        const v = r.first_msg ?? r.created_at;
        return v instanceof Date ? v : new Date(String(v));
      })(),
    });
  }
  return out;
}

// ---------------------------------------------------------------- spend

export type SpendRow = { id: string; channel: string; day: string; amountInr: number; note: string };

export async function listAdSpend(fromDay: string, toDay: string): Promise<SpendRow[]> {
  const db = await getDb();
  return db
    .select({ id: adSpend.id, channel: adSpend.channel, day: adSpend.day, amountInr: adSpend.amountInr, note: adSpend.note })
    .from(adSpend)
    .where(and(gte(adSpend.day, fromDay), lte(adSpend.day, toDay)))
    .orderBy(desc(adSpend.day), desc(adSpend.createdAt));
}

export async function addAdSpend(row: { channel: "Google" | "Meta"; day: string; amountInr: number; note: string }): Promise<void> {
  const db = await getDb();
  await db.insert(adSpend).values({ id: crypto.randomUUID(), ...row });
}

/**
 * The ad platform's own figure for one channel and day (Chrome sync). It
 * replaces whatever was there for that channel and day, typed or synced
 * earlier, so a day is never counted twice; ₹0 just clears the day.
 */
export async function setAdSpendDay(row: { channel: "Google" | "Meta"; day: string; amountInr: number; note: string }): Promise<void> {
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx.delete(adSpend).where(and(eq(adSpend.channel, row.channel), eq(adSpend.day, row.day)));
    if (row.amountInr > 0) await tx.insert(adSpend).values({ id: crypto.randomUUID(), ...row });
  });
}

export async function deleteAdSpend(id: string): Promise<void> {
  const db = await getDb();
  await db.delete(adSpend).where(eq(adSpend.id, id));
}

// ---------------------------------------------------------------- is it paying?

/** Google and Meta add 18% GST to what they show, so ads really cost 1.18 × the spend. */
export const AD_GST = 1.18;
/**
 * Owner's rule (5 Nov 2026): keep at least 60–70% of every sale for the
 * printer, electricity, packaging and profit. So ads may take up to 30% of
 * sales comfortably, up to 40% at most.
 */
export const ADS_SHARE_GOOD = 0.3;
export const ADS_SHARE_MAX = 0.4;

export type AdsHealth = "good" | "watch" | "bad" | "nosales" | "none";

/** ROAS (revenue ÷ spend) and the share of sales the ads took (GST included), with a traffic light. */
export function adsHealth(spend: number, revenue: number): { roas: number | null; share: number | null; health: AdsHealth } {
  if (!spend) return { roas: null, share: null, health: "none" };
  if (!revenue) return { roas: 0, share: null, health: "nosales" };
  const share = (spend * AD_GST) / revenue;
  return { roas: revenue / spend, share, health: share <= ADS_SHARE_GOOD ? "good" : share <= ADS_SHARE_MAX ? "watch" : "bad" };
}

/** Spend and ad-credited paid revenue for a period (light: no visit data), for the Dashboard. */
export async function adsMoney(range: Range, channel: AdChannelFilter = "all"): Promise<{ spend: number; revenue: number; paidOrders: number }> {
  const [orderRows, spendRows] = await Promise.all([adOrders(range.from, range.to, channel), listAdSpend(istDay(range.from), istDay(range.to.getTime() - 1))]);
  const paid = orderRows.filter((o) => o.paidAt && o.paidAt >= range.from && o.paidAt < range.to);
  return {
    spend: spendRows.filter((s) => channel === "all" || s.channel === channel).reduce((n, s) => n + s.amountInr, 0),
    revenue: paid.reduce((n, o) => n + o.value, 0),
    paidOrders: paid.filter((o) => !isRefunded(o)).length,
  };
}

// ---------------------------------------------------------------- report

export type AdBreakdownRow = { key: string; visits: number; previews: number; whatsapp: number; checkouts: number; leads: number; orders: number; revenue: number };

export async function adsReport(range: Range, channel: AdChannelFilter) {
  const fromDay = istDay(range.from);
  const toDay = istDay(range.to.getTime() - 1);
  const [visits, orderRows, leads, spendRows] = await Promise.all([
    adSessions(range.from, range.to, channel),
    adOrders(range.from, range.to, channel),
    adLeads(range.from, range.to, channel),
    listAdSpend(fromDay, toDay),
  ]);
  const inRange = (d: Date | null) => Boolean(d && d >= range.from && d < range.to);
  const placed = orderRows.filter((o) => inRange(o.createdAt) && o.status !== "cancelled");
  const paid = orderRows.filter((o) => inRange(o.paidAt));
  const spend = spendRows.filter((s) => channel === "all" || s.channel === channel);
  const corporateLeads = visits.filter((v) => v.corporateLead).length;

  const totals = {
    visits: visits.length,
    bounced: visits.filter((v) => v.bounced).length,
    viewedProduct: visits.filter((v) => v.viewedProduct).length,
    previews: visits.filter((v) => v.preview).length,
    whatsapp: visits.filter((v) => v.whatsapp).length,
    addedToCart: visits.filter((v) => v.addedToCart).length,
    checkouts: visits.filter((v) => v.checkout).length,
    studioLeads: leads.length,
    corporateLeads,
    leads: leads.length + corporateLeads,
    placed: placed.length,
    paidOrders: paid.filter((o) => !isRefunded(o)).length,
    // Payment-link orders are custom figurine deals closed on WhatsApp, so they count with studio orders.
    studioOrders: paid.filter((o) => o.kind !== "shop" && !isRefunded(o)).length,
    shopOrders: paid.filter((o) => o.kind === "shop" && !isRefunded(o)).length,
    revenue: paid.reduce((s, o) => s + o.value, 0),
    spend: spend.reduce((s, r) => s + r.amountInr, 0),
    ...timeOnSite(visits),
  };

  // One table per dimension; leads and orders join on the ad click's keyword / landing page.
  const group = (
    keyOfVisit: (v: AdSession) => string,
    keyOfAd: (a: AdTouch) => string,
    keyOfLead: (l: AdLead) => string = (l) => keyOfAd(l.ad),
    keyOfOrder: (o: AdOrder) => string = (o) => keyOfAd(o.ad),
  ) => {
    const m = new Map<string, AdBreakdownRow>();
    const row = (k: string) => m.get(k) ?? m.set(k, { key: k, visits: 0, previews: 0, whatsapp: 0, checkouts: 0, leads: 0, orders: 0, revenue: 0 }).get(k)!;
    for (const v of visits) {
      const r = row(keyOfVisit(v));
      r.visits += 1;
      r.previews += Number(v.preview);
      r.whatsapp += Number(v.whatsapp);
      r.checkouts += Number(v.checkout);
      r.leads += Number(v.corporateLead);
    }
    for (const l of leads) row(keyOfLead(l)).leads += 1;
    for (const o of paid) {
      const r = row(keyOfOrder(o));
      r.orders += isRefunded(o) ? 0 : 1;
      r.revenue += o.value;
    }
    return [...m.values()].sort((a, b) => b.revenue - a.revenue || b.orders - a.orders || b.visits - a.visits);
  };
  const noTerm = "(keyword not tracked)";
  const noCity = "(city not known)";
  const landingOf = landingPage;

  // Per day: visits/previews by session start, leads by chat start, orders by payment, spend by its day.
  const days = new Map<string, { day: string; visits: number; previews: number; leads: number; orders: number; revenue: number; spend: number }>();
  const dayRow = (d: string) => days.get(d) ?? days.set(d, { day: d, visits: 0, previews: 0, leads: 0, orders: 0, revenue: 0, spend: 0 }).get(d)!;
  for (let t = range.from.getTime(); t < range.to.getTime(); t += 86_400_000) dayRow(istDay(t));
  for (const v of visits) {
    const r = dayRow(v.day);
    r.visits += 1;
    r.previews += Number(v.preview);
    r.leads += Number(v.corporateLead);
  }
  for (const l of leads) dayRow(istDay(l.createdAt)).leads += 1;
  for (const o of paid) {
    const r = dayRow(istDay(o.paidAt!));
    r.orders += isRefunded(o) ? 0 : 1;
    r.revenue += o.value;
  }
  for (const s of spend) dayRow(s.day).spend += s.amountInr;

  return {
    today: istDay(Date.now()),
    totals,
    byKeyword: group((v) => v.term || noTerm, (a) => a.term || noTerm),
    byLanding: group((v) => landingOf(v.landing), (a) => landingOf(a.landing)),
    bySource: group((v) => v.source, (a) => a.source),
    // Where ad visitors, leads and buyers are (owner, 5 Nov 2026). Orders use the delivery city.
    byCity: group((v) => v.city ?? noCity, () => noCity, (l) => l.city ?? noCity, (o) => o.city ?? noCity),
    byDay: [...days.values()].sort((a, b) => b.day.localeCompare(a.day)),
    orders: orderRows.filter((o) => inRange(o.createdAt) || inRange(o.paidAt)),
    leads,
    spend,
    // Each ad visitor, newest first (owner, 4 Nov 2026: "how much time each person spends").
    recentVisits: [...visits].sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime()).slice(0, 50),
  };
}

/** Average / median time on site for ad visits whose end is known, and how many stayed a minute or more. */
function timeOnSite(visits: AdSession[]) {
  const known = visits.map((v) => v.seconds).filter((s): s is number => s !== null).sort((a, b) => a - b);
  const mid = known.length ? (known.length % 2 ? known[(known.length - 1) / 2] : (known[known.length / 2 - 1] + known[known.length / 2]) / 2) : 0;
  return {
    avgSeconds: known.length ? Math.round(known.reduce((s, x) => s + x, 0) / known.length) : 0,
    medianSeconds: Math.round(mid),
    timedVisits: known.length,
    stayedMinute: known.filter((s) => s >= 60).length,
  };
}
