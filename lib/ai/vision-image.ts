import "server-only";
import { errStr, log } from "@/lib/log";

/**
 * Photos are re-sent to the chat model on every step of every turn, and
 * vision input is billed by pixel area. The assistant only needs to *see*
 * who is in the photo, so it gets a 768px copy; image generation still uses
 * the full-resolution original. Falls back to the original on any error.
 */
const MAX_DIM = 768;

export async function visionCopy(data: Buffer, mediaType: string): Promise<{ data: Buffer; mediaType: string }> {
  try {
    const sharp = (await import("sharp")).default;
    const img = sharp(data, { failOn: "none" }).rotate();
    const meta = await img.metadata();
    if ((meta.width ?? 0) <= MAX_DIM && (meta.height ?? 0) <= MAX_DIM && data.length < 300_000) return { data, mediaType };
    const out = await img
      .resize({ width: MAX_DIM, height: MAX_DIM, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 82 })
      .toBuffer();
    return { data: out, mediaType: "image/jpeg" };
  } catch (err) {
    log("warn", "vision_copy_failed", { err: errStr(err) });
    return { data, mediaType };
  }
}
