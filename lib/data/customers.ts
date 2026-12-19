import "server-only";
import { desc, isNotNull } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { carts, orders, sessions } from "@/lib/db/schema";

/**
 * One row per person, keyed by WhatsApp number, merged from everything they
 * gave us: orders (shop + studio), design-studio leads and checkouts they
 * left. Used for the admin customer list and the CSV / Meta exports.
 */
export type Customer = {
  phone: string; // digits with country code, e.g. 919876543210
  name: string;
  email: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  pincode: string;
  firstSeen: Date;
  lastSeen: Date;
  orders: number;
  paidOrders: number;
  spentInr: number;
  lastOrderNumber: number | null;
  sources: ("order" | "studio" | "cart")[];
  /** Ticked "send me offers" on any checkout. */
  marketing: boolean;
};

function phoneKey(raw: string | null | undefined): string | null {
  const d = (raw ?? "").replace(/\D/g, "");
  if (d.length === 10) return `91${d}`;
  return d.length >= 11 && d.length <= 15 ? d : null;
}

export async function listCustomers(): Promise<Customer[]> {
  const db = await getDb();
  const [orderRows, sessionRows, cartRows] = await Promise.all([
    db.select().from(orders).orderBy(desc(orders.createdAt)).limit(20000),
    db
      .select({ phone: sessions.customerWhatsapp, name: sessions.customerName, createdAt: sessions.createdAt, updatedAt: sessions.updatedAt })
      .from(sessions)
      .where(isNotNull(sessions.customerWhatsapp))
      .limit(20000),
    db
      .select({ phone: carts.customerPhone, name: carts.customerName, createdAt: carts.createdAt, updatedAt: carts.updatedAt })
      .from(carts)
      .where(isNotNull(carts.customerPhone))
      .limit(20000),
  ]);

  const map = new Map<string, Customer>();
  const touch = (key: string, at: Date, source: Customer["sources"][number]) => {
    let c = map.get(key);
    if (!c) {
      c = {
        phone: key, name: "", email: "", line1: "", line2: "", city: "", state: "", pincode: "",
        firstSeen: at, lastSeen: at, orders: 0, paidOrders: 0, spentInr: 0, lastOrderNumber: null, sources: [], marketing: false,
      };
      map.set(key, c);
    }
    if (at < c.firstSeen) c.firstSeen = at;
    if (at > c.lastSeen) c.lastSeen = at;
    if (!c.sources.includes(source)) c.sources.push(source);
    return c;
  };

  // Orders first (newest first), so the latest details win.
  for (const o of orderRows) {
    const key = phoneKey(o.whatsapp);
    if (!key) continue;
    const c = touch(key, new Date(o.createdAt), "order");
    if (o.status !== "cancelled" && o.status !== "refunded") c.orders += 1;
    if (o.paidAt) {
      if (o.status !== "refunded") c.paidOrders += 1;
      c.spentInr += Math.max(0, (o.priceInr ?? 0) - (o.refundedInr ?? 0));
    }
    c.lastOrderNumber ??= o.orderNumber;
    c.name ||= o.customerName ?? o.shipping?.name ?? "";
    const s = o.shipping;
    if (s) {
      c.email ||= s.email;
      if (!c.city) Object.assign(c, { line1: s.line1, line2: s.line2, city: s.city, state: s.state, pincode: s.pincode });
      if (s.marketing) c.marketing = true;
    }
  }
  for (const s of sessionRows) {
    const key = phoneKey(s.phone);
    if (!key) continue;
    const c = touch(key, new Date(s.createdAt), "studio");
    if (new Date(s.updatedAt) > c.lastSeen) c.lastSeen = new Date(s.updatedAt);
    c.name ||= s.name ?? "";
  }
  for (const r of cartRows) {
    const key = phoneKey(r.phone);
    if (!key) continue;
    const c = touch(key, new Date(r.createdAt), "cart");
    if (new Date(r.updatedAt) > c.lastSeen) c.lastSeen = new Date(r.updatedAt);
    c.name ||= r.name ?? "";
  }
  return [...map.values()].sort((a, b) => b.lastSeen.getTime() - a.lastSeen.getTime());
}

// ── CSV ────────────────────────────────────────────────────────────────────

function cell(v: string | number | null | undefined): string {
  let s = v == null ? "" : String(v);
  // Spreadsheet formula injection guard.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
const row = (cells: (string | number | null | undefined)[]) => cells.map(cell).join(",");

export function customersCsv(list: Customer[]): string {
  const head = ["phone", "name", "email", "address_line1", "address_line2", "city", "state", "pincode", "orders", "paid_orders", "total_paid_inr", "last_order", "first_seen", "last_seen", "sources", "marketing_opt_in"];
  return [
    row(head),
    ...list.map((c) =>
      row([
        `+${c.phone}`, c.name, c.email, c.line1, c.line2, c.city, c.state, c.pincode, c.orders, c.paidOrders, c.spentInr,
        c.lastOrderNumber ? `#${String(c.lastOrderNumber).padStart(5, "0")}` : "",
        c.firstSeen.toISOString(), c.lastSeen.toISOString(), c.sources.join("+"), c.marketing ? "yes" : "no",
      ]),
    ),
  ].join("\n");
}

/**
 * Meta Ads "customer list" upload format (Audiences → Custom Audience →
 * Customer list). Meta normalises and hashes these on upload. "value" (total
 * paid) lets Meta build a value-based lookalike of your best customers.
 */
export function metaAudienceCsv(list: Customer[]): string {
  const split = (name: string) => {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    return { fn: parts[0] ?? "", ln: parts.length > 1 ? parts[parts.length - 1] : "" };
  };
  return [
    row(["phone", "email", "fn", "ln", "ct", "st", "zip", "country", "value"]),
    ...list.map((c) => {
      const { fn, ln } = split(c.name);
      return row([c.phone, c.email.toLowerCase(), fn.toLowerCase(), ln.toLowerCase(), c.city.toLowerCase(), c.state.toLowerCase(), c.pincode, "in", c.spentInr]);
    }),
  ].join("\n");
}
