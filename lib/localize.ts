import type { Metadata } from "next";
import { localCity } from "@/lib/city";
import { isSparky } from "@/lib/theme";

/**
 * Copy written for Yours3D (Bengaluru, Bambu Lab A1 + Snapmaker U1) made true
 * for the shop this deployment runs: the city follows settings.city, and the
 * Sparky3D Craft Co site doesn't name Yours3D's printer models. Yours3D's own
 * text comes back unchanged.
 */
export function localize(text: string, city: string | undefined | null): string {
  const c = localCity(city);
  let t = c.isBengaluru ? text : text.replace(/Bangalore/g, c.search).replace(/Bengaluru/g, c.name);
  if (isSparky()) {
    t = t
      .replace(/our Bambu Lab A1 or Snapmaker U1 FDM printers/g, "our FDM printers")
      .replace(/ \(our Bambu Lab A1 has a 256 × 256 × 256 mm build area\)/g, "")
      .replace(/ on Bambu Lab A1 and Snapmaker U1/g, "");
  }
  return t;
}

/** Page metadata with its title and description localised. */
export function localizeMetadata(meta: Metadata, city: string | undefined | null): Metadata {
  return {
    ...meta,
    ...(typeof meta.title === "string" ? { title: localize(meta.title, city) } : {}),
    ...(meta.description ? { description: localize(meta.description, city) } : {}),
  };
}
