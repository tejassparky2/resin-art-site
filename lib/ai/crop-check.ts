import "server-only";

/**
 * Free printability guard: a figurine preview must show the whole figure on
 * a white background. If the figure runs off the bottom or the sides of the
 * image (cut-off legs/feet/arms), it can't stand on a base and can't be
 * printed as shown. Looks only at a thin band along the edges — no AI call.
 */
const BAND = 0.015; // outer 1.5% of the image
const NON_WHITE = 0.04; // more than 4% of the band covered by the figure = cut off

export async function figureTouchesEdges(image: Buffer): Promise<{ cut: boolean; bottom: number; left: number; right: number }> {
  const sharp = (await import("sharp")).default;
  const { data, info } = await sharp(image, { failOn: "none" })
    .flatten({ background: "#ffffff" })
    .resize({ width: 256, withoutEnlargement: false })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width: w, height: h, channels: c } = info;
  const isInk = (x: number, y: number) => {
    const o = (y * w + x) * c;
    const r = data[o], g = data[o + 1], b = data[o + 2];
    return Math.min(r, g, b) < 225 || Math.max(r, g, b) - Math.min(r, g, b) > 24;
  };
  const rows = Math.max(1, Math.round(h * BAND));
  const cols = Math.max(1, Math.round(w * BAND));
  let bottom = 0;
  for (let y = h - rows; y < h; y++) for (let x = 0; x < w; x++) bottom += isInk(x, y) ? 1 : 0;
  let left = 0;
  let right = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < cols; x++) left += isInk(x, y) ? 1 : 0;
    for (let x = w - cols; x < w; x++) right += isInk(x, y) ? 1 : 0;
  }
  const b = bottom / (rows * w);
  const l = left / (cols * h);
  const r = right / (cols * h);
  return { cut: b > NON_WHITE || l > NON_WHITE || r > NON_WHITE, bottom: b, left: l, right: r };
}
