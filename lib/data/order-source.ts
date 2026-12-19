import "server-only";
import { and, desc, eq, gte, inArray, lte, ne, sql } from "drizzle-orm";
import { adOf, type AdTouch, type Attribution } from "@/lib/attribution";
import { getDb } from "@/lib/db/client";
import { analyticsEvents, files, orders, sessions } from "@/lib/db/schema";
import { errStr, log } from "@/lib/log";
import { hintKey } from "@/lib/source-match";

/**
 * Where an order's customer really came from (owner, 8 Dec 2026: "don't miss
 * any clear matches, use IP, browser, number, name, same photo, everything").
 *
 * An order's own visit often says "Direct": the customer paid a payment link
 * from WhatsApp, switched phone or app, or the link was made out to another
 * number. recoverOrderSource() gathers every clue that ties the order to an
 * earlier known arrival (Google, ChatGPT, Instagram…):
 *   strong: the order's own studio chat, the same WhatsApp number, the same
 *           email, the same photo (its chat, or identical bytes uploaded in
 *           another chat), the browsers that opened the order (their own
 *           arrivals and the chats they opened)
 *   weak:   the same phone connection (IPv6 /64 or IPv4 + device type, a
 *           one-way hash, short windows), the same full name with the same
 *           pincode or within a week
 * The earliest strong clue wins (first touch), and may replace a later
 * different source; weak clues only fill in an order that is still unknown.
 * Paid ad clicks found through strong clues are added as the order's ad.
 */

type OrderRow = typeof orders.$inferSelect;
export type MatchVia = NonNullable<Attribution["matched"]>;
export type SourceClue = { a: Attribution; at: number; via: MatchVia; strong: boolean };

const PHONE_AD_WINDOW_MS = 90 * 86_400_000;
const last10 = (phone: string) => phone.replace(/\D/g, "").slice(-10);

/**
 * The latest ad click by the same WhatsApp number (a studio chat or an earlier
 * order) in the 90 days before `before`. Customers often click an ad in one
 * app (Google, Instagram) and order later in another browser after a normal
 * search, so the order's own visit shows "free search" (order #00017, 5 Nov
 * 2026: Google Ads → studio chat at 9:49, shop order at 10:35).
 */
export async function adTouchByPhone(phone: string, before: Date): Promise<AdTouch | null> {
  const digits = last10(phone);
  if (digits.length < 10) return null;
  const db = await getDb();
  const [fromChats, fromOrders] = await Promise.all([
    db
      .select({ a: sessions.attribution })
      .from(sessions)
      .where(sql`right(regexp_replace(${sessions.customerWhatsapp}, '[^0-9]', '', 'g'), 10) = ${digits}`)
      .orderBy(desc(sessions.updatedAt))
      .limit(20),
    db
      .select({ a: orders.attribution })
      .from(orders)
      .where(sql`right(regexp_replace(${orders.whatsapp}, '[^0-9]', '', 'g'), 10) = ${digits}`)
      .orderBy(desc(orders.createdAt))
      .limit(20),
  ]);
  let best: AdTouch | null = null;
  for (const { a } of [...fromChats, ...fromOrders]) {
    const ad = adOf(a);
    const at = ad ? Date.parse(ad.at) : NaN;
    if (!ad || !Number.isFinite(at) || at > before.getTime() || before.getTime() - at > PHONE_AD_WINDOW_MS) continue;
    if (!best || at > Date.parse(best.at)) best = ad;
  }
  return best ? { ...best, via: "phone" } : null;
}

/**
 * Where the same WhatsApp number first came from (ChatGPT, Google, Instagram…),
 * from an earlier studio chat or order, when this order's own visit says
 * nothing ("Direct") or arrived later from somewhere else (phoneSourceFirst). Owner, 7 Nov 2026 (order #00018): the customer found us
 * through ChatGPT, left their number in the studio, then paid from another
 * browser and the order showed "Unknown". Paid ads aren't taken from here:
 * adTouchByPhone() credits those (marked "same WhatsApp").
 */
