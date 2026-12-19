import "server-only";
import { isRefunded, netValue } from "@/lib/order-status";
import { and, gte, isNotNull, lt, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { corporateEnquiries, orders, sessions } from "@/lib/db/schema";
import { cleanCity, landingPage } from "@/lib/attribution";
import { revenueBuckets, revenueSince, type RevenueSeries } from "@/lib/revenue";

/**
 * Reports for admin → Analytics (Shopify-style): traffic from our own
 * beacon (analytics_events), sales from the orders table, leads from studio
 * sessions and corporate enquiries. All days are India days (IST).
 */

const IST_MS = 5.5 * 60 * 60 * 1000;
const DAY = 86_400_000;

export const RANGES = {
  today: "Today",
  yesterday: "Yesterday",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  "90d": "Last 90 days",
  month: "This month",
  lastmonth: "Last month",
} as const;
export type RangeKey = keyof typeof RANGES;

export type Range = { key: RangeKey; label: string; from: Date; to: Date; prevFrom: Date; prevTo: Date; bucket: "hour" | "day" };

/** IST midnight of the IST day containing `t`, as a real instant. */
function istMidnight(t: number): number {
  return Math.floor((t + IST_MS) / DAY) * DAY - IST_MS;
}

export function resolveRange(raw: string | undefined, now = Date.now()): Range {
  const key = (raw && raw in RANGES ? raw : "7d") as RangeKey;
  const today = istMidnight(now);
  let from: number;
  let to: number;
  switch (key) {
    case "today": from = today; to = now; break;
    case "yesterday": from = today - DAY; to = today; break;
    case "30d": from = today - 29 * DAY; to = now; break;
    case "90d": from = today - 89 * DAY; to = now; break;
    case "month": {
      const d = new Date(now + IST_MS);
      from = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - IST_MS;
      to = now;
      break;
    }
    case "lastmonth": {
      const d = new Date(now + IST_MS);
      from = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1) - IST_MS;
      to = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - IST_MS;
      break;
    }
    default: from = today - 6 * DAY; to = now;
  }
  const len = to - from;
  return { key, label: RANGES[key], from: new Date(from), to: new Date(to), prevFrom: new Date(from - len), prevTo: new Date(from), bucket: len <= 2 * DAY ? "hour" : "day" };
}

type Row = Record<string, unknown>;
async function q<T extends Row>(query: ReturnType<typeof sql>): Promise<T[]> {
  const db = await getDb();
  const res = (await db.execute(query)) as unknown;
  return (Array.isArray(res) ? res : ((res as { rows?: T[] }).rows ?? [])) as T[];
}
const n = (v: unknown) => Number(v ?? 0) || 0;
const iso = (d: Date) => d.toISOString();
/** Time window (and optional country, e.g. "IN") for analytics_events queries. */
// Owner (19 Dec 2026): test links (utm_source=test_owner…) are the owner's own checks; they are never counted.
const NOT_TEST = sql`coalesce(source, '') !~* '^test[_-]'`;
const win = (from: Date, to: Date, cc?: string | null) =>
  cc && /^[A-Z]{2}$/.test(cc)
    ? sql`ts >= ${iso(from)} and ts < ${iso(to)} and country = ${cc} and ${NOT_TEST}`
    : sql`ts >= ${iso(from)} and ts < ${iso(to)} and ${NOT_TEST}`;

// ---------------------------------------------------------------- traffic

export type TrafficTotals = {
  sessions: number;
  visitors: number;
  newVisitors: number;
  pageViews: number;
  viewedProduct: number;
  addedToCart: number;
  reachedCheckout: number;
  previews: number;
  whatsapp: number;
  leads: number;
  bounced: number;
  avgSeconds: number;
};

