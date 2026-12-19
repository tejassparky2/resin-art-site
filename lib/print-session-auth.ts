import "server-only";
import { checkPrintQueueKey } from "@/lib/admin-auth";
import { clientIp, rateLimit } from "@/lib/ratelimit";

/** Lets in only the figurines session's key ("Authorization: Bearer …"); null when it's fine. */
export async function refusePrintSession(req: Request): Promise<Response | null> {
  const key = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") ?? "")?.[1];
  if (key && checkPrintQueueKey(key)) return null;
  const limited = await rateLimit(`print-queue:${clientIp(req)}`, 20, 10 * 60);
  return Response.json({ error: limited.ok ? "Forbidden" : "Too many attempts" }, { status: limited.ok ? 403 : 429 });
}
