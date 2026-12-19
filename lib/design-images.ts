import "server-only";
import { errStr, log } from "@/lib/log";
import { fileIdFromUrl, loadFile } from "@/lib/storage";

/**
 * Customer designs as ready-to-send pictures (owner, 9 Nov 2026): one wide
 * card for the WhatsApp link preview, and plain JPEGs for Telegram alerts.
 * Only designs are used here, never the customer's own photo.
 */

/** The stored design's bytes; demo-mode art (a public path) is fetched from the site itself. */
async function designBytes(url: string, origin: string): Promise<Buffer | null> {
  try {
    const id = fileIdFromUrl(url);
    if (id) return (await loadFile(id))?.data ?? null;
    if (!url.startsWith("/") || url.startsWith("//")) return null;
    const res = await fetch(new URL(url, origin), { signal: AbortSignal.timeout(8000), cache: "no-store" });
    return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
  } catch (err) {
    log("warn", "design_image_load_failed", { url, err: errStr(err) });
    return null;
  }
}

/** A design as a JPEG no wider/taller than `max` px (Telegram photos). */
export async function designJpeg(url: string, origin: string, max = 1280): Promise<Buffer | null> {
  const data = await designBytes(url, origin);
  if (!data) return null;
  try {
    const sharp = (await import("sharp")).default;
    return await sharp(data, { failOn: "none", density: 144 })
      .rotate()
      .resize({ width: max, height: max, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 85 })
      .toBuffer();
  } catch (err) {
    log("warn", "design_jpeg_failed", { url, err: errStr(err) });
    return null;
  }
}

export const CARD = { width: 1200, height: 630 } as const;
const PAD = 24;
const GAP = 16;
const BACKGROUND = "#f4efe6";

/**
 * Up to two designs side by side on one 1200×630 JPEG. WhatsApp shows a wide
 * picture like this as a big preview above the link; a tall single design
 * only gets a small thumbnail. null when no design could be read.
 */
export async function designCard(urls: string[], origin: string): Promise<Buffer | null> {
  const loaded = (await Promise.all(urls.slice(0, 2).map((u) => designBytes(u, origin)))).filter((b): b is Buffer => Boolean(b));
  if (!loaded.length) return null;
  try {
    const sharp = (await import("sharp")).default;
    const slotW = Math.floor((CARD.width - 2 * PAD - GAP * (loaded.length - 1)) / loaded.length);
    const slotH = CARD.height - 2 * PAD;
    const tiles = await Promise.all(
      loaded.map((data) =>
        sharp(data, { failOn: "none", density: 144 })
          .rotate()
          .flatten({ background: "#ffffff" })
          .resize({ width: slotW, height: slotH, fit: "contain", background: "#ffffff" })
          .png()
          .toBuffer(),
      ),
    );
    return await sharp({ create: { width: CARD.width, height: CARD.height, channels: 3, background: BACKGROUND } })
      .composite(tiles.map((input, i) => ({ input, left: PAD + i * (slotW + GAP), top: PAD })))
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();
  } catch (err) {
    log("warn", "design_card_failed", { err: errStr(err) });
    return null;
  }
}

/** Changes whenever the designs change, so WhatsApp and Telegram never reuse an old card. */
export function designCardVersion(urls: string[]): string {
  let h = 0;
  for (const ch of urls.slice(0, 2).join("|")) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h.toString(36);
}