export async function trafficTotals(from: Date, to: Date, cc?: string | null): Promise<TrafficTotals> {
  const [r] = await q(sql`
    with ss as (
      select session_id, visitor_id,
        bool_or(new_visitor) as nv,
        count(*) filter (where name = 'page_view') as pv,
        count(*) filter (where name <> 'page_leave') as ev,
        bool_or(name = 'view_item') as vi,
        bool_or(name = 'add_to_cart') as atc,
        bool_or(name = 'begin_checkout') as co,
        bool_or(name = 'preview_created') as prev,
        bool_or(name = 'whatsapp_click') as wa,
        bool_or(name = 'generate_lead') as lead,
        extract(epoch from max(ts) - min(ts)) as dur
      from analytics_events
      where ${win(from, to, cc)}
      group by session_id, visitor_id
    )
    select count(*) as sessions,
      count(distinct visitor_id) as visitors,
      count(distinct visitor_id) filter (where nv) as new_visitors,
      coalesce(sum(pv), 0) as page_views,
      count(*) filter (where vi) as viewed_product,
      count(*) filter (where atc) as added_to_cart,
      count(*) filter (where co) as reached_checkout,
      count(*) filter (where prev) as previews,
      count(*) filter (where wa) as whatsapp,
      count(*) filter (where lead) as leads,
      count(*) filter (where pv <= 1 and ev <= 1) as bounced,
      coalesce(avg(dur), 0) as avg_seconds
    from ss`);
  return {
    sessions: n(r?.sessions),
    visitors: n(r?.visitors),
    newVisitors: n(r?.new_visitors),
    pageViews: n(r?.page_views),
    viewedProduct: n(r?.viewed_product),
    addedToCart: n(r?.added_to_cart),
    reachedCheckout: n(r?.reached_checkout),
    previews: n(r?.previews),
    whatsapp: n(r?.whatsapp),
    leads: n(r?.leads),
    bounced: n(r?.bounced),
    avgSeconds: Math.round(n(r?.avg_seconds)),
  };
}

/** all = visits (sessions), people = different visitors (owner, 8 Dec 2026), ads = visits from Google Ads. */
export type StudioFunnelStep = { key: string; label: string; all: number; people: number; ads: number };

/**
 * The design studio, step by step (sales plan, 11 Nov 2026): of the sessions
 * that opened the studio, how many tapped upload or a starter, saw the
 * WhatsApp-number box, closed it, gave their number, got a preview and opened
 * a pay link. "ads" = sessions that came from a Google Ads click.
 */
export async function studioFunnel(from: Date, to: Date, cc?: string | null): Promise<StudioFunnelStep[]> {
  const [r] = await q(sql`
    with ss as (
      select session_id, min(visitor_id) as visitor_id,
        bool_or(source = 'Google Ads') as ads,
        bool_or(name = 'page_view' and (path like '/s/%' or path like '/studio%')) as opened,
        bool_or(name in ('studio_upload_tap', 'studio_starter_tap', 'studio_photo_chosen')) as acted,
        bool_or(name = 'studio_photo_chosen') as photo,
        bool_or(name = 'studio_gate_shown') as gate,
        bool_or(name = 'studio_gate_cancel') as gate_cancel,
        bool_or(name = 'studio_lead') as lead,
        bool_or(name = 'preview_created') as preview,
        bool_or(name = 'pay_link_open') as pay
      from analytics_events
      where ${win(from, to, cc)}
      group by session_id
    )
    select
      count(*) filter (where opened) as opened, count(*) filter (where opened and ads) as opened_ads,
      count(*) filter (where opened and acted) as acted, count(*) filter (where opened and acted and ads) as acted_ads,
      count(*) filter (where opened and photo) as photo, count(*) filter (where opened and photo and ads) as photo_ads,
      count(*) filter (where gate) as gate, count(*) filter (where gate and ads) as gate_ads,
      count(*) filter (where gate_cancel) as gate_cancel, count(*) filter (where gate_cancel and ads) as gate_cancel_ads,
      count(*) filter (where lead) as lead, count(*) filter (where lead and ads) as lead_ads,
      count(*) filter (where preview) as preview, count(*) filter (where preview and ads) as preview_ads,
      count(*) filter (where pay) as pay, count(*) filter (where pay and ads) as pay_ads,
      count(distinct visitor_id) filter (where opened) as opened_people,
      count(distinct visitor_id) filter (where opened and acted) as acted_people,
      count(distinct visitor_id) filter (where opened and photo) as photo_people,
      count(distinct visitor_id) filter (where gate) as gate_people,
      count(distinct visitor_id) filter (where gate_cancel) as gate_cancel_people,
      count(distinct visitor_id) filter (where lead) as lead_people,
      count(distinct visitor_id) filter (where preview) as preview_people,
      count(distinct visitor_id) filter (where pay) as pay_people
    from ss`);
  const step = (key: string, label: string) => ({ key, label, all: n(r?.[key]), people: n(r?.[`${key}_people`]), ads: n(r?.[`${key}_ads`]) });
  return [
    step("opened", "Opened the studio"),
    step("acted", "Tapped upload or a question"),
    step("photo", "Chose a photo"),
    step("gate", "Saw the WhatsApp-number box"),
    step("gate_cancel", "Closed the box without a number"),
    step("lead", "Gave their number (lead)"),
    step("preview", "Got a design preview"),
    step("pay", "Opened a pay link"),
  ];
}

