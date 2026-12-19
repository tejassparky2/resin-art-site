import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { files } from "@/lib/db/schema";

/**
 * Images are stored in Postgres and served from /api/files/[id]. Keeping
 * customer photos and generated designs in your own database means nothing
 * disappears when a third-party CDN link expires.
 */
export const FILE_URL_PREFIX = "/api/files/";
// Vision models reject images over 5 MB; the browser downscales well below this.
export const MAX_UPLOAD_BYTES = Math.floor(4.5 * 1024 * 1024);

const SIGNATURES: { type: string; test: (b: Buffer) => boolean }[] = [
  { type: "image/jpeg", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  {
    type: "image/png",
    test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  {
    type: "image/webp",
    test: (b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP",
  },
  { type: "image/gif", test: (b) => b.subarray(0, 4).toString("latin1") === "GIF8" },
];

/** Detect the real image type from magic bytes; null if not a supported image. */
export function sniffImageType(data: Buffer): string | null {
  return SIGNATURES.find((s) => s.test(data))?.type ?? null;
}

/** "team": images the owner sends a customer in their studio chat, or adds to their order as the approved design (private, noindex). */
export type FileKind = "upload" | "generated" | "admin" | "review" | "photo" | "team";

export async function saveFile(
  data: Buffer,
  mediaType: string,
  kind: FileKind,
  sessionId?: string,
): Promise<string> {
  const db = await getDb();
  const id = crypto.randomUUID();
  await db.insert(files).values({ id, data, mediaType, size: data.length, kind, sessionId });
  return `${FILE_URL_PREFIX}${id}`;
}

export async function loadFile(id: string): Promise<{ data: Buffer; mediaType: string; kind: string } | null> {
  const db = await getDb();
  const [row] = await db
    .select({ data: files.data, mediaType: files.mediaType, kind: files.kind })
    .from(files)
    .where(eq(files.id, id))
    .limit(1);
  return row ?? null;
}

/** "/api/files/<uuid>" -> "<uuid>", else null. */
export function fileIdFromUrl(url: string): string | null {
  if (!url.startsWith(FILE_URL_PREFIX)) return null;
  const id = url.slice(FILE_URL_PREFIX.length).split(/[?#]/)[0];
  return /^[0-9a-f-]{36}$/i.test(id) ? id : null;
}

/**
 * Bytes for an image referenced in a chat: stored files are read from the
 * database, bundled demo art from /public, remote URLs are fetched.
 */
export async function readImage(url: string): Promise<{ data: Buffer; mediaType: string }> {
  const id = fileIdFromUrl(url);
  if (id) {
    const file = await loadFile(id);
    if (!file) throw new Error("Image not found");
    return file;
  }
  if (url.startsWith("/demo/")) {
    const { readFile } = await import("node:fs/promises");
    const path = await import("node:path");
    const safe = path.basename(url);
    const data = await readFile(path.join(process.cwd(), "public", "demo", safe));
    return { data, mediaType: safe.endsWith(".svg") ? "image/svg+xml" : "image/png" };
  }
  // An image straight from OpenAI between two passes (lib/ai/render.ts); PNG/JPEG/WebP only.
  const dataUrl = /^data:(image\/(?:png|jpeg|webp));base64,([a-z0-9+/=]+)$/i.exec(url);
  if (dataUrl) return { data: Buffer.from(dataUrl[2], "base64"), mediaType: dataUrl[1].toLowerCase() };
  if (/^https:\/\//.test(url)) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Could not download image (${res.status})`);
    const data = Buffer.from(await res.arrayBuffer());
    return { data, mediaType: res.headers.get("content-type")?.split(";")[0] ?? "image/png" };
  }
  throw new Error("Unsupported image reference");
}

/** Copy a remote (e.g. fal CDN) image into our own storage. */
export async function persistRemoteImage(url: string, sessionId?: string): Promise<string> {
  const { data, mediaType } = await readImage(url);
  const type = sniffImageType(data) ?? mediaType;
  return saveFile(data, type, "generated", sessionId);
}

export type ImageSize = { width: number; height: number };

/** Width × height from a WebP header (VP8, VP8L or VP8X), or null. */
function webpSize(b: Buffer): ImageSize | null {
  if (b.length < 30 || b.subarray(0, 4).toString("latin1") !== "RIFF" || b.subarray(8, 12).toString("latin1") !== "WEBP") return null;
  const chunk = b.subarray(12, 16).toString("latin1");
  if (chunk === "VP8X") return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
  if (chunk === "VP8 ") return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
  if (chunk === "VP8L") {
    const v = b.readUInt32LE(21);
    return { width: (v & 0x3fff) + 1, height: ((v >> 14) & 0x3fff) + 1 };
  }
  return null;
}

/** Pixel size of an image from its first bytes, as /api/files serves it (EXIF rotation applied). */
export async function imageSizeFromHead(head: Buffer): Promise<ImageSize | null> {
  const webp = webpSize(head);
  if (webp) return webp.width > 0 && webp.height > 0 ? webp : null;
  try {
    const sharp = (await import("sharp")).default;
    const m = await sharp(head, { failOn: "none" }).metadata();
    if (!m.width || !m.height) return null;
    return (m.orientation ?? 1) >= 5 ? { width: m.height, height: m.width } : { width: m.width, height: m.height };
  } catch {
    return null;
  }
}

// Stored files never change, so a size is looked up once per process (null = unknown, don't ask again).
const sizeCache = new Map<string, ImageSize | null>();
const HEAD_BYTES = 256 * 1024;

/**
 * Sizes of public shop/gallery images (kind "admin"), keyed by their
 * /api/files/<id> URL, so masonry grids can give each <img> its width and
 * height and the page doesn't jump as photos load. Only the first 256 KB of
 * each file is read; anything unknown is simply left out.
 */
export async function storedImageSizes(urls: string[]): Promise<Map<string, ImageSize>> {
  const ids = [...new Set(urls.map(fileIdFromUrl).filter((id): id is string => Boolean(id)))];
  const missing = ids.filter((id) => !sizeCache.has(id));
  if (missing.length) {
    try {
      const db = await getDb();
      const rows = await db
        .select({ id: files.id, head: sql<Uint8Array>`substring(${files.data} from 1 for ${sql.raw(String(HEAD_BYTES))})` })
        .from(files)
        .where(and(inArray(files.id, missing), eq(files.kind, "admin")));
      const found = new Map(await Promise.all(rows.map(async (r) => [r.id, await imageSizeFromHead(Buffer.from(r.head))] as const)));
      for (const id of missing) sizeCache.set(id, found.get(id) ?? null);
    } catch {
      /* sizes are optional: render without them */
    }
  }
  const out = new Map<string, ImageSize>();
  for (const url of urls) {
    const id = fileIdFromUrl(url);
    const size = id ? sizeCache.get(id) : null;
    if (size) out.set(url, size);
  }
  return out;
}

/**
 * Of these /api/files/… URLs, the public shop and gallery images (kind
 * "admin", uploaded in the admin and served without noindex). Customers'
 * uploads, AI designs, order and review photos and team images are not.
 */
export async function publicFileUrls(urls: string[]): Promise<Set<string>> {
  const ids = [...new Set(urls.map(fileIdFromUrl).filter((id): id is string => Boolean(id)))];
  if (!ids.length) return new Set();
  const db = await getDb();
  const rows = await db.select({ id: files.id }).from(files).where(and(inArray(files.id, ids), eq(files.kind, "admin")));
  return new Set(rows.map((r) => `${FILE_URL_PREFIX}${r.id}`));
}

/** Of these /api/files/… URLs, the ones that really are customer order photos. */
export async function existingPhotos(urls: string[]): Promise<Set<string>> {
  const ids = urls.map((u) => u.slice(FILE_URL_PREFIX.length));
  if (!ids.length) return new Set();
  const db = await getDb();
  const rows = await db.select({ id: files.id }).from(files).where(and(inArray(files.id, ids), eq(files.kind, "photo")));
  return new Set(rows.map((r) => `${FILE_URL_PREFIX}${r.id}`));
}

/** Is this one of our stored customer images (an order photo or a team image), not a public shop photo? */
export async function isPrivateImage(url: string): Promise<boolean> {
  const id = fileIdFromUrl(url);
  if (!id) return false;
  const db = await getDb();
  const [row] = await db.select({ id: files.id }).from(files).where(and(eq(files.id, id), inArray(files.kind, ["team", "photo"]))).limit(1);
  return Boolean(row);
}
