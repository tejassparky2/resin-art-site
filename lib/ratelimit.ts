import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { rateLimits } from "@/lib/db/schema";
import { errStr, log } from "@/lib/log";

/**
 * Fixed-window per-key rate limiting stored in Postgres, so it works on any
 * host without extra infrastructure. Fails open on database errors: a broken
 * limiter must never take the studio down.
 */
export async function rateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<{ ok: boolean; retryAfter: number }> {
  if (process.env.DISABLE_RATE_LIMITS === "true") return { ok: true, retryAfter: 0 };
  try {
    const db = await getDb();
    const window = Math.floor(Date.now() / 1000 / windowSeconds);
    const windowEnd = new Date((window + 1) * windowSeconds * 1000);
    const k = `${key}:${window}`;
    const [row] = await db
      .insert(rateLimits)
      .values({ key: k, count: 1, expiresAt: windowEnd })
      .onConflictDoUpdate({
        target: rateLimits.key,
        set: { count: sql`${rateLimits.count} + 1` },
      })
      .returning({ count: rateLimits.count });
    // Opportunistic cleanup of expired windows (cheap, indexed by pk scan).
    if (Math.random() < 0.02) {
      await db.delete(rateLimits).where(sql`${rateLimits.expiresAt} < now()`);
    }
    const retryAfter = Math.max(1, Math.ceil((windowEnd.getTime() - Date.now()) / 1000));
    return { ok: row.count <= limit, retryAfter };
  } catch (err) {
    log("error", "ratelimit_failed", { key, err: errStr(err) });
    return { ok: true, retryAfter: 0 };
  }
}

/**
 * The visitor's real IP. In production Caddy sets X-Real-IP to its resolved
 * client IP (Cloudflare's CF-Connecting-IP, trusted only from Cloudflare's own
 * ranges) and overwrites anything the browser sent, so it wins. The first
 * X-Forwarded-For entry is only a fallback for other hosts — it can be
 * spoofed behind Cloudflare, which appends to a client-supplied header.
 */
export function ipFromHeaders(h: Pick<Headers, "get">): string {
  return (
    h.get("x-real-ip")?.trim() ||
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "local"
  );
}

/** Caller IP as reported by the hosting proxy. */
export function clientIp(req: Request): string {
  return ipFromHeaders(req.headers);
}