export type Breakdown = { key: string; sessions: number; previews: number; checkouts: number; whatsapp: number };

/** Sessions grouped by a property of the session's first event (source, device, country…). */
export async function sessionBreakdown(
  field: "source" | "device" | "browser" | "os" | "country" | "city" | "path" | "referrer" | "campaign",
  from: Date,
  to: Date,
  limit = 12,
  cc?: string | null,
): Promise<Breakdown[]> {
  const col = sql.raw(field);
  const rows = await q(sql`
    with ss as (
      select session_id,
        (array_agg(${col} order by ts))[1] as k,
        bool_or(name = 'preview_created') as prev,
        bool_or(name = 'begin_checkout') as co,
        bool_or(name = 'whatsapp_click') as wa
      from analytics_events
      where ${win(from, to, cc)}
      group by session_id
    )
    select coalesce(nullif(k, ''), '(unknown)') as key, count(*) as sessions,
      count(*) filter (where prev) as previews, count(*) filter (where co) as checkouts, count(*) filter (where wa) as whatsapp
    from ss group by 1 order by 2 desc limit ${limit}`);
  const out = rows.map((r) => ({ key: String(r.key), sessions: n(r.sessions), previews: n(r.previews), checkouts: n(r.checkouts), whatsapp: n(r.whatsapp) }));
  if (field !== "city" && field !== "path") return out;
  // One row per city spelling ("PallÄ\u0081varam" = "Pallavaram") and per page (/s/<uuid> = /studio).
  const merged = new Map<string, Breakdown>();
  for (const r of out) {
    const key = r.key === "(unknown)" ? r.key : field === "city" ? (cleanCity(r.key) ?? r.key) : landingPage(r.key);
    const m = merged.get(key);
    if (m) {
      m.sessions += r.sessions;
      m.previews += r.previews;
      m.checkouts += r.checkouts;
      m.whatsapp += r.whatsapp;
    } else merged.set(key, { ...r, key });
  }
  return [...merged.values()].sort((a, b) => b.sessions - a.sessions);
}

export async function topPages(from: Date, to: Date, limit = 15, cc?: string | null): Promise<{ path: string; views: number; sessions: number }[]> {
  const rows = await q(sql`
    select path, count(*) as views, count(distinct session_id) as sessions
    from analytics_events where name = 'page_view' and ${win(from, to, cc)}
    group by path order by 2 desc limit ${limit}`);
  return rows.map((r) => ({ path: String(r.path), views: n(r.views), sessions: n(r.sessions) }));
}

