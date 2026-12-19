/**
 * Shrink a photo in the browser before upload: phone photos and big PNGs
 * exceed the 5 MB vision-model limit, and nothing downstream needs more than
 * ~2K pixels. Returns the original when it's already small enough or the
 * browser can't decode it (the server then validates it).
 */
/**
 * downscaleImage with a time limit (3 Dec 2026: a customer's studio stopped after the WhatsApp
 * step and never uploaded). A slow or stuck decode falls back to the original file, so the
 * upload still goes ahead and the server checks it.
 */
export async function downscaleImageWithin(file: Blob, ms = 20_000): Promise<{ blob: Blob; mediaType: string }> {
  const original = { blob: file, mediaType: file.type || "image/jpeg" };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<typeof original>((resolve) => {
    timer = setTimeout(() => resolve(original), ms);
  });
  try {
    return await Promise.race([downscaleImage(file).catch(() => original), late]);
  } finally {
    clearTimeout(timer);
  }
}

export async function downscaleImage(
  file: Blob,
  maxDim = 2048,
  quality = 0.86,
): Promise<{ blob: Blob; mediaType: string }> {
  const original = { blob: file, mediaType: file.type || "image/jpeg" };
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 2.5 * 1024 * 1024 && /image\/(jpeg|png|webp)/.test(file.type)) {
      bitmap.close();
      return original;
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return original;
    // JPEG has no alpha: paint white first so transparent PNGs don't go black.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    return blob ? { blob, mediaType: "image/jpeg" } : original;
  } catch {
    return original;
  }
}
