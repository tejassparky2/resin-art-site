import { classifyVisit } from "@/lib/attribution";
import { browserName, deviceType, osName } from "@/lib/analytics-ua";

/**
 * Turns raw log hits (from scripts/export-visits.py) into analytics_events
 * rows: groups each visitor's hits into 30-minute sessions and labels each
 * session's source the same way live tracking does (classifyVisit).
 * Pure function — tested in tests/unit/analytics-import.test.ts.
 */
export type LogHit = {
  t: number; // unix seconds
  k: string; // visitor key (hash of connection + browser)
  ua: string;
  p: string;
  q: string;
  r: string;
  c: string | null;
  e: "page" | "cart" | "checkout" | "lead";
  pid: string | null;
};

export type ImportRow = {
  id: string;
  ts: Date;
  visitorId: string;
  sessionId: string;
  name: string;
  path: string;
  source: string;
  medium: string;
  campaign: string | null;
  referrer: string | null;
  landing: string;
  device: string;
  browser: string;
  os: string;
  country: string | null;
  region: null;
  city: null;
  productId: string | null;
  valueInr: null;
  newVisitor: boolean;
};

const GAP_S = 30 * 60;

export function buildImportRows(hits: LogHit[], origin: string, newId: () => string): ImportRow[] {
  const ownHost = new URL(origin).hostname;
  const byVisitor = new Map<string, LogHit[]>();
  for (const h of hits) {
    if (!h || typeof h.k !== "string" || typeof h.t !== "number") continue;
    const list = byVisitor.get(h.k) ?? [];
    list.push(h);
    byVisitor.set(h.k, list);
  }
  const rows: ImportRow[] = [];
  for (const [key, list] of byVisitor) {
    list.sort((a, b) => a.t - b.t);
    let sessionId = "";
    let last = -Infinity;
    let first = true;
    let base: Omit<ImportRow, "id" | "ts" | "name" | "path" | "productId" | "newVisitor"> | null = null;
    let newVisitor = true;
    for (const h of list) {
      if (h.t - last > GAP_S || !base) {
        // New session: classify from its first hit's URL and referrer.
        sessionId = `bf-${key.slice(0, 12)}-${Math.floor(h.t)}`;
        newVisitor = first;
        first = false;
        const url = `${origin}${h.p || "/"}${h.q ? `?${h.q}` : ""}`;
        const a = classifyVisit({ url, referer: h.r || null, userAgent: h.ua, ownHost });
        base = {
          visitorId: `bf-${key}`,
          sessionId,
          source: a.source,
          medium: a.medium,
          campaign: a.campaign ?? null,
          referrer: a.referrer ?? null,
          landing: a.landing,
          device: deviceType(h.ua),
          browser: browserName(h.ua),
          os: osName(h.ua),
          country: h.c,
          region: null,
          city: null,
          valueInr: null,
        };
      }
      last = h.t;
      const add = (name: string, productId: string | null = null) =>
        rows.push({ ...base!, id: `bf-${newId()}`, ts: new Date(h.t * 1000), name, path: h.p || "/", productId, newVisitor });
      if (h.e === "page") {
        add("page_view");
        if (h.pid) add("view_item", h.pid);
      } else if (h.e === "cart" && h.pid) add("add_to_cart", h.pid);
      else if (h.e === "checkout") add("begin_checkout");
      else if (h.e === "lead") add("generate_lead");
    }
  }
  return rows;
}