export async function productInterest(from: Date, to: Date, cc?: string | null): Promise<Map<string, { views: number; carts: number }>> {
  const rows = await q(sql`
    select product_id, count(distinct session_id) filter (where name = 'view_item') as views,
      count(distinct session_id) filter (where name = 'add_to_cart') as carts
    from analytics_events where product_id is not null and ${win(from, to, cc)}
    group by product_id`);
  return new Map(rows.map((r) => [String(r.product_id), { views: n(r.views), carts: n(r.carts) }]));
}

/** Sessions per hour/day bucket (IST), gaps filled with 0. */
export async function sessionsOverTime(range: Range, cc?: string | null): Promise<{ t: number; v: number }[]> {
  const unit = sql.raw(`'${range.bucket}'`);
  const rows = await q(sql`
    select extract(epoch from date_trunc(${unit}, ts at time zone 'Asia/Kolkata')) as b, count(distinct session_id) as v
    from analytics_events where ${win(range.from, range.to, cc)} group by 1`);
  return fill(range, new Map(rows.map((r) => [n(r.b) * 1000, n(r.v)])));
}

function buckets(range: Range): number[] {
  const step = range.bucket === "hour" ? 3_600_000 : DAY;
  const out: number[] = [];
  // Bucket keys are IST wall-clock times expressed as UTC epoch (what date_trunc returns).
  let t = Math.floor((range.from.getTime() + IST_MS) / step) * step;
  const end = range.to.getTime() + IST_MS;
  while (t < end && out.length < 400) {
    out.push(t);
    t += step;
  }
  return out;
}

function fill(range: Range, m: Map<number, number>) {
  return buckets(range).map((t) => ({ t, v: m.get(t) ?? 0 }));
}

export type LiveVisitor = { path: string; source: string; device: string; country: string | null; city: string | null; secondsAgo: number };

export async function liveVisitors(): Promise<LiveVisitor[]> {
  const rows = await q(sql`
    select distinct on (session_id) session_id, path, source, device, country, city, extract(epoch from now() - ts) as ago
    from analytics_events where ts > now() - interval '5 minutes' order by session_id, ts desc`);
  return rows.map((r) => ({ path: String(r.path), source: String(r.source), device: String(r.device), country: (r.country as string) ?? null, city: (r.city as string) ?? null, secondsAgo: Math.round(n(r.ago)) }));
}

export type SessionRow = {
  start: Date;
  source: string;
  referrer: string | null;
  campaign: string | null;
  landing: string;
  device: string;
  browser: string | null;
  country: string | null;
  city: string | null;
  pages: number;
  seconds: number;
  returning: boolean;
  steps: string[];
  paths: string[];
};

export async function recentSessions(from: Date, to: Date, limit = 40, cc?: string | null): Promise<SessionRow[]> {
  const rows = await q(sql`
    select min(ts) as start,
      (array_agg(source order by ts))[1] as source,
      (array_agg(referrer order by ts))[1] as referrer,
      (array_agg(campaign order by ts))[1] as campaign,
      (array_agg(path order by ts))[1] as landing,
      (array_agg(device order by ts))[1] as device,
      (array_agg(browser order by ts))[1] as browser,
      (array_agg(country order by ts))[1] as country,
      (array_agg(city order by ts))[1] as city,
      count(*) filter (where name = 'page_view') as pages,
      extract(epoch from max(ts) - min(ts)) as seconds,
      not bool_or(new_visitor) as returning,
      array_agg(distinct name) as steps,
      (array_agg(path order by ts) filter (where name = 'page_view'))[1:8] as paths
    from analytics_events where ${win(from, to, cc)}
    group by session_id order by min(ts) desc limit ${limit}`);
  return rows.map((r) => ({
    start: new Date(r.start as string),
    source: String(r.source),
    referrer: (r.referrer as string) ?? null,
    campaign: (r.campaign as string) ?? null,
    landing: String(r.landing),
    device: String(r.device),
    browser: (r.browser as string) ?? null,
    country: (r.country as string) ?? null,
    city: (r.city as string) ?? null,
    pages: n(r.pages),
    seconds: Math.round(n(r.seconds)),
    returning: Boolean(r.returning),
    steps: parseArray(r.steps),
    paths: parseArray(r.paths),
  }));
}

