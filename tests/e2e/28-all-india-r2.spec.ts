import { expect, test, type Page } from "@playwright/test";

/**
 * Round 2, "rank all over India" (7 Dec 2026):
 * - E1: the Valentine's guide (answer-first intro, computed order-by date, catalog prices in the
 *   questions, links to and from the "for him / for her" guides, real print photos);
 * - E2: the couple product page (sizes and prices from the catalog, its own questions,
 *   links to the couple gift guides; the title is unchanged);
 * - E3: real print photos in the sitemap for Google Images.
 */
async function ldBlocks(page: Page): Promise<Record<string, unknown>[]> {
  const raw = await page.locator('script[type="application/ld+json"]').allTextContents();
  return raw.flatMap((t) => {
    const v = JSON.parse(t);
    return (Array.isArray(v) ? v : [v]).filter(Boolean);
  });
}

type Faq = { "@type": string; mainEntity: { name: string; acceptedAnswer: { text: string } }[] };

test("E1 Valentine's guide: answer first, the computed order-by date, catalog prices and links for him and for her", async ({ page }) => {
  await page.goto("/gifts/valentines");
  await expect(page).toHaveTitle(/Valentine's Day Gift: Couple 3D Miniature/);

  const intro = page.getByTestId("guide-intro");
  await expect(intro).toContainText("A couple 3D miniature is a personalised Valentine's Day gift made from your own photo");
  await expect(intro).toContainText("delivered free anywhere in India");
  await expect(page.locator("body")).not.toContainText(/busiest time of the year/i);

  // The date is worked out from the delivery settings, never typed in.
  const orderBy = page.getByTestId("order-by");
  await expect(orderBy).toContainText(/Valentine's Day is on \w{3}, 14 Feb/);
  const description = await page.locator('meta[name="description"]').getAttribute("content");
  expect(description).not.toMatch(/the date shown/i);
  expect(description!.length).toBeLessThanOrEqual(155);
  if ((await orderBy.innerText()).includes("Order by")) {
    await expect(intro).toContainText(/Order by \w{3}, \d{1,2} (Jan|Feb) for delivery before Valentine's Day\./);
    expect(description).toMatch(/Order by \w{3}, \d{1,2} (Jan|Feb) for delivery before Valentine's Day\./);
  }

  // One card for each person you might be buying for.
  const callouts = page.getByTestId("guide-callouts");
  await expect(callouts.getByRole("heading", { level: 2 })).toHaveText("Valentine's gifts for him and for her");
  for (const slug of ["for-boyfriend", "for-girlfriend", "for-husband", "for-wife"]) {
    await expect(callouts.locator(`a[href="/gifts/${slug}"]`)).toBeVisible();
  }
  await expect(page.getByTestId("guide-product-links").locator('a[href="/products/couple-figurine"]')).toBeVisible();

  // Real photos of real prints, and nothing drawn.
  const showcase = page.getByTestId("guide-showcase");
  await expect(showcase.locator('img[src="/showcase/couple-print.webp"]')).toHaveAttribute("alt", /real photo of the finished 3D printed miniature/);
  await expect(showcase.locator('img[src="/showcase/saree-couple-print.webp"]')).toHaveCount(1);

  // The price question is filled from the catalog, in the page and in the FAQ markup.
  const faq = (await ldBlocks(page)).find((b) => b["@type"] === "FAQPage") as unknown as Faq;
  const price = faq.mainEntity.find((q) => q.name.startsWith("How much"))!;
  expect(price.acceptedAnswer.text).toMatch(/A couple figurine starts at ₹[\d,]+, and a solo figurine of one person starts at ₹[\d,]+\./);
  expect(JSON.stringify(faq)).not.toContain("{from:");
  expect(faq.mainEntity.length).toBeGreaterThanOrEqual(8);
  await expect(page.getByText("Is it painted, or made of resin?")).toBeVisible();
});

test("E1: the couples guide and the four 'for him / for her' guides link to the Valentine's guide and show the real couple prints", async ({ page }) => {
  for (const slug of ["for-couples", "for-boyfriend", "for-girlfriend", "for-husband", "for-wife"]) {
    await page.goto(`/gifts/${slug}`);
    await expect(page.getByTestId("guide-callouts").locator('a[href="/gifts/valentines"]'), slug).toBeVisible();
    await expect(page.getByTestId("guide-showcase").locator('img[src="/showcase/couple-print.webp"]'), slug).toHaveCount(1);
  }
  // A guide with no real print to show has no showcase (birthday got the solo print on 18 Dec 2026).
  await page.goto("/gifts/retirement-farewell");
  await expect(page.getByTestId("guide-showcase")).toHaveCount(0);
});

test("E2 couple product page: sizes and prices from the catalog, its own questions and the couple guides", async ({ page }) => {
  await page.goto("/products/couple-figurine");
  // The title was changed on 6 Dec and must stay as it is.
  await expect(page).toHaveTitle(/^3D Couple Miniature Statue from Your Photo/);

  // The table shows the same prices as the specification table (all from the catalog).
  const block = page.getByTestId("couple-sizes-block");
  await expect(block.getByRole("heading")).toHaveText("Couple 3D miniature sizes and prices");
  const rows = block.getByTestId("couple-sizes").locator("tbody tr");
  // Four sizes since the XL 20 cm size was added (owner, 7 Dec 2026).
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0)).toContainText("13 cm (5.1 in)");
  const first = (await rows.nth(0).locator("td").nth(1).innerText()).trim();
  expect(first).toMatch(/^₹[\d,]+$/);
  await expect(page.getByTestId("size-table")).toContainText(first);

  const faqs = page.getByTestId("couple-faqs");
  await expect(faqs.locator("details")).toHaveCount(8);
  await faqs.getByText("What photo do you need for a couple 3D miniature?").click();
  await expect(faqs).toContainText("Two separate photos also work");
  for (const slug of ["for-couples", "anniversary", "wedding", "engagement", "valentines"]) {
    await expect(faqs.getByTestId("couple-guides").locator(`a[href="/gifts/${slug}"]`)).toBeVisible();
  }
  const faq = (await ldBlocks(page)).find((b) => b["@type"] === "FAQPage") as unknown as Faq;
  expect(faq.mainEntity).toHaveLength(8);
  expect(faq.mainEntity.find((q) => q.name.includes("cost"))!.acceptedAnswer.text).toContain(first);

  // The real photo, design and print set is still on the page.
  await expect(page.getByTestId("showcase").locator('img[src="/showcase/couple-print.webp"]')).toHaveCount(1);

  // Only the couple page gets this block.
  await page.goto("/products/solo-figurine");
  await expect(page.getByTestId("couple-sizes-block")).toHaveCount(0);
  await expect(page.getByTestId("couple-faqs")).toHaveCount(0);
  // Compete plan (7 Dec 2026): other fixed-price products get one question, delivery across India by city name.
  const soloFaq = (await ldBlocks(page)).filter((b) => b["@type"] === "FAQPage") as unknown as Faq[];
  expect(soloFaq).toHaveLength(1);
  expect(soloFaq[0].mainEntity.map((q) => q.name)).toEqual(["Do you deliver to Mumbai, Delhi NCR, Hyderabad, Chennai, Pune and Kolkata?"]);
});

test("E3: the sitemap lists the real print photos under the couple product and the guides that show them", async ({ request }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  const entry = (path: string) => xml.split("<url>").find((u) => u.includes(`${path}</loc>`)) ?? "";
  const couple = entry("/products/couple-figurine");
  expect(couple).toContain("/showcase/couple-print.webp</image:loc>");
  expect(couple).toContain("/showcase/saree-couple-print.webp</image:loc>");
  expect(couple).toMatch(/<lastmod>\d{4}-\d{2}-\d{2}/);
  expect(entry("/products/solo-figurine")).toContain("/showcase/solo-print.webp</image:loc>");
  for (const slug of ["valentines", "for-couples", "for-wife"]) {
    expect(entry(`/gifts/${slug}`), slug).toContain("/showcase/couple-print.webp</image:loc>");
  }
  expect(entry("/gifts/valentines")).toContain("<lastmod>2026-12-19"); // couple-doll wording, 19 Dec 2026
  expect(entry("/gifts/for-kids")).toContain("<lastmod>2026-12-19");
  expect(entry("/gifts/retirement-farewell")).not.toContain("<image:loc>");
  // Only real print photos: never a customer's own photo or a design preview.
  expect(xml).not.toMatch(/-photo\.webp|-design\.webp/);
});

test("mobile 375px layout: no horizontal overflow on the pages changed in round 2", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  for (const path of ["/gifts/valentines", "/gifts/for-couples", "/gifts/for-girlfriend", "/products/couple-figurine", "/recent-orders"]) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(1);
  }
});
