import { IMAGE_WIDTHS } from "@/lib/img";
import { errStr, log } from "@/lib/log";
import { loadFile } from "@/lib/storage";

/**
 * Serve a stored image. Ids are random UUIDs; content is immutable.
 * `?w=<width>` returns a resized WebP (one of IMAGE_WIDTHS) — far smaller for
 * phones and Core Web Vitals. Only shop/gallery images (uploaded in admin)
 * may be indexed by search engines; customers' photos and designs are noindex.
 */
const RESIZABLE = new Set(["image/png", "image/jpeg", "image/webp", "image/avif"]);
const MAX_CACHE_BYTES = 64 * 1024 * 1024;
const cache = new Map<string, Buffer>();
let cachedBytes = 0;

function remember(key: string, buf: Buffer) {
  if (buf.length > 4 * 1024 * 1024) return;
  cache.set(key, buf);
  cachedBytes += buf.length;
  while (cachedBytes > MAX_CACHE_BYTES) {
    const oldest = cache.keys().next().value as string;
    cachedBytes -= cache.get(oldest)?.length ?? 0;
    cache.delete(oldest);
  }
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
  const file = await loadFile(id);
  if (!file) return new Response("Not found", { status: 404 });
  const headers: Record<string, string> = {
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    ...(file.kind === "admin" ? {} : { "X-Robots-Tag": "noindex" }),
  };

  const w = Number(new URL(req.url).searchParams.get("w"));
  const jpeg = new URL(req.url).searchParams.get("jpg") === "1";
  if ((IMAGE_WIDTHS as readonly number[]).includes(w) && RESIZABLE.has(file.mediaType)) {
    // The format is part of the key: a WebP cached first must never be served as ?jpg=1.
    const key = `${id}:${w}:${jpeg ? "jpg" : "webp"}`;
    let out = cache.get(key);
    if (out) {
      cache.delete(key); // keep recently used entries at the end
      cache.set(key, out);
    } else {
      try {
        const sharp = (await import("sharp")).default;
        const resized = sharp(file.data, { failOn: "none" }).rotate().resize({ width: w, withoutEnlargement: true });
        // ?jpg=1: JPEG for link previews (WhatsApp, Telegram) — owner, 5 Nov 2026.
        out = await (jpeg ? resized.flatten({ background: "#ffffff" }).jpeg({ quality: 82 }) : resized.webp({ quality: 80 })).toBuffer();
        remember(key, out);
      } catch (err) {
        log("warn", "image_resize_failed", { id, w, err: errStr(err) });
      }
    }
    if (out) {
      return new Response(new Uint8Array(out), { headers: { ...headers, "Content-Type": jpeg ? "image/jpeg" : "image/webp", "Content-Length": String(out.length) } });
    }
  }

  return new Response(new Uint8Array(file.data), {
    headers: { ...headers, "Content-Type": file.mediaType, "Content-Length": String(file.data.length) },
  });
}
