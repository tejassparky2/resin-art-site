import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

/** SEO plumbing: robots, sitemap, structured data, titles, responsive images. */
async function ldBlocks(page: Page): Promise<Record<string, unknown>[]> {
  const raw = await page.locator('script[type="application/ld+json"]').allTextContents();
  return raw.flatMap((t) => {
    const v = JSON.parse(t);
    return Array.isArray(v) ? v : [v];
  });
}

test("robots.txt lists the sitemap and keeps product photos crawlable", async ({ request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toMatch(/Sitemap: https?:\/\/.+\/sitemap\.xml/);
  expect(robots).toContain("Allow: /api/files/");
  expect(robots).toContain("Disallow: /api/");
  expect(robots).toContain("Disallow: /admin");
  // Audit 19 Dec 2026: crawlable, so Google can see their noindex.
  expect(robots).not.toContain("Disallow: /cart");
  for (const path of ["/cart", "/chats", "/images"]) {
    const html = await (await request.get(path)).text();
    expect(html, path).toContain('<meta name="robots" content="noindex"/>');
  }
});

test("sitemap includes products with images, gift guides and the miniature guide", async ({ page, request }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  for (const path of ["/products/solo-figurine", "/gifts/anniversary", "/gifts/pet-miniature", "/3d-miniature-from-photo", "/about"]) {
    expect(xml).toContain(path);
  }
  // Real-print showcase photos are always listed for Google Images; product photos join them when the catalog has any.
  expect(xml).toContain("/showcase/solo-print.webp");
  await page.goto("/products");
  const photos = await page.locator("img[src^='/api/files/']").count();
  if (photos > 0) expect(xml).toContain("/api/files/");
  else expect(xml).not.toContain("/api/files/");
});

test("product page: keyword title + ProductGroup with a priced variant per size", async ({ page }) => {
  await page.goto("/products/solo-figurine");
  await expect(page).toHaveTitle(/Solo figurine: 3D Miniature from Your Photo/);
  const blocks = await ldBlocks(page);
  // Product markup needs a real photo (audit 1 Dec 2026). The test catalog has none, so the
  // markup itself is checked on a product with a photo in 25-seo-audit.spec.ts.
  const hasPhoto = (await page.locator(`img[alt*="made from a customer's photo"]`).count()) > 0;
  test.skip(!hasPhoto, "no product photo in this run: covered by 25-seo-audit.spec.ts");
  const group = blocks.find((b) => b["@type"] === "ProductGroup") as { hasVariant: { offers: { price: number; priceCurrency: string; shippingDetails: { shippingRate: { value: number } } } }[]; variesBy: string[] };
  expect(group).toBeTruthy();
  expect(group.variesBy).toContain("https://schema.org/size");
  expect(group.hasVariant.length).toBeGreaterThanOrEqual(3);
  for (const v of group.hasVariant) {
    expect(v.offers.price).toBeGreaterThan(0);
    expect(v.offers.priceCurrency).toBe("INR");
    expect(v.offers.shippingDetails.shippingRate.value).toBe(0);
  }
  expect(blocks.some((b) => b["@type"] === "BreadcrumbList")).toBe(true);
});

test("home: OnlineStore + WebSite structured data and the keyword title", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Custom 3D Miniature Statue from Your Photo/);
  // Keyword links to every gift guide from the home page (owner, 10 Nov 2026).
  const guides = page.getByTestId("home-gift-guides");
  await expect(guides.getByRole("link", { name: "Gifts for husband" })).toHaveAttribute("href", "/gifts/for-husband");
  expect(await guides.getByRole("link").count()).toBeGreaterThanOrEqual(10);
  const types = (await ldBlocks(page)).map((b) => b["@type"]);
  expect(types).toContain("OnlineStore");
  expect(types).toContain("WebSite");
});

test("gift guide: unique heading, FAQ markup matching the visible questions, links to products", async ({ page }) => {
  await page.goto("/gifts/anniversary");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("anniversary gift");
  const faq = (await ldBlocks(page)).find((b) => b["@type"] === "FAQPage") as { mainEntity: { name: string }[] };
  expect(faq.mainEntity.length).toBeGreaterThanOrEqual(3);
  for (const q of faq.mainEntity) await expect(page.getByText(q.name, { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /Shop Couple figurine/ })).toBeVisible();
  // the guides link to each other and to the miniature guide
  await expect(page.getByRole("link", { name: "Wedding gifts" }).first()).toBeVisible();
  await page.goto("/3d-miniature-from-photo");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("3D miniature from your photo");
  await expect(page.getByRole("table")).toContainText("₹");
});

