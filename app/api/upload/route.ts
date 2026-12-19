import { isStudioBlocked, STUDIO_BLOCKED_MESSAGE } from "@/lib/studio-block";
import { claimSession } from "@/lib/data/sessions";
import { getOwnerId, getResolvedAttribution } from "@/lib/owner";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { MAX_UPLOAD_BYTES, saveFile, sniffImageType } from "@/lib/storage";
import { UUID_RE } from "@/lib/utils";

export const maxDuration = 60;

/** Plain words for a phone user: HEIC photos (many Samsung/iPhone cameras) can't be opened here yet. */
const UNSUPPORTED_PHOTO =
  "We couldn't open this photo's format. Please take a screenshot of the photo and upload the screenshot, or send the photo to us on WhatsApp.";

/**
 * Customer photo upload (multipart: "file" + "sessionId"). The browser
 * downscales first; here we verify it really is an image (magic bytes, not
 * the claimed type) and store it privately.
 */
export async function POST(req: Request) {
  const limited = await rateLimit(`upload:${clientIp(req)}`, 20, 10 * 60);
  if (!limited.ok) {
    return Response.json(
      { error: "Too many uploads — please wait a few minutes and try again." },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } },
    );
  }

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const sessionId = String(form?.get("sessionId") ?? "");
  if (!(file instanceof File)) return Response.json({ error: "No file provided" }, { status: 400 });
  if (!UUID_RE.test(sessionId)) return Response.json({ error: "Invalid session" }, { status: 400 });
  if (file.size > MAX_UPLOAD_BYTES) {
    return Response.json(
      { error: "That image is too large. Please use a JPEG or PNG under 4 MB." },
      { status: 413 },
    );
  }

  const ownerId = await getOwnerId();
  if (ownerId && (await isStudioBlocked(ownerId))) return Response.json({ error: STUDIO_BLOCKED_MESSAGE }, { status: 403 });
  if (!ownerId || !(await claimSession(sessionId, ownerId, await getResolvedAttribution()))) {
    return Response.json({ error: "This design belongs to another browser." }, { status: 403 });
  }

  const data = Buffer.from(await file.arrayBuffer());
  const mediaType = sniffImageType(data);
  if (!mediaType) {
    // 4 Dec 2026: a customer's 3.3 MB phone photo was refused here and their chat stayed empty.
    // Log only the format marker (no image data, no personal details) so we can tell what it was.
    const brand = data.subarray(4, 8).toString("latin1") === "ftyp" ? data.subarray(8, 12).toString("latin1") : "";
    console.warn("upload rejected", { claimed: file.type || "-", size: data.length, ftyp: brand || "-", head: data.subarray(0, 4).toString("hex") });
    return Response.json({ error: UNSUPPORTED_PHOTO }, { status: 415 });
  }
  const url = await saveFile(data, mediaType, "upload", sessionId);
  return Response.json({ url, mediaType });
}
