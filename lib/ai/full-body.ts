/**
 * Semi-realistic FULL-BODY figurines: never a default, only on the customer's
 * request. Owner (8 Dec 2026): "for full body always recommend at least 18 or
 * 20, at least 15". So 15 cm is the smallest size offered, 18 cm (Large) and
 * 20 cm (XL) are recommended, and the order card starts on 18 cm. For 13 cm
 * the customer gets the semi-realistic bust or the stylized figurine instead.
 */
export const MIN_FULL_BODY_REALISTIC_CM = 15;

/** Sizes from this height up are marked "Recommended" on the order card. */
export const RECOMMENDED_FULL_BODY_REALISTIC_CM = 18;

/** Workspace label of a semi-realistic full-body preview (the order card reads it to hide small sizes). */
export const FULL_BODY_REALISTIC_LABEL = "semi-realistic full-body preview";

/** The size advice the agent passes on after a full-body preview. */
export const FULL_BODY_SIZE_RULE = `Full-length semi-realistic figurines are made at ${MIN_FULL_BODY_REALISTIC_CM} cm or larger, and we recommend 18 cm (Large) or 20 cm (XL) so the face keeps its detail. For 13 cm, offer the semi-realistic bust or the stylized figurine instead.`;

const cmOf = (label: string) => Number(label.match(/(\d+(?:\.\d+)?)\s*cm/i)?.[1] ?? NaN);

/**
 * Sizes allowed for a semi-realistic full-body piece: 15 cm or larger. Sizes
 * without a cm figure stay; if nothing is left, all sizes are kept (the agent
 * then offers the bust or stylized figurine, or the team for a custom size).
 */
export function fullBodyRealisticSizes<T extends { label: string }>(sizes: T[]): T[] {
  const big = sizes.filter((z) => Number.isNaN(cmOf(z.label)) || cmOf(z.label) >= MIN_FULL_BODY_REALISTIC_CM);
  return big.length ? big : sizes;
}

/** Ids of the recommended sizes (18 cm and up) for a semi-realistic full-body piece. */
export function fullBodyRecommendedSizeIds<T extends { id: string; label: string }>(sizes: T[]): string[] {
  return sizes.filter((z) => cmOf(z.label) >= RECOMMENDED_FULL_BODY_REALISTIC_CM).map((z) => z.id);
}