test("keyword gift pages (husband, wife, family, New Year): live, own title, FAQ, in the sitemap and llms.txt", async ({ page, request }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  const llms = await (await request.get("/llms.txt")).text();
  // Owner, 7 Dec 2026: lead with all of India, never a city-only business.
  expect(llms).toMatch(/^> .*3D printing studio serving customers all over India/m);
  const pages = [
    { path: "/gifts/for-husband", title: /Birthday Gift for Husband/, h1: "your husband" },
    { path: "/gifts/for-wife", title: /Anniversary Gift for Wife/, h1: "your wife" },
    { path: "/gifts/family", title: /3D Family Miniature/, h1: "family miniature" },
    { path: "/gifts/new-year", title: /Personalised New Year Gifts/, h1: "New Year gift" },
    // Owner, 11 Nov 2026: "I want more leads" (Keyword Planner: girlfriend ~1,000/mo, boyfriend ~390, farewell for colleague ~5,400).
    { path: "/gifts/for-girlfriend", title: /Personalised Gift for Girlfriend/, h1: "your girlfriend" },
    { path: "/gifts/for-boyfriend", title: /Personalised Gift for Boyfriend/, h1: "your boyfriend" },
    { path: "/gifts/retirement-farewell", title: /Farewell & Retirement Gift/, h1: "farewell or retirement gift for a colleague" },
  ];
  for (const p of pages) {
    expect(xml).toContain(p.path);
    expect(llms).toContain(p.path);
    await page.goto(p.path);
    await expect(page).toHaveTitle(p.title);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(p.h1);
    const faq = (await ldBlocks(page)).find((b) => b["@type"] === "FAQPage") as { mainEntity: { name: string }[] };
    for (const q of faq.mainEntity) await expect(page.getByText(q.name, { exact: true })).toBeVisible();
  }
  // New Year has a computed order-by date.
  await page.goto("/gifts/new-year");
  await expect(page.getByTestId("order-by")).toContainText("New Year is on");
  // The button shows the named product's own price (couple), not the cheapest featured one (solo).
  await expect(page.getByRole("link", { name: /Shop Couple figurine · from ₹5,999/ })).toBeVisible();
  // Families are designed in the studio, priced from the owner's price list.
  await page.goto("/gifts/family");
  await expect(page.getByTestId("family-price")).toContainText("3 people from ₹7,499");
  await expect(page.getByTestId("family-price")).toHaveAttribute("href", "/studio");
  await page.goto("/gifts/for-parents");
  await expect(page).toHaveTitle(/25th Anniversary Gift for Parents/);
});

test("stored images are resized to WebP on request", async ({ request }) => {
  await request.get("/"); // Set the anonymous owner cookie for the demo upload.
  const upload = await request.post("/api/upload", {
    multipart: {
      sessionId: crypto.randomUUID(),
      file: { name: "photo.png", mimeType: "image/png", buffer: readFileSync("tests/fixtures/photo.png") },
    },
  });
  expect(upload.ok()).toBe(true);
  const { url } = await upload.json();
  const full = await request.get(url);
  const small = await request.get(`${url}?w=320`);
  expect(full.ok()).toBe(true);
  expect(small.ok()).toBe(true);
  expect(small.headers()["content-type"]).toBe("image/webp");
  expect((await small.body()).length).toBeLessThan((await full.body()).length);
});

test("a product link with ?size= (used by the Google Shopping feed) shows that size and its price first", async ({ page, request }) => {
  await page.goto("/products/solo-figurine?size=13cm");
  const standard = page.getByRole("button", { name: /Small · 13 cm/ });
  const price = (await standard.textContent())!.match(/₹[\d,]+/)![0];
  await expect(page.getByRole("button", { name: `Add to cart · ${price}` }).first()).toBeVisible();
  // Without it, the usual pre-selected size (the middle one) is shown.
  await page.goto("/products/solo-figurine");
  await expect(page.getByRole("button", { name: `Add to cart · ${price}` })).toHaveCount(0);
  // Feed items (products with a photo) link to their own size.
  const xml = await (await request.get("/feeds/google-shopping.xml")).text();
  for (const [, link] of xml.matchAll(/<g:link>([^<]+)<\/g:link>/g)) expect(link).toMatch(/\/products\/[a-z0-9-]+\?size=/);
  // (The test catalog has no product photos, so the feed is empty here; titles are covered by tests/unit/shopping-title.test.ts.)
});

test("corporate page: ₹2,099 each for 10 or more, normal prices below that (owner, 12 Nov 2026)", async ({ page }) => {
  await page.goto("/corporate-gifts");
  await expect(page.getByTestId("corporate-summary")).toContainText("₹2,099 each for 10 or more pieces");
  await expect(page.getByText("Smaller orders are welcome too, at the normal catalog prices.")).toBeAttached();
  await expect(page.getByText("no fixed minimum")).toHaveCount(0);
});

