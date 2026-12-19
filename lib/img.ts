/**
 * Responsive images for files we store (/api/files/<uuid>): the route can
 * resize them to a set of widths and serve WebP, so phones don't download a
 * 2 MB PNG to show a 400 px picture (Lighthouse: ~8 MB saved on a product page).
 * Other URLs (SVGs in /public, external) are returned unchanged.
 */
export const IMAGE_WIDTHS = [160, 320, 480, 720, 960, 1280, 1600] as const;
const STORED = /^\/api\/files\/[0-9a-f-]{36}$/i;

export function isStoredImage(url: string | null | undefined): url is string {
  return Boolean(url && STORED.test(url));
}

/** The stored image at (about) this display width. */
export function sizedSrc(url: string, width: number): string {
  if (!isStoredImage(url)) return url;
  const w = IMAGE_WIDTHS.find((x) => x >= width) ?? IMAGE_WIDTHS[IMAGE_WIDTHS.length - 1];
  return `${url}?w=${w}`;
}

/** srcset for a stored image, up to `max` px wide. */
export function srcSet(url: string, max = 1280): string | undefined {
  if (!isStoredImage(url)) return undefined;
  return IMAGE_WIDTHS.filter((w) => w <= max)
    .map((w) => `${url}?w=${w} ${w}w`)
    .join(", ");
}

/** Spread onto an <img>: src + srcSet + sizes. */
export function responsive(url: string, sizes: string, fallbackWidth = 720, max = 1280) {
  return isStoredImage(url) ? { src: sizedSrc(url, fallbackWidth), srcSet: srcSet(url, max), sizes } : { src: url };
}