/** postgres-js returns arrays; PGlite may return the "{a,b}" text form. */
function parseArray(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(String);
  if (typeof v === "string") return v.replace(/^\{|\}$/g, "").split(",").filter(Boolean).map((s) => s.replace(/^"|"$/g, ""));
  return [];
}

// ---------------------------------------------------------------- AI spend

export type AiDay = {
  t: number;
  chats: number;
  previews: number;
  edits: number;
  chatUsd: number;
  imageUsd: number;
  totalUsd: number;
  /** Paid outside the monthly plans (fal, gateway): what Profit counts. Claude chat and OpenAI images run on plan credits. */
  paidUsd: number;
};

/** Providers whose calls are paid by the Claude Team / ChatGPT Business plan credits (already in monthly tools). */
const PLAN_PROVIDERS = ["anthropic", "openai"];

/**
 * AI spend per hour/day: image previews and edits counted from the chat
 * history (exact time of each), chat/title token cost from ai_usage. Chats
 * from before ai_usage existed are counted on their last-active day.
 *
 * paidUsd (owner, 7–8 Dec 2026: count only what fal charges): chat rows whose
 * provider isn't on plan credits, plus images: the per-preview estimate until
 * image calls were logged one by one (first ai_usage row of kind "image"),
 * then only the logged fal calls.
 */
