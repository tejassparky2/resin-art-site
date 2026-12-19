import { expect, test } from "@playwright/test";

/** Gift finder, bento and the to-scale size visualizer. */
test("gift finder sends shoppers to the right piece", async ({ page }) => {
  await page.goto("/");
  const finder = page.getByTestId("gift-finder");
  await expect(finder.getByRole("link")).toHaveCount(8);
  await expect(finder.getByRole("link", { name: /Your partner/ })).toHaveAttribute("href", "/products/couple-figurine");
  await expect(finder.getByRole("link", { name: /Your pet/ })).toHaveAttribute("href", /^\/(products\/pet-figurine|gifts\/pet-miniature)$/);
  await finder.getByRole("link", { name: /A best friend/ }).click();
  await expect(page).toHaveURL(/\/products\/solo-figurine$/);
  await expect(page.getByTestId("why-bento").or(page.getByTestId("size-visualizer")).first()).toBeVisible();
});

test("size visualizer draws the chosen size to scale next to a phone", async ({ page }) => {
  await page.goto("/products/solo-figurine");
  const viz = page.getByTestId("size-visualizer");
  await page.getByRole("button", { name: /Small · 13 cm/ }).click(); // Standard is pre-selected
  await expect(viz).toContainText("≈16–17 cm tall on its base");
  await expect(viz).toContainText("13 cm figurine + free 3–4 cm display base");
  await page.getByRole("button", { name: /Large · 18 cm/ }).click();
  await expect(viz).toContainText("≈21–22 cm tall on its base");
  await expect(viz.getByRole("img", { name: "A 18 cm figurine on a 3–4 cm base, next to an iPhone 17 Pro Max (16.3 cm)" })).toBeVisible();
  // wait for the grow animation, then check the drawing really is to scale
  await page.waitForTimeout(700);
  const ratio = await viz.evaluate((el) => {
    const phone = el.querySelector<HTMLElement>("[class*='rounded-[12px]']")!.getBoundingClientRect().height;
    const fig = el.querySelector("svg")!.getBoundingClientRect().height;
    return fig / phone;
  });
  expect(ratio).toBeCloseTo(18 / 16.3, 1);
});
