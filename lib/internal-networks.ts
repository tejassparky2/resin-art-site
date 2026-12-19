import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { settings } from "@/lib/db/schema";

/**
 * "Don't count our WiFi" (owner, 19 Dec 2026: "visits from our wifi and desktop should not be counted").
 * Admin → Analytics marks the network the owner is on; every visit from it (any phone, PC or test
 * browser on that WiFi) is left out of Analytics. Only a one-way key of the network is stored, never the IP.
 *
 * IPv4: the address itself. IPv6: its /64, because a home line keeps the /64 while each phone and PC
 * rotates the rest of the address. Mobile data is not marked: there one address is shared by many
 * people, so customers would be left out too.
 */
export type InternalNetwork = { key: string; label: string; addedAt: string };

const SETTING = "internal_networks";

function expandV6(ip: string): string[] | null {
  const [head, tail, extra] = ip.split("::");
  if (extra !== undefined) return null;
  const h = head ? head.split(":") : [];
  const t = tail !== undefined ? (tail ? tail.split(":") : []) : [];
  const fill = tail !== undefined ? 8 - h.length - t.length : 0;
  if (fill < 0) return null;
  const groups = [...h, ...Array(fill).fill("0"), ...t];
  if (groups.length !== 8 || groups.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  return groups.map((g) => g.padStart(4, "0"));
}

/** The network an address belongs to ("1.2.3.4", or the first four IPv6 groups), or null. */
export function networkOf(ip: string | null | undefined): string | null {
  let s = (ip ?? "").trim().toLowerCase();
  if (!s || s === "local") return null;
  if (s.startsWith("::ffff:") && s.includes(".")) s = s.slice(7);
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(s)) return s;
  if (!s.includes(":")) return null;
  const g = expandV6(s.split("%")[0]);
  return g ? `${g.slice(0, 4).join(":")}::/64` : null;
}

export function networkKey(ip: string | null | undefined): string | null {
  const net = networkOf(ip);
  return net ? createHash("sha256").update(`y3d-net:${net}`).digest("hex").slice(0, 32) : null;
}

let cache: { at: number; list: InternalNetwork[] } | null = null;
const TTL_MS = 60_000;

export async function listInternalNetworks(): Promise<InternalNetwork[]> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.list;
  const db = await getDb();
  const [row] = await db.select().from(settings).where(eq(settings.key, SETTING)).limit(1);
  const raw = (row?.value as { nets?: InternalNetwork[] } | undefined)?.nets;
  const list = Array.isArray(raw) ? raw.filter((n) => n && typeof n.key === "string") : [];
  cache = { at: Date.now(), list };
  return list;
}

async function save(list: InternalNetwork[]): Promise<void> {
  const db = await getDb();
  const value = { nets: list };
  await db.insert(settings).values({ key: SETTING, value }).onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: new Date() } });
  cache = { at: Date.now(), list };
}

export async function isInternalNetwork(ip: string | null | undefined): Promise<boolean> {
  const key = networkKey(ip);
  if (!key) return false;
  return (await listInternalNetworks()).some((n) => n.key === key);
}

/** Marks the caller's network; returns false when the address can't be read (e.g. local tests). */
export async function addInternalNetwork(ip: string | null | undefined, label: string): Promise<boolean> {
  const key = networkKey(ip);
  if (!key) return false;
  const list = await listInternalNetworks();
  if (list.some((n) => n.key === key)) return true;
  await save([...list, { key, label: label.trim().slice(0, 40) || "Our WiFi", addedAt: new Date().toISOString() }]);
  return true;
}

export async function removeInternalNetwork(key: string): Promise<void> {
  await save((await listInternalNetworks()).filter((n) => n.key !== key));
}
