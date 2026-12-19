/**
 * Customer photos attached to a cart line / order item (uploaded on the
 * product page or in the cart; the team designs from them by hand).
 */
export const MAX_PHOTOS = 5;
const PHOTO_URL = /^\/api\/files\/[0-9a-f-]{36}$/;

/** Only our own stored-file URLs, de-duplicated, at most MAX_PHOTOS. */
export function cleanPhotos(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((u): u is string => typeof u === "string" && PHOTO_URL.test(u)))].slice(0, MAX_PHOTOS);
}

/** One of our own stored-file URLs, or null. */
export function cleanPhoto(raw: unknown): string | null {
  return typeof raw === "string" && PHOTO_URL.test(raw.trim()) ? raw.trim() : null;
}

type CoverOrder = { imageUrl: string; approvedImageUrl?: string | null; photos?: string[] | null };

/** The customer's own picture for an order: the approved design, else the first photo they uploaded. */
export function ownOrderImage(order: CoverOrder): string | null {
  return order.approvedImageUrl ?? order.photos?.[0] ?? null;
}

/** The picture on the order card: the customer's own, else the product picture (owner, 17 Dec 2026). */
export function orderCover(order: CoverOrder): string {
  return ownOrderImage(order) ?? order.imageUrl;
}
