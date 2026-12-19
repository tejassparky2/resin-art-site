import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import sharp from "sharp";

// A throwaway embedded Postgres for this file only.
const dir = mkdtempSync(path.join(tmpdir(), "y3d-files-"));
process.env.PGLITE_DIR = dir;
delete process.env.DATABASE_URL;

const { imageSizeFromHead, publicFileUrls, saveFile, storedImageSizes } = await import("@/lib/storage");

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    /* PGlite may still hold the folder on Windows */
  }
});

const photo = readFileSync(path.join(process.cwd(), "tests/fixtures/photo.png")); // 360 × 450

describe("public stored images (sitemap, masonry sizes)", () => {
  it("only admin uploads count as public; customer uploads and order photos don't", async () => {
    const shop = await saveFile(photo, "image/png", "admin");
    const upload = await saveFile(photo, "image/png", "upload", "s1");
    const orderPhoto = await saveFile(photo, "image/png", "photo");
    const pub = await publicFileUrls([shop, upload, orderPhoto, "/showcase/solo-print.webp"]);
    expect([...pub]).toEqual([shop]);
  }, 60_000);

  it("reads the size of public images from their first bytes, EXIF rotation included", async () => {
    const png = await saveFile(photo, "image/png", "admin");
    const webp = await saveFile(await sharp(photo).webp().toBuffer(), "image/webp", "admin");
    const turned = await saveFile(await sharp(photo).jpeg().withMetadata({ orientation: 6 }).toBuffer(), "image/jpeg", "admin");
    const privateUpload = await saveFile(photo, "image/png", "upload", "s2");
    const sizes = await storedImageSizes([png, webp, turned, privateUpload, "https://example.com/x.jpg"]);
    expect(sizes.get(png)).toEqual({ width: 360, height: 450 });
    expect(sizes.get(webp)).toEqual({ width: 360, height: 450 });
    expect(sizes.get(turned)).toEqual({ width: 450, height: 360 });
    expect(sizes.has(privateUpload)).toBe(false);
    expect(sizes.size).toBe(3);
  }, 60_000);

  it("a WebP header alone is enough, and junk gives no size", async () => {
    const webp = await sharp(photo).webp().toBuffer();
    expect(await imageSizeFromHead(webp.subarray(0, 64))).toEqual({ width: 360, height: 450 });
    expect(await imageSizeFromHead(Buffer.from("not an image"))).toBeNull();
  });
});