export async function sourceByPhone(phone: string, before: Date): Promise<Attribution | null> {
  const digits = last10(phone);
  if (digits.length < 10) return null;
  const db = await getDb();
  const [fromChats, fromOrders] = await Promise.all([
    db
      .select({ a: sessions.attribution, at: sessions.createdAt })
      .from(sessions)
      .where(sql`right(regexp_replace(${sessions.customerWhatsapp}, '[^0-9]', '', 'g'), 10) = ${digits} and ${sessions.createdAt} <= ${before.toISOString()}::timestamptz`)
      .orderBy(sessions.createdAt)
      .limit(20),
    db
      .select({ a: orders.attribution, at: orders.createdAt })
      .from(orders)
      .where(sql`right(regexp_replace(${orders.whatsapp}, '[^0-9]', '', 'g'), 10) = ${digits} and ${orders.createdAt} < ${before.toISOString()}::timestamptz`)
      .orderBy(orders.createdAt)
      .limit(20),
  ]);
  const known = [...fromChats, ...fromOrders]
    .filter((r): r is { a: Attribution; at: Date } => Boolean(r.a && r.a.source && r.a.source !== "Direct" && r.a.medium !== "ad"))
    .sort((x, y) => x.at.getTime() - y.at.getTime());
  if (!known.length) return null;
  // The source only: the ad click, Google visitor and click id belong to that other visit.
  const first: Attribution = { ...known[0].a, matched: "phone" };
  delete first.ad;
  delete first.ga;
  delete first.clickId;
  return first;
}

/**
 * Where the customer first came from, found through the browser that paid.
 * Owner, 8 Dec 2026 (order #00036): the customer came from Google and left one
 * WhatsApp number in the studio, then paid a payment link made out to another
 * number, on their phone, which had no referrer ("Direct"). That phone had
 * opened their studio chat, so: the browsers that opened this order's pages →
 * the studio chats those browsers opened → those chats' own source and the
 * first source of the number left in them. Only when all those chats carry
 * ONE number (one customer): a staff phone that opened many chats is skipped.
 */
export async function sourceByPayingBrowser(orderId: string, before: Date): Promise<Attribution | null> {
  const db = await getDb();
  const visitors = await db
    .selectDistinct({ v: analyticsEvents.visitorId })
    .from(analyticsEvents)
    .where(sql`${analyticsEvents.path} like ${`/order/${orderId}%`} and ${analyticsEvents.visitorId} is not null`)
    .limit(5);
  const visitorIds = visitors.map((r) => r.v).filter((v): v is string => Boolean(v));
  if (!visitorIds.length) return null;
  const paths = await db
    .selectDistinct({ p: analyticsEvents.path })
    .from(analyticsEvents)
    .where(and(inArray(analyticsEvents.visitorId, visitorIds), sql`${analyticsEvents.path} like '/s/%'`, sql`${analyticsEvents.ts} <= ${before.toISOString()}::timestamptz`))
    .limit(50);
  const chatIds = [...new Set(paths.map((r) => r.p?.match(/^\/s\/([0-9a-f-]{36})/i)?.[1]?.toLowerCase()).filter((x): x is string => Boolean(x)))];
  if (!chatIds.length) return null;
  const chats = await db
    .select({ a: sessions.attribution, at: sessions.createdAt, w: sessions.customerWhatsapp })
    .from(sessions)
    .where(inArray(sessions.id, chatIds));
  const numbers = [...new Set(chats.map((c) => (c.w ? last10(c.w) : "")).filter((d) => d.length === 10))];
  if (numbers.length > 1) return null;
  const known: { a: Attribution; at: number }[] = [];
  for (const c of chats) {
    if (c.a?.source && c.a.source !== "Direct" && c.a.medium !== "ad") known.push({ a: c.a, at: Date.parse(c.a.at) || c.at.getTime() });
  }
  if (numbers.length === 1) {
    const byNumber = await sourceByPhone(numbers[0], before);
    if (byNumber) known.push({ a: byNumber, at: Date.parse(byNumber.at) || 0 });
  }
  if (!known.length) return null;
  known.sort((x, y) => x.at - y.at);
  const first: Attribution = { ...known[0].a, matched: "device" };
  delete first.ad;
  delete first.ga;
  delete first.clickId;
  return first;
}