test("NRI page, OpenAI Shopping JSONL feed, Bengaluru areas and zero-redirect /studio", async ({ page, request }) => {
  // Zero-redirect /studio returns 200 OK directly (no 307 hop on mobile ads)
  const studioRes = await request.get("/studio", { maxRedirects: 0 });
  expect(studioRes.status()).toBe(200);

  // Price question starter works without forcing the WhatsApp modal first
  await page.goto("/studio");
  await page.getByRole("button", { name: "What does it cost?" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator("[data-role=user]").getByText("What does it cost?")).toBeVisible();

  // OpenAI ChatGPT Shopping JSONL feed returns valid NDJSON
  const feedRes = await request.get("/feeds/openai-products.jsonl");
  expect(feedRes.status()).toBe(200);
  expect(feedRes.headers()["content-type"]).toContain("application/x-ndjson");
  // The gzip copy (ChatGPT Business Hub's hosted-URL import only takes .jsonl.gz)
  const gz = await request.get("/feeds/openai-products.jsonl.gz");
  expect(gz.status()).toBe(200);
  expect(gz.headers()["content-type"]).toBe("application/gzip");
  expect(gz.headers()["set-cookie"]).toBeUndefined();

  // NRI / Send gift to India page is live, linked in sitemap & llms.txt, and carries FAQ schema
  const xml = await (await request.get("/sitemap.xml")).text();
  expect(xml).toContain("/send-gift-to-india");
  const llms = await (await request.get("/llms.txt")).text();
  expect(llms).toContain("/send-gift-to-india");
  expect(llms).toContain("/feeds/openai-products.jsonl");
  await page.goto("/send-gift-to-india");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Send a custom 3D miniature gift to India from abroad");
  await expect(page.getByTestId("nri-summary")).toContainText("free delivery anywhere in India");

  // Bengaluru local page shows Bengaluru neighborhood delivery chips whenever settings.city is Bengaluru
  // (02-admin changes city to Pune in full runs; unit test city-theme.test.ts also verifies Bengaluru areas).
  if (xml.includes("/3d-miniature-bangalore")) {
    await page.goto("/3d-miniature-bangalore");
    await expect(page.getByTestId("local-areas")).toContainText("Indiranagar");
    await expect(page.getByTestId("local-areas")).toContainText("Whitefield");
  }
});

// Owner, 2 Dec 2026 ("do A B C F"): own share card, a short stand-alone answer and WebPage markup on the guides.
test("guides: short answer, WebPage markup about the products, own share card", async ({ page, request }) => {
  // The Bengaluru page exists only while settings.city is Bengaluru (02-admin changes it to Pune in full runs).
  const local = (await (await request.get("/sitemap.xml")).text()).includes("/3d-miniature-bangalore") ? ["/3d-miniature-bangalore"] : [];
  for (const path of ["/3d-miniature-price-in-india", "/3d-miniature-from-photo", "/3d-miniature-comparison", ...local, "/custom-bobblehead"]) {
    await page.goto(path);
    const answer = page.getByTestId("short-answer");
    await expect(answer, path).toContainText("free design preview");
    const words = (await answer.locator("p").last().innerText()).split(/\s+/).filter(Boolean).length;
    expect(words, path).toBeGreaterThanOrEqual(130);
    expect(words, path).toBeLessThanOrEqual(170);
    const webPage = (await ldBlocks(page)).find((b) => b["@type"] === "WebPage") as { "@id": string; about?: { "@id": string }[] } | undefined;
    expect(webPage?.["@id"], path).toMatch(new RegExp(`${path}#webpage$`));
  }
  await page.goto("/gifts/wedding");
  const guide = (await ldBlocks(page)).find((b) => b["@type"] === "WebPage") as { dateModified?: string; about?: { "@id": string }[] };
  expect(guide.dateModified).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  for (const ref of guide.about ?? []) expect(ref["@id"]).toMatch(/\/products\/[a-z0-9-]+#product$/);
  for (const path of ["/about", "/contact", "/products", "/gifts", "/send-gift-to-india"]) {
    await page.goto(path);
    const title = await page.locator('meta[property="og:title"]').getAttribute("content");
    expect(title, path).not.toBe("Custom 3D Miniature Statue from Your Photo | Yours3D");
    await expect(page.locator('meta[property="og:image"]').first(), path).toHaveAttribute("content", /.+/);
    expect((await page.locator('meta[name="description"]').getAttribute("content"))!.length, path).toBeLessThanOrEqual(160);
  }
});
