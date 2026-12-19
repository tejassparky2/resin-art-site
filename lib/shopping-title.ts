import { isDevotional, isNameItem, isPetOnly } from "@/lib/site-types";
import { isSparky } from "@/lib/theme";

/**
 * Google Shopping titles (owner, 11 Nov 2026: "Yes"). Google matches searches
 * to title words, so each title starts with what Indians type ("3d miniature
 * from photo", "couple 3d miniature"), then the product and size. The catalog
 * keychain is a 2.5D keychain (owner, 11 Nov 2026), never "3D miniature".
 * Yours3D (7 Dec 2026): Name Piggy Bank is name-only (never "from Your Photo"),
 * devotional idols aren't "from Your Photo", and family/pet pieces lead with
 * their exact Indian search terms. Sparky3D Craft Co is unchanged.
 */
export function shoppingTitle(p: { id: string; name: string }, sizeLabel: string, sizeCount = 2): string {
  const size = sizeLabel.replace(/\s*·\s*/g, " ").trim();
  const withSize = (t: string) => (sizeCount > 1 && size ? `${t}, ${size}` : t);
  const yours = !isSparky();
  let title: string;
  if (/keychain/i.test(`${p.id} ${p.name}`)) title = withSize("Custom 2.5D Keychain from Your Photo");
  else if (yours && isNameItem(p)) title = withSize("Custom 3D Printed Name Piggy Bank – Personalised Money Box for Kids");
  else if (yours && isDevotional(p)) title = withSize(`Custom 3D Printed ${p.name} – Multi-Colour Idol & Murti`);
  else if (p.id === "couple-figurine") title = withSize("Couple 3D Miniature from Your Photo – Custom Couple Figurine");
  else if (p.id === "solo-figurine") title = withSize("Custom 3D Miniature from Your Photo – Solo Figurine");
  else if (yours && p.id === "family-figurine") title = withSize("Family 3D Miniature from Your Photo – Custom Family Figurine");
  else if (yours && isPetOnly(p)) title = withSize("Pet 3D Miniature from Your Photo – Custom Dog & Cat Figurine");
  else title = withSize(`Custom 3D Miniature from Your Photo – ${p.name}`);
  return title.slice(0, 150);
}