export async function aiSpend(range: Range): Promise<{ days: AiDay[]; total: Omit<AiDay, "t"> }> {
  const { EDIT_USD, PREVIEW_USD, PREVIEW_TOOL, EDIT_TOOLS } = await import("@/lib/ai/costs");
  const unit = sql.raw(`'${range.bucket}'`);
  const from = iso(range.from);
  const to = iso(range.to);
  const edits = sql.join(EDIT_TOOLS.map((x) => sql`${x}`), sql`, `);
  const plan = sql.join(PLAN_PROVIDERS.map((x) => sql`${x}`), sql`, `);
  const [first] = await q(sql`select min(ts) as ts from ai_usage where kind = 'image'`);
  const cutover = first?.ts ? iso(new Date(String(first.ts))) : to;
  const [images, chat, legacy, imageCalls] = await Promise.all([
    q(sql`
      select extract(epoch from date_trunc(${unit}, m.created_at at time zone 'Asia/Kolkata')) as b,
        count(*) filter (where p ->> 'type' = ${PREVIEW_TOOL}) as previews,
        count(*) filter (where p ->> 'type' in (${edits})) as edits,
        count(*) filter (where p ->> 'type' = ${PREVIEW_TOOL} and m.created_at < ${cutover}) as old_previews,
        count(*) filter (where p ->> 'type' in (${edits}) and m.created_at < ${cutover}) as old_edits,
        count(distinct m.session_id) as chats
      from messages m, lateral jsonb_array_elements(m.message -> 'parts') p
      where m.created_at >= ${from} and m.created_at < ${to} and p ->> 'state' in ('output-available', 'output-error')
      group by 1`),
    q(sql`
      select extract(epoch from date_trunc(${unit}, ts at time zone 'Asia/Kolkata')) as b, sum(cost_usd) as usd,
        coalesce(sum(cost_usd) filter (where provider is null or provider not in (${plan})), 0) as paid,
        count(distinct session_id) as chats
      from ai_usage where ts >= ${from} and ts < ${to} and coalesce(kind, 'chat') = 'chat' group by 1`),
    q(sql`
      select extract(epoch from date_trunc(${unit}, s.updated_at at time zone 'Asia/Kolkata')) as b, sum(s.cost_usd) as usd, count(*) as chats
      from sessions s
      where s.cost_usd > 0 and s.updated_at >= ${from} and s.updated_at < ${to}
        and not exists (select 1 from ai_usage u where u.session_id = s.id)
      group by 1`),
    q(sql`
      select extract(epoch from date_trunc(${unit}, ts at time zone 'Asia/Kolkata')) as b,
        coalesce(sum(cost_usd) filter (where provider is null or provider not in (${plan})), 0) as paid
      from ai_usage where ts >= ${from} and ts < ${to} and kind = 'image' group by 1`),
  ]);
  const map = new Map<number, AiDay & { oldPreviews: number; oldEdits: number }>();
  const blank = (t: number) => ({ t, chats: 0, previews: 0, edits: 0, chatUsd: 0, imageUsd: 0, totalUsd: 0, paidUsd: 0, oldPreviews: 0, oldEdits: 0 });
  const get = (b: unknown) => {
    const t = n(b) * 1000;
    let d = map.get(t);
    if (!d) map.set(t, (d = blank(t)));
    return d;
  };
  for (const r of images) {
    const d = get(r.b);
    d.previews += n(r.previews);
    d.edits += n(r.edits);
    d.oldPreviews += n(r.old_previews);
    d.oldEdits += n(r.old_edits);
    d.chats = Math.max(d.chats, n(r.chats));
  }
  for (const r of chat) {
    const d = get(r.b);
    d.chatUsd += n(r.usd);
    d.paidUsd += n(r.paid);
    d.chats = Math.max(d.chats, n(r.chats));
  }
  for (const r of legacy) {
    const d = get(r.b);
    d.chatUsd += n(r.usd);
    d.paidUsd += n(r.usd);
    d.chats = Math.max(d.chats, n(r.chats));
  }
  for (const r of imageCalls) get(r.b).paidUsd += n(r.paid);
  const days: AiDay[] = buckets(range).map((t) => {
    const { oldPreviews, oldEdits, ...d } = map.get(t) ?? blank(t);
    d.imageUsd = d.previews * PREVIEW_USD + d.edits * EDIT_USD;
    d.totalUsd = d.chatUsd + d.imageUsd;
    d.paidUsd += oldPreviews * PREVIEW_USD + oldEdits * EDIT_USD;
    return d;
  });
  const total = days.reduce(
    (a, d) => ({
      chats: a.chats + d.chats,
      previews: a.previews + d.previews,
      edits: a.edits + d.edits,
      chatUsd: a.chatUsd + d.chatUsd,
      imageUsd: a.imageUsd + d.imageUsd,
      totalUsd: a.totalUsd + d.totalUsd,
      paidUsd: a.paidUsd + d.paidUsd,
    }),
    { chats: 0, previews: 0, edits: 0, chatUsd: 0, imageUsd: 0, totalUsd: 0, paidUsd: 0 },
  );
  return { days, total };
}

// ---------------------------------------------------------------- importing past visits from server logs

// Where scripts/export-visits.py writes the file the admin can import. Literal
// paths (not computed) so the build doesn't trace the whole project.
const IMPORT_FILE = "/opt/sparky3d/import/visits.jsonl";
const IMPORTED_FILE = "/opt/sparky3d/import/visits.imported.jsonl";

export async function pendingImport(): Promise<{ hits: number; bytes: number } | null> {
  const { stat, readFile } = await import("node:fs/promises");
  try {
    const st = await stat(IMPORT_FILE);
    if (!st.isFile() || st.size === 0) return null;
    const hits = (await readFile(IMPORT_FILE, "utf8")).split("\n").filter(Boolean).length;
    return { hits, bytes: st.size };
  } catch {
    return null;
  }
}

/** Earliest and latest imported (bf-) event, if any. */
export async function importedSpan(): Promise<{ from: Date; to: Date; events: number } | null> {
  const [r] = await q(sql`select min(ts) as f, max(ts) as t, count(*) as n from analytics_events where id like 'bf-%'`);
  return r && n(r.n) > 0 ? { from: new Date(r.f as string), to: new Date(r.t as string), events: n(r.n) } : null;
}

