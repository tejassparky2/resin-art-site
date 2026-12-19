import { expect, test } from "@playwright/test";

/**
 * The hero is lightweight: real catalog photos linking to their products, or —
 * for a catalog without photos (like the e2e seed) — the CSS print stage. No
 * three.js canvas either way.
 */
test("hero shows real figurine photos (or the print stage) without a 3D canvas", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
  const hero = page.getByTestId("hero-showcase");
  if ((await hero.count()) === 0) return; // no catalog photos: print-stage fallback
  const cards = hero.getByRole("link");
  await expect(hero.locator("img").first()).toHaveAttribute("alt", /3D printed miniature from a photo/);
  await cards.last().click(); // the front (centre) card is rendered last
  await expect(page).toHaveURL(/\/products\//);
});

/** Chiku the mascot was removed (owner, 10 Nov 2026: "Remove chiku don't need it"): no peeking helper anywhere. */
test("no Chiku mascot on product, cart or studio pages", async ({ page }) => {
  await page.clock.install();
  for (const path of ["/products/solo-figurine", "/cart", "/studio"]) {
    await page.goto(path);
    await page.clock.runFor(10_000);
    await expect(page.getByTestId("whisper-buddy")).toHaveCount(0);
    await expect(page.getByTestId("studio-buddy")).toHaveCount(0);
  }
});
