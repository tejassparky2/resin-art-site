import { getCartLines, syncCart } from "@/lib/data/carts";
import { getOwnerId } from "@/lib/owner";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { UUID_RE } from "@/lib/utils";

/** Mirror this browser's cart (for funnel stats and abandoned-cart follow-up). */
export async function POST(req: Request) {
  if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return Response.json({ error: "Invalid request" }, { status: 415 });
  }
  const limited = await rateLimit(`cart:${clientIp(req)}`, 120, 10 * 60);
  if (!limited.ok) return Response.json({ error: "Too many requests" }, { status: 429 });
  const ownerId = await getOwnerId();
  if (!ownerId) return Response.json({ id: "" });
  let body: { lines?: unknown; checkout?: unknown; contact?: { name?: unknown; phone?: unknown } };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }
  const { id } = await syncCart(ownerId, {
    lines: body.lines,
    checkout: body.checkout === true,
    contact: body.contact && typeof body.contact === "object" ? body.contact : undefined,
  });
  return Response.json({ id });
}

/** "Restore my cart" link (sent on WhatsApp): the cart id is the secret. */
export async function GET(req: Request) {
  const limited = await rateLimit(`cart-restore:${clientIp(req)}`, 30, 10 * 60);
  if (!limited.ok) return Response.json({ error: "Too many requests" }, { status: 429 });
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!UUID_RE.test(id)) return Response.json({ lines: [] }, { status: 400 });
  return Response.json({ lines: (await getCartLines(id)) ?? [] });
}