/**
 * Replaces previously imported rows with the file's contents (idempotent),
 * keeping only hits from before live tracking started, then archives the file.
 */
export async function importPastVisits(origin: string): Promise<{ events: number; sessions: number }> {
  const { readFile, rename } = await import("node:fs/promises");
  const { buildImportRows } = await import("@/lib/analytics-import");
  const raw = await readFile(IMPORT_FILE, "utf8");
  const hits = raw.split("\n").filter(Boolean).flatMap((l) => {
    try {
      return [JSON.parse(l)];
    } catch {
      return [];
    }
  });
  const [live] = await q(sql`select min(ts) as f from analytics_events where id not like 'bf-%'`);
  const liveStart = live?.f ? new Date(live.f as string).getTime() / 1000 : Infinity;
  const rows = buildImportRows(hits.filter((h) => h.t < liveStart), origin, () => crypto.randomUUID());
  const db = await getDb();
  const { analyticsEvents } = await import("@/lib/db/schema");
  await db.execute(sql`delete from analytics_events where id like 'bf-%'`);
  for (let i = 0; i < rows.length; i += 500) await db.insert(analyticsEvents).values(rows.slice(i, i + 500));
  await rename(IMPORT_FILE, IMPORTED_FILE).catch(() => {});
  return { events: rows.length, sessions: new Set(rows.map((r) => r.sessionId)).size };
}

// ---------------------------------------------------------------- sales and leads

export type SalesTotals = {
  placed: number;
  paidOrders: number;
  sales: number;
  aov: number;
  returningCustomerOrders: number;
  discounts: number;
  /** Money given back on refunded orders (sales above are already net of it). */
  refunds: number;
};

type OrderLite = { id: string; paidAt: Date | null; createdAt: Date; priceInr: number | null; refundedInr: number | null; paymentProvider: string | null; discountInr: number; whatsapp: string; status: string; productId: string; productName: string; items: { productId: string; productName: string; unitPriceInr: number; qty: number }[] | null; attribution: { source?: string } | null };

async function ordersBetween(from: Date, to: Date): Promise<{ placed: OrderLite[]; paid: OrderLite[] }> {
  const db = await getDb();
  const cols = {
    id: orders.id, paidAt: orders.paidAt, createdAt: orders.createdAt, priceInr: orders.priceInr, refundedInr: orders.refundedInr, paymentProvider: orders.paymentProvider, discountInr: orders.discountInr, whatsapp: orders.whatsapp,
    status: orders.status, productId: orders.productId, productName: orders.productName, items: orders.items, attribution: orders.attribution,
  };
  const [placed, paid] = await Promise.all([
    db.select(cols).from(orders).where(and(gte(orders.createdAt, from), lt(orders.createdAt, to))),
    db.select(cols).from(orders).where(and(isNotNull(orders.paidAt), gte(orders.paidAt, from), lt(orders.paidAt, to))),
  ]);
  return { placed: placed as OrderLite[], paid: paid as OrderLite[] };
}

const orderValue = (o: Pick<OrderLite, "priceInr" | "items" | "refundedInr">) => netValue(o);

