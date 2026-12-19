import { expect, test } from "@playwright/test";

/**
 * Page speed (7 Dec 2026): the first page of a visit is shown at once, so the
 * product photo counts as painted straight away (Largest Contentful Paint).
 * Pages you move to inside the site still fade in.
 */
const pageState = () => {
  const el = document.querySelector(".y3d-page")!;
  const style = getComputedStyle(el);
  return { nav: el.hasAttribute("data-nav"), animation: style.animationName, isolation: style.isolation };
};

test("the first page is not faded in; in-app navigation still is", async ({ page }) => {
  await page.goto("/products/couple-figurine");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await page.evaluate(pageState)).toEqual({ nav: false, animation: "none", isolation: "isolate" });
  // The server sends the wrapper without the fade switch.
  const html = await (await page.request.get("/products/couple-figurine")).text();
  expect(html).toContain('<div class="y3d-page">');

  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Gift ideas" }).click();
  await expect(page).toHaveURL(/\/gifts$/);
  await expect.poll(() => page.evaluate(pageState)).toEqual({ nav: true, animation: "y3d-fade-in", isolation: "isolate" });
});
