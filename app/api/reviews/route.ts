import { notifyOwner } from "@/lib/alerts";
import { getOrder } from "@/lib/data/orders";
import { createReview, getReviewForOrder } from "@/lib/data/reviews";
import { getProduct } from "@/lib/data/site";
import { getOwnerId } from "@/lib/owner";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { MAX_UPLOAD_BYTES, saveFile, sniffImageType } from "@/lib/storage";
import { UUID_RE } from "@/lib/utils";

/**
 * Customer review (multipart). Saved as "pending" — nothing appears on the
 * site until the owner approves it in /admin/reviews. Reviews written from
 * an order page are linked to that order ("Verified buyer").
 */
export async function POST(req: Request) {
  const ip = clientIp(req);
  const limited = await rateLimit(`review:${ip}`, 5, 60 * 60);
  if (!limited.ok) return Response.json({ error: "Thanks! You've sent a few reviews already — please try again later." }, { status: 429 });

  const form = await req.formData().catch(() => null);
  if (!form) return Response.json({ error: "Invalid request" }, { status: 400 });
  const field = (k: string) => String(form.get(k) ?? "").trim();
  if (field("website")) return Response.json({ ok: true }); // bots fill the hidden field

  const rating = Number(field("rating"));
  const name = field("name").slice(0, 60);
  const city = field("city").slice(0, 40);
  const body = field("body");
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return Response.json({ error: "Please choose a star rating." }, { status: 400 });
  if (name.length < 2) return Response.json({ error: "Please add your name." }, { status: 400 });
  if (body.length < 10) return Response.json({ error: "Please write a few words about your experience." }, { status: 400 });
  if (body.length > 1500) return Response.json({ error: "That's a long review — please keep it under 1,500 characters." }, { status: 400 });

  let productId = field("productId") || null;
  let orderId = field("orderId") || null;
  if (orderId) {
    const order = UUID_RE.test(orderId) ? await getOrder(orderId) : null;
    if (!order) return Response.json({ error: "Order not found." }, { status: 400 });
    if (await getReviewForOrder(orderId)) return Response.json({ error: "You've already reviewed this order — thank you!" }, { status: 400 });
    productId = order.items?.[0]?.productId ?? order.productId;
  } else {
    orderId = null;
  }
  if (productId && !(productId.length <= 80 && (await getProduct(productId)))) {
    return Response.json({ error: "Product not found." }, { status: 400 });
  }

  let photoUrl: string | null = null;
  const photo = form.get("photo");
  if (photo instanceof File && photo.size > 0) {
    if (photo.size > MAX_UPLOAD_BYTES) return Response.json({ error: "That photo is too large — please use one under 4 MB." }, { status: 413 });
    const data = Buffer.from(await photo.arrayBuffer());
    const mediaType = sniffImageType(data);
    if (!mediaType) return Response.json({ error: "Please attach a JPEG, PNG or WebP photo." }, { status: 415 });
    photoUrl = await saveFile(data, mediaType, "review");
  }

  const id = crypto.randomUUID();
  await createReview({
    id,
    productId,
    orderId,
    name,
    city,
    rating,
    body,
    photoUrl,
    ownerId: await getOwnerId(),
    ip: ip === "local" ? null : ip,
  });
  void notifyOwner({ type: "review", rating, name, body, verified: Boolean(orderId) });
  return Response.json({ ok: true });
}