/** An order whose own visit didn't say where they came from (no cookie, or "Direct"). */
export const sourceUnknown = (a: Attribution | null | undefined) => !a || a.source === "Direct";

/**
 * Should the source this WhatsApp number came from earlier replace this visit's
 * own? Yes when the visit says nothing ("Direct"), and also when the number
 * arrived from somewhere else first: first touch wins. Owner, 20 Nov 2026
 * (order #00027): found us on ChatGPT and left their number in the studio,
 * searched "yours3d" on Google nine minutes later, paid, and the order showed
 * "Google · free search".
 */
export function phoneSourceFirst(own: Attribution | null | undefined, found: Attribution): boolean {
  if (sourceUnknown(own)) return true;
  if (found.source === own!.source) return false;
  const first = Date.parse(found.at);
  const mine = Date.parse(own!.at);
  return Number.isFinite(first) && Number.isFinite(mine) && first < mine;
}

/** The recovered first-touch source, keeping this order's own ad click, city and Google visitor. */
export function withPhoneSource(own: Attribution | null | undefined, found: Attribution): Attribution {
  const ad = adOf(own);
  return {
    ...found,
    ...(ad ? { ad } : {}),
    ...(own?.clickId ? { clickId: own.clickId } : {}),
    ...(own?.ga ? { ga: own.ga } : {}),
    ...(own?.city ? { city: own.city } : {}),
  };
}

/** Add an ad found by phone to an order's source (keeping the first-touch source when there is one). */
export function withPhoneAd(attribution: Attribution | null | undefined, ad: AdTouch): Attribution {
  return attribution ? { ...attribution, ad } : { source: ad.source, medium: "ad", landing: ad.landing, at: ad.at, ad };
}

// ---------------------------------------------------------------------------
// All clues for one order (owner, 8 Dec 2026)
// ---------------------------------------------------------------------------

/** The same phone connection: IPv6 /64 blocks are per phone for days; IPv4 is often shared, so only hours. */
const NET_V6_WINDOW_MS = 14 * 86_400_000;
const NET_V4_WINDOW_MS = 12 * 3600_000;
/** Same full name counts only with the same pincode, or within this time. */
const NAME_WINDOW_MS = 7 * 86_400_000;
/** One-way connection keys on analytics events are cleared after this. */
export const NET_KEY_KEEP_MS = 30 * 86_400_000;

/** Connection + device key ("6:<hash>" / "4:<hash>"), never the address itself. */
export function netKey(ip: string | null | undefined, ua: string | null | undefined): string | null {
  const k = hintKey(ip, ua);
  return k ? `${k.v6 ? "6" : "4"}:${k.key}` : null;
}

