import "server-only";
import { cookies, headers } from "next/headers";
import { SOURCE_COOKIE, decodeAttribution, encodeAttribution, type Attribution } from "@/lib/attribution";
import { ipFromHeaders } from "@/lib/ratelimit";
import { resolveSource } from "@/lib/source-match";

// Keep in sync with proxy.ts, which mints the cookie.
export const OWNER_COOKIE = "yi3d_owner";

/**
 * The visitor's anonymous browser identity (random UUID set by proxy.ts).
 * Scopes "My designs" and decides who may continue a design chat.
 */
export async function getOwnerId(): Promise<string | null> {
  return (await cookies()).get(OWNER_COOKIE)?.value ?? null;
}

/** Where this visitor first came from (set by proxy.ts), or null if unknown. */
export async function getAttribution(): Promise<Attribution | null> {
  return decodeAttribution((await cookies()).get(SOURCE_COOKIE)?.value);
}

/**
 * Like getAttribution, but a "Direct" visitor who just switched apps on the
 * same phone (or opened a design link) keeps the real source — see
 * lib/source-match.ts. Use in route handlers that save leads and orders.
 */
export async function getResolvedAttribution(): Promise<Attribution | null> {
  const [jar, h] = await Promise.all([cookies(), headers()]);
  const a = decodeAttribution(jar.get(SOURCE_COOKIE)?.value);
  let path: string | undefined;
  try {
    path = h.get("referer") ? new URL(h.get("referer")!).pathname : undefined;
  } catch {
    path = undefined;
  }
  const r = await resolveSource(a, { ip: ipFromHeaders(h), ua: h.get("user-agent"), path, visitorId: jar.get(OWNER_COOKIE)?.value ?? null });
  if (r.upgraded && r.attribution) {
    try {
      jar.set(SOURCE_COOKIE, encodeAttribution(r.attribution), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 90 });
    } catch {
      /* not settable here; the next request resolves again */
    }
  }
  return r.attribution;
}
