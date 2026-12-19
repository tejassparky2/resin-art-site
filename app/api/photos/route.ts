import { clientIp, rateLimit } from "@/lib/ratelimit";
import { MAX_UPLOAD_BYTES, saveFile, sniffImageType } from "@/lib/storage";

export const maxDuration = 60;

/**
 * A customer's photo for their order (multipart "file"), uploaded from a
 * product page or the cart. No AI touches it — the team designs from it by
 * hand. Verified as a real image by its bytes and stored privately.
 */
export async function POST(req: Request) {
  const limited = await rateLimit(`photo:${clientIp(req)}`, 30, 10 * 60);
  if (!limited.ok) {
    return Response.json(
      { error: "Too many uploads — please wait a few minutes, or send your photos on WhatsApp." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } },
    );
  }
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return Response.json({ error: "No file provided" }, { status: 400 });
  if (file.size > MAX_UPLOAD_BYTES) return Response.json({ error: "That photo is too large — please use one under 4 MB." }, { status: 413 });
  const data = Buffer.from(await file.arrayBuffer());
  const mediaType = sniffImageType(data);
  if (!mediaType) {
    return Response.json({ error: "Please upload a JPEG, PNG or WebP photo (HEIC isn't supported — export it as JPEG)." }, { status: 415 });
  }
  const url = await saveFile(data, mediaType, "photo");
  return Response.json({ url });
}
