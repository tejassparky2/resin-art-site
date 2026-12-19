import { clientIp, rateLimit } from "@/lib/ratelimit";
import { checkReferral } from "@/lib/referral-check";
import { normalizePhone } from "@/lib/utils";

/** Live check for the cart's "Referral code" box. The real check repeats at checkout. */
export async function POST(req: Request) {
  if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return Response.json({ ok: false, error: "Invalid request" }, { status: 415 });
  }
  const limited = await rateLimit(`referral:${clientIp(req)}`, 20, 10 * 60);
  if (!limited.ok) return Response.json({ ok: false, error: "Too many tries — please wait a few minutes." }, { status: 429 });
  const body = (await req.json().catch(() => null)) as { code?: unknown; phone?: unknown } | null;
  const code = typeof body?.code === "string" ? body.code.slice(0, 20) : "";
  const phone = normalizePhone(body?.phone ?? "") ?? null;
  const result = await checkReferral(code, phone);
  return Response.json(result.ok ? { ok: true, code: result.code, discountInr: result.discountInr } : result, { status: result.ok ? 200 : 400 });
}