/** Full name for matching: lower-case letters, at least two words ("Ravi Kumar"), or null. */
export function nameKey(name: string | null | undefined): string | null {
  const words = (name ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  return words.length >= 2 && words.join("").length >= 6 ? words.join(" ") : null;
}

const known = (a: Attribution | null | undefined): a is Attribution => Boolean(a?.source && a.source !== "Direct" && a.medium !== "ad");

/** The first-touch part of a found source: the other visit's ad, Google visitor and click id stay there. */
function bare(a: Attribution, via: MatchVia): Attribution {
  const x: Attribution = { ...a, matched: via };
  delete x.ad;
  delete x.ga;
  delete x.clickId;
  return x;
}

const fileIdOf = (url: string | null | undefined) => url?.match(/\/api\/files\/([A-Za-z0-9_-]{8,80})/)?.[1] ?? null;

/** Every file the order points at: the design and each cart line's design and photos. */
export function orderFileIds(order: Pick<OrderRow, "imageUrl" | "items"> & Partial<Pick<OrderRow, "approvedImageUrl" | "photos">>): string[] {
  const urls = [order.imageUrl, order.approvedImageUrl, ...(order.photos ?? []), ...(order.items ?? []).flatMap((i) => [i.imageUrl, ...(i.photos ?? [])])];
  return [...new Set(urls.map(fileIdOf).filter((x): x is string => Boolean(x)))];
}

type Row = { a: Attribution | null; at: Date; via: MatchVia; strong: boolean };
type EventRow = { source: string; medium: string; campaign: string | null; term: string | null; referrer: string | null; landing: string | null; city: string | null; ts: Date };

function eventAttribution(e: EventRow): Attribution {
  return {
    source: e.source,
    medium: e.medium,
    landing: e.landing ?? "/",
    at: new Date(e.ts).toISOString(),
    ...(e.referrer ? { referrer: e.referrer } : {}),
    ...(e.campaign ? { campaign: e.campaign } : {}),
    ...(e.term ? { term: e.term } : {}),
    ...(e.city ? { city: e.city } : {}),
  };
}

/**
 * Every earlier arrival tied to this order, with how it was tied. Read-only.
 * `before`: nothing newer than this counts.
 */
export async function orderSourceClues(order: OrderRow, before: Date): Promise<{ clues: SourceClue[]; ads: AdTouch[] }> {
  const db = await getDb();
  const beforeIso = before.toISOString();
  const rows: Row[] = [];
  const add = (a: Attribution | null | undefined, at: Date, via: MatchVia, strong = true) => rows.push({ a: a ?? null, at: new Date(at), via, strong });
  const chatsVia = async (ids: string[], via: MatchVia) => {
    if (!ids.length) return;
    const chats = await db
      .select({ a: sessions.attribution, at: sessions.createdAt })
      .from(sessions)
      .where(and(inArray(sessions.id, ids.slice(0, 50)), lte(sessions.createdAt, before)));
    for (const c of chats) add(c.a, c.at, via);
  };
  const byNumber = async (digits: string, via: MatchVia) => {
    if (digits.length !== 10) return;
    const [chats, others] = await Promise.all([
      db
        .select({ a: sessions.attribution, at: sessions.createdAt })
        .from(sessions)
        .where(sql`right(regexp_replace(${sessions.customerWhatsapp}, '[^0-9]', '', 'g'), 10) = ${digits} and ${sessions.createdAt} <= ${beforeIso}::timestamptz`)
        .orderBy(sessions.createdAt)
        .limit(20),
      db
        .select({ a: orders.attribution, at: orders.createdAt })
        .from(orders)
        .where(sql`right(regexp_replace(${orders.whatsapp}, '[^0-9]', '', 'g'), 10) = ${digits} and ${orders.id} <> ${order.id} and ${orders.createdAt} <= ${beforeIso}::timestamptz`)
        .orderBy(orders.createdAt)
        .limit(20),
    ]);
    for (const r of [...chats, ...others]) add(r.a, r.at, via);
  };

  const steps: Promise<unknown>[] = [];

  // 1. The order's own studio chat.
  if (order.sessionId) steps.push(chatsVia([order.sessionId], "design"));

  // 2. The same WhatsApp number (a studio chat or another order).
  steps.push(byNumber(last10(order.whatsapp ?? ""), "phone"));

  // 3. The same email (checkout or studio delivery address).
  const email = order.shipping?.email?.trim().toLowerCase();
  if (email && email.includes("@")) {
    steps.push(
      (async () => {
        const [chats, others] = await Promise.all([
          db
            .select({ a: sessions.attribution, at: sessions.createdAt })
            .from(sessions)
            .where(sql`lower(${sessions.shipping}->>'email') = ${email} and ${sessions.createdAt} <= ${beforeIso}::timestamptz`)
            .limit(20),
          db
            .select({ a: orders.attribution, at: orders.createdAt })
            .from(orders)
            .where(sql`lower(${orders.shipping}->>'email') = ${email} and ${orders.id} <> ${order.id} and ${orders.createdAt} <= ${beforeIso}::timestamptz`)
            .limit(20),
        ]);
        for (const r of [...chats, ...others]) add(r.a, r.at, "email");
      })(),
    );
  }

  // 4. The same photo: the chat each design/photo was made or uploaded in, and the same bytes uploaded in another chat.
  const fileIds = orderFileIds(order);
  if (fileIds.length) {
    steps.push(
      (async () => {
        const own = await db
          .select({ id: files.id, session: files.sessionId, size: files.size })
          .from(files)
          .where(and(inArray(files.id, fileIds.slice(0, 20)), ne(files.kind, "admin")));
        const chatIds = new Set(own.map((f) => f.session).filter((x): x is string => Boolean(x)));
        for (const f of own) {
          const same = await db
            .select({ session: files.sessionId })
            .from(files)
            .where(
              sql`${files.size} = ${f.size} and ${files.id} <> ${f.id} and ${files.kind} = 'upload' and ${files.sessionId} is not null and md5(${files.data}) = (select md5(x.data) from files x where x.id = ${f.id})`,
            )
            .limit(10);
          for (const s of same) if (s.session) chatIds.add(s.session);
        }
        await chatsVia([...chatIds], "photo");
      })(),
    );
  }

  // 5. The browsers that opened this order's pages: their own arrivals, and the chats they opened or own.
  steps.push(
    (async () => {
      const visitors = (
        await db
          .selectDistinct({ v: analyticsEvents.visitorId })
          .from(analyticsEvents)
          .where(sql`${analyticsEvents.path} like ${`/order/${order.id}%`} and ${analyticsEvents.visitorId} is not null`)
          .limit(5)
      )
        .map((r) => r.v)
        .filter((v): v is string => Boolean(v));
      if (!visitors.length) return;
      const arrivals = await db
        .select({
          source: analyticsEvents.source,
          medium: analyticsEvents.medium,
          campaign: analyticsEvents.campaign,
          term: analyticsEvents.term,
          referrer: analyticsEvents.referrer,
          landing: analyticsEvents.landing,
          city: analyticsEvents.city,
          ts: analyticsEvents.ts,
        })
        .from(analyticsEvents)
        .where(and(inArray(analyticsEvents.visitorId, visitors), ne(analyticsEvents.source, "Direct"), lte(analyticsEvents.ts, before)))
        .orderBy(analyticsEvents.ts)
        .limit(1);
      for (const e of arrivals) add(eventAttribution(e), e.ts, "device");
      const [viewed, owned] = await Promise.all([
        db
          .selectDistinct({ p: analyticsEvents.path })
          .from(analyticsEvents)
          .where(and(inArray(analyticsEvents.visitorId, visitors), sql`${analyticsEvents.path} like '/s/%'`, lte(analyticsEvents.ts, before)))
          .limit(50),
        db.select({ id: sessions.id }).from(sessions).where(inArray(sessions.ownerId, visitors)).limit(50),
      ]);
      const chatIds = [
        ...new Set([
          ...viewed.map((r) => r.p?.match(/^\/s\/([0-9a-f-]{36})/i)?.[1]?.toLowerCase()).filter((x): x is string => Boolean(x)),
          ...owned.map((r) => r.id),
        ]),
      ];
      if (!chatIds.length) return;
      const numbers = await db
        .select({ w: sessions.customerWhatsapp })
        .from(sessions)
        .where(and(inArray(sessions.id, chatIds.slice(0, 50)), sql`${sessions.customerWhatsapp} is not null`));
      const digits = [...new Set(numbers.map((n) => last10(n.w ?? "")).filter((d) => d.length === 10))];
      // A staff phone that opened several customers' chats is not this customer.
      if (digits.length > 1) return;
      await chatsVia(chatIds, "device");
      if (digits.length === 1) await byNumber(digits[0], "device");
    })(),
  );

  // 6. Weak: the same phone connection (one-way key) shortly before.
  const nk = netKey(order.customerIp, order.metaClick?.userAgent);
  if (nk) {
    // The window ends when the order was placed (the connection is the order's own).
    // Payment-link orders keep the IP of the customer's browser that opened the link, so their window ends at payment.
    const anchor = order.source === "custom" ? (order.paidAt ?? before) : order.createdAt;
    const placed = new Date(Math.min(new Date(anchor).getTime(), before.getTime()));
    const since = new Date(placed.getTime() - (nk.startsWith("6:") ? NET_V6_WINDOW_MS : NET_V4_WINDOW_MS));
    steps.push(
      (async () => {
        const [first] = await db
          .select({
            source: analyticsEvents.source,
            medium: analyticsEvents.medium,
            campaign: analyticsEvents.campaign,
            term: analyticsEvents.term,
            referrer: analyticsEvents.referrer,
            landing: analyticsEvents.landing,
            city: analyticsEvents.city,
            ts: analyticsEvents.ts,
          })
          .from(analyticsEvents)
          .where(and(eq(analyticsEvents.netKey, nk), ne(analyticsEvents.source, "Direct"), gte(analyticsEvents.ts, since), lte(analyticsEvents.ts, placed)))
          .orderBy(analyticsEvents.ts)
          .limit(1);
        if (first) add(eventAttribution(first), first.ts, "network", false);
        const others = await db
          .select({ a: orders.attribution, at: orders.createdAt, ip: orders.customerIp, mc: orders.metaClick })
          .from(orders)
          .where(sql`${orders.id} <> ${order.id} and ${orders.customerIp} is not null and ${orders.createdAt} between ${since.toISOString()}::timestamptz and ${placed.toISOString()}::timestamptz`)
          .limit(200);
        for (const o of others) if (netKey(o.ip, o.mc?.userAgent) === nk) add(o.a, o.at, "network", false);
      })(),
    );
  }

  // 7. Weak: the same full name, with the same pincode or within a week.
  const name = nameKey(order.customerName || order.shipping?.name);
  if (name) {
    const pin = order.shipping?.pincode?.trim() || null;
    const last = name.split(" ").at(-1)!;
    const near = (at: Date, otherPin: string | null | undefined) =>
      Boolean(pin && otherPin?.trim() === pin) || Math.abs(new Date(at).getTime() - new Date(order.createdAt).getTime()) <= NAME_WINDOW_MS;
    steps.push(
      (async () => {
        const [chats, others] = await Promise.all([
          db
            .select({ a: sessions.attribution, at: sessions.createdAt, n: sessions.customerName, s: sessions.shipping })
            .from(sessions)
            .where(sql`lower(${sessions.customerName}) like ${`%${last}%`} and ${sessions.createdAt} <= ${beforeIso}::timestamptz`)
            .limit(50),
          db
            .select({ id: orders.id, a: orders.attribution, at: orders.createdAt, n: orders.customerName, s: orders.shipping })
            .from(orders)
            .where(sql`lower(coalesce(${orders.customerName}, ${orders.shipping}->>'name', '')) like ${`%${last}%`} and ${orders.createdAt} <= ${beforeIso}::timestamptz`)
            .limit(50),
        ]);
        for (const c of chats) if (nameKey(c.n) === name && near(c.at, c.s?.pincode)) add(c.a, c.at, "name", false);
        for (const o of others) if (o.id !== order.id && nameKey(o.n || o.s?.name) === name && near(o.at, o.s?.pincode)) add(o.a, o.at, "name", false);
      })(),
    );
  }

  await Promise.all(steps);

  const clues: SourceClue[] = [];
  const ads: AdTouch[] = [];
  for (const r of rows) {
    if (known(r.a)) clues.push({ a: bare(r.a, r.via), at: Date.parse(r.a.at) || r.at.getTime(), via: r.via, strong: r.strong });
    if (!r.strong) continue;
    const ad = adOf(r.a);
    const at = ad ? Date.parse(ad.at) : NaN;
    if (!ad || !Number.isFinite(at) || at > before.getTime() || before.getTime() - at > PHONE_AD_WINDOW_MS) continue;
    ads.push({ ...ad, via: r.via === "phone" ? "phone" : "match" });
  }
  return { clues, ads };
}

const earliest = (xs: SourceClue[]) => xs.reduce<SourceClue | null>((b, x) => (!b || x.at < b.at ? x : b), null);

/**
 * The order's source after every clue (pure): the earliest strong clue wins
 * (and replaces a later, different source: first touch); a weak clue only
 * fills in an unknown order; then the latest ad click found, if the order has none.
 */
export function chooseOrderSource(own: Attribution | null, clues: SourceClue[], ads: AdTouch[]): Attribution | null {
  let attribution = own;
  const strong = earliest(clues.filter((c) => c.strong));
  const weak = earliest(clues.filter((c) => !c.strong));
  if (strong) {
    if (phoneSourceFirst(attribution, strong.a)) attribution = withPhoneSource(attribution, strong.a);
  } else if (weak && sourceUnknown(attribution)) {
    attribution = withPhoneSource(attribution, weak.a);
  }
  if (!adOf(attribution) && ads.length) {
    const latest = ads.reduce((b, x) => (Date.parse(x.at) > Date.parse(b.at) ? x : b));
    attribution = withPhoneAd(attribution, latest);
  }
  return attribution;
}

function stable(v: unknown): string {
  if (v === null || v === undefined || typeof v !== "object") return JSON.stringify(v ?? null);
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o)
    .filter((k) => o[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${stable(o[k])}`)
    .join(",")}}`;
}

/**
 * Re-check one order's source with every clue and save it when it changed.
 * Never throws. Returns true when the order was updated.
 */
export async function refreshOrderSource(orderId: string, before = new Date()): Promise<boolean> {
  try {
    const db = await getDb();
    const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
    if (!order) return false;
    const own = order.attribution ?? null;
    const { clues, ads } = await orderSourceClues(order, before);
    const next = chooseOrderSource(own, clues, ads);
    if (!next || stable(next) === stable(own)) return false;
    await db.update(orders).set({ attribution: next, updatedAt: new Date() }).where(eq(orders.id, orderId));
    log("info", "order_source_recovered", { orderId, from: own?.source ?? null, to: next.source, matched: next.matched ?? null, ad: next.ad?.source ?? null });
    return true;
  } catch (err) {
    log("warn", "order_source_recover_failed", { orderId, err: errStr(err) });
    return false;
  }
}

/** Re-check every order of the last `days` days: a later chat, visit or payment may tie an order to its source. */
export async function recheckOrderSources(days = 365): Promise<{ checked: number; changed: number }> {
  const db = await getDb();
  const recent = await db
    .select({ id: orders.id })
    .from(orders)
    .where(gte(orders.createdAt, new Date(Date.now() - days * 86_400_000)))
    .orderBy(desc(orders.createdAt))
    .limit(2000);
  let changed = 0;
  for (const o of recent) if (await refreshOrderSource(o.id)) changed++;
  // The one-way connection keys are only needed for a few weeks.
  await db
    .update(analyticsEvents)
    .set({ netKey: null })
    .where(and(sql`${analyticsEvents.netKey} is not null`, lte(analyticsEvents.ts, new Date(Date.now() - NET_KEY_KEEP_MS))))
    .catch(() => {});
  return { checked: recent.length, changed };
}

/** Background job: re-check order sources two minutes after start and every 6 hours. ORDER_SOURCE_RECHECK=off disables it. */
export function startOrderSourceRecheck(): void {
  const run = () =>
    recheckOrderSources()
      .then((r) => log("info", "order_sources_rechecked", r))
      .catch((err) => log("warn", "order_sources_recheck_failed", { err: errStr(err) }));
  setTimeout(run, 2 * 60_000).unref?.();
  setInterval(run, 6 * 3600_000).unref?.();
}