export async function salesReport(range: Range) {
  const db = await getDb();
  const [{ placed, paid }, prev, earlierPaid] = await Promise.all([
    ordersBetween(range.from, range.to),
    ordersBetween(range.prevFrom, range.prevTo),
    db.select({ whatsapp: orders.whatsapp }).from(orders).where(and(isNotNull(orders.paidAt), lt(orders.paidAt, range.from))),
  ]);
  const before = new Set(earlierPaid.map((o) => o.whatsapp));
  const totals = (p: OrderLite[], pl: OrderLite[], prior?: Set<string>): SalesTotals => {
    const sales = p.reduce((s, o) => s + orderValue(o), 0);
    const sold = p.filter((o) => !isRefunded(o));
    const soldSales = sold.reduce((s, o) => s + orderValue(o), 0);
    return {
      placed: pl.filter((o) => o.status !== "cancelled").length,
      paidOrders: sold.length,
      sales,
      aov: sold.length ? Math.round(soldSales / sold.length) : 0,
      returningCustomerOrders: prior ? sold.filter((o) => prior.has(o.whatsapp)).length : 0,
      discounts: sold.reduce((s, o) => s + (o.discountInr ?? 0), 0),
      refunds: p.reduce((s, o) => s + (o.refundedInr ?? 0), 0),
    };
  };

  // Sales per bucket.
  const step = range.bucket === "hour" ? 3_600_000 : DAY;
  const byBucket = new Map<number, number>();
  for (const o of paid) {
    const t = Math.floor((new Date(o.paidAt!).getTime() + IST_MS) / step) * step;
    byBucket.set(t, (byBucket.get(t) ?? 0) + orderValue(o));
  }

  // Sales by first-touch source and by product.
  const bySource = new Map<string, { orders: number; sales: number }>();
  const byProduct = new Map<string, { name: string; qty: number; sales: number }>();
  for (const o of paid) {
    const src = o.attribution?.source || "Unknown";
    const s = bySource.get(src) ?? { orders: 0, sales: 0 };
    if (!isRefunded(o)) s.orders += 1;
    s.sales += orderValue(o);
    bySource.set(src, s);
    if (isRefunded(o)) continue; // not a product sale; the kept charge is in the totals
    const lines = o.items?.length ? o.items : [{ productId: o.productId, productName: o.productName, unitPriceInr: orderValue(o), qty: 1 }];
    for (const l of lines) {
      const p = byProduct.get(l.productId) ?? { name: l.productName, qty: 0, sales: 0 };
      p.qty += l.qty;
      p.sales += l.unitPriceInr * l.qty;
      byProduct.set(l.productId, p);
    }
  }

  return {
    current: totals(paid, placed, before),
    previous: totals(prev.paid, prev.placed),
    overTime: fill(range, byBucket),
    bySource: [...bySource.entries()].map(([source, v]) => ({ source, ...v })).sort((a, b) => b.sales - a.sales),
    byProduct: [...byProduct.entries()].map(([id, v]) => ({ id, ...v })).sort((a, b) => b.sales - a.sales),
    /** The period's paid orders, for the profit card. */
    paidList: paid.map((o) => ({ priceInr: o.priceInr, items: o.items, refundedInr: o.refundedInr, status: o.status, paymentProvider: o.paymentProvider })),
  };
}

/** Paid revenue per day (30), week (12) and month (12) for the dashboard chart. Counted like "Paid this month": every order with a payment date. */
export async function revenueSeries(now = Date.now()): Promise<RevenueSeries> {
  const db = await getDb();
  const rows = (await db
    .select({ paidAt: orders.paidAt, priceInr: orders.priceInr, items: orders.items, refundedInr: orders.refundedInr, status: orders.status })
    .from(orders)
    .where(and(isNotNull(orders.paidAt), gte(orders.paidAt, revenueSince(now))))) as Pick<OrderLite, "paidAt" | "priceInr" | "items" | "refundedInr" | "status">[];
  return revenueBuckets(rows.map((o) => ({ paidAt: new Date(o.paidAt!), value: orderValue(o), sale: !isRefunded(o) })), now);
}

export async function leadCounts(from: Date, to: Date): Promise<{ studioWithWhatsapp: number; corporate: number }> {
  const db = await getDb();
  const [[s], [c]] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(sessions).where(and(isNotNull(sessions.customerWhatsapp), gte(sessions.createdAt, from), lt(sessions.createdAt, to))),
    db.select({ n: sql<number>`count(*)::int` }).from(corporateEnquiries).where(and(gte(corporateEnquiries.createdAt, from), lt(corporateEnquiries.createdAt, to))),
  ]);
  return { studioWithWhatsapp: s?.n ?? 0, corporate: c?.n ?? 0 };
}
