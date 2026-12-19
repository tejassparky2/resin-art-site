import { expect, test, type Page } from "@playwright/test";

/**
 * SEO news (18 Dec 2026): real video on the pages (watch page, couple page, home) with VideoObject
 * markup and a video sitemap, and the Google "favorites" link in the footer.
 */
async function videoLd(page: Page) {
  const raw = await page.locator('script[type="application/ld+json"]').allTextContents();
  return raw.flatMap((t) => [JSON.parse(t)].flat()).filter((b) => b && b["@type"] === "VideoObject");
}

test("watch page: the video is the main content, with markup", async ({ page }) => {
  const res = await page.goto("/videos/couple-figurine-photo-to-print");
  expect(res?.status()).toBe(200);
  await expect(page.locator("h1")).toContainText("Couple 3D figurine");
  const video = page.getByTestId("site-video").locator("video");
  await expect(video).toHaveAttribute("preload", "none");
  await expect(video).toHaveAttribute("poster", "/videos/couple-figurine-photo-to-print.jpg");
  const [ld] = await videoLd(page);
  expect(ld.duration).toBe("PT41S");
  expect(String(ld.contentUrl)).toMatch(/\/videos\/couple-figurine-photo-to-print\.mp4$/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/videos\/couple-figurine-photo-to-print$/);
  const file = await page.request.get("/videos/couple-figurine-photo-to-print.mp4", { headers: { Range: "bytes=0-99" } });
  expect([200, 206]).toContain(file.status());
  expect(file.headers()["content-type"]).toContain("video/mp4");
  expect((await page.request.get("/videos/no-such-video")).status()).toBe(404);
});

test("couple page and home show the video; footer has the favorites link", async ({ page }) => {
  await page.goto("/products/couple-figurine");
  await expect(page.getByTestId("site-video")).toHaveCount(2);
  expect(await videoLd(page)).toHaveLength(2);
  await expect(page.getByTestId("google-favorites")).toHaveAttribute("href", /google\.com\/preferences\/favorites\?q=/);
  await page.goto("/");
  await expect(page.getByTestId("site-video")).toHaveCount(1);
  await page.goto("/products/solo-figurine");
  await expect(page.getByTestId("site-video")).toHaveCount(1);
  await page.goto("/products/family-figurine");
  await expect(page.getByTestId("site-video")).toHaveCount(0);
  for (const path of ["/gifts/birthday", "/gifts/for-couples", "/3d-printed-return-gifts", "/3d-miniature-from-photo"]) {
    await page.goto(path);
    expect(await page.getByTestId("site-video").count(), path).toBeGreaterThan(0);
  }
  await page.goto("/videos");
  await expect(page.getByTestId("video-list").locator("li")).toHaveCount(6);
});

test("sitemap lists the video on its watch page and the pages that show it", async ({ request }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  expect(xml).toContain("/videos/couple-figurine-photo-to-print</loc>");
  expect(xml).toContain("<video:content_loc>");
  // 6 watch pages + home 1, couple 2, solo 1, keychains 1, for-couples 1, anniversary 1, birthday 1, return gifts 1, from-photo 2
  const keychains = xml.includes("/products/custom-keychains</loc>") ? 1 : 0; // only when that product is in the catalog
  expect(xml.match(/<video:video>/g)?.length).toBe(16 + keychains);
  expect(xml).toContain("/videos</loc>");
  expect(xml).not.toMatch(/<video:title>[^<]*&(?!amp;)/);
});
