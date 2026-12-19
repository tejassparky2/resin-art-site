"use client";

import { useEffect, useState } from "react";

/** False until the first page of this visit has hydrated; true for every in-app navigation after it. */
let firstPageShown = false;

/**
 * The site template's wrapper. Pages fade in when you move between them, but
 * the first page of a visit is shown at once (Yours3D): while the wrapper sat
 * at opacity 0, Chrome did not count the product photo as painted, so Largest
 * Contentful Paint waited for the fade and a later repaint (7 Dec 2026: about
 * 1 s on a throttled phone). [data-nav] switches the fade on; see .y3d-page in
 * globals.css. Sparky3D Craft Co keeps the fade on every page.
 */
export function PageFade({ children }: { children: React.ReactNode }) {
  // The template re-mounts on every navigation, so this is read afresh each time.
  const [nav] = useState(() => firstPageShown);
  useEffect(() => {
    firstPageShown = true;
  }, []);
  return (
    <div className="y3d-page" data-nav={nav ? "" : undefined}>
      {children}
    </div>
  );
}
