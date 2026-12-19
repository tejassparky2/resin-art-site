import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

/** API hardening checks against the running server. */
const photo = readFileSync("tests/fixtures/photo.png");
const notImage = readFileSync("tests/fixtures/not-an-image.png");

test("health endpoint reports configuration", async ({ request }) => {
  const res = await request.get("/api/health");
  expect(res.status()).toBe(200);
  expect(await res.json()).toMatchObject({ ok: true, db: true, aiProvider: "demo", demoMode: true, payments: "whatsapp" });
});

test("uploads are validated by content, not by name", async ({ request }) => {
  await request.get("/"); // receive the anonymous owner cookie
  const sessionId = crypto.randomUUID();
  const bad = await request.post("/api/upload", {
    multipart: { sessionId, file: { name: "x.png", mimeType: "image/png", buffer: notImage } },
  });
  expect(bad.status()).toBe(415);
  const good = await request.post("/api/upload", {
    multipart: { sessionId, file: { name: "p.png", mimeType: "image/png", buffer: photo } },
  });
  expect(good.status()).toBe(200);
  const { url } = await good.json();
  expect(url).toMatch(/^\/api\/files\/[0-9a-f-]{36}$/);
  const file = await request.get(url);
  expect(file.headers()["content-type"]).toBe("image/png");
  expect(file.headers()["x-content-type-options"]).toBe("nosniff");
});

test("chat rejects bad sessions, foreign images and other owners", async ({ playwright, baseURL }) => {
  const a = await playwright.request.newContext({ baseURL });
  const b = await playwright.request.newContext({ baseURL });
  await a.get("/");
  await b.get("/");

  expect((await a.post("/api/chat", { data: { id: "nope", message: {} } })).status()).toBe(400);

  const sessionId = crypto.randomUUID();
  const forged = await a.post("/api/chat", {
    data: {
      id: sessionId,
      message: { id: "m1", role: "user", parts: [{ type: "file", mediaType: "image/png", url: "https://evil.example/x.png" }] },
    },
  });
  expect(forged.status()).toBe(400);

  const first = await a.post("/api/chat", {
    data: { id: sessionId, message: { id: "m2", role: "user", parts: [{ type: "text", text: "hello" }] } },
  });
  expect(first.status()).toBe(200);
  await first.body(); // let the turn finish

  const intruder = await b.post("/api/chat", {
    data: { id: sessionId, message: { id: "m3", role: "user", parts: [{ type: "text", text: "hijack" }] } },
  });
  expect(intruder.status()).toBe(403);
  const contact = await b.post(`/api/chat/${sessionId}/contact`, { data: { whatsapp: "9999999999" } });
  expect(contact.status()).toBe(403);

  await a.dispose();
  await b.dispose();
});

test("admin endpoints need a session; webhook needs its secret", async ({ request }) => {
  const upload = await request.post("/api/admin/upload", {
    multipart: { file: { name: "p.png", mimeType: "image/png", buffer: photo } },
  });
  expect(upload.status()).toBe(401);
  expect((await request.post("/api/webhooks/razorpay", { data: "{}" })).status()).toBe(501);
  expect((await request.get("/api/files/00000000-0000-4000-8000-000000000000")).status()).toBe(404);
  const admin = await request.get("/admin/settings", { maxRedirects: 0 });
  expect([303, 307, 308]).toContain(admin.status());
});

test("security headers are set", async ({ request }) => {
  const res = await request.get("/");
  expect(res.headers()["x-frame-options"]).toBe("DENY");
  expect(res.headers()["x-content-type-options"]).toBe("nosniff");
  expect(res.headers()["x-powered-by"]).toBeUndefined();
});

test("brand pack: favicons, manifest, share image and canonical URLs", async ({ page, request }) => {
  await page.goto("/");
  const head = page.locator("head");
  await expect(head.locator('link[rel="icon"][href="/favicon.ico"]')).toHaveAttribute("sizes", "48x48");
  await expect(head.locator('link[rel="icon"][href="/favicon.svg"]')).toHaveAttribute("type", "image/svg+xml");
  await expect(head.locator('link[rel="apple-touch-icon"]')).toHaveAttribute("href", "/apple-touch-icon.png");
  await expect(head.locator('link[rel="manifest"]')).toHaveAttribute("href", "/site.webmanifest");
  await expect(head.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#111214");
  const base = new URL(page.url()).origin;
  await expect(head.locator('meta[property="og:title"]')).toHaveAttribute("content", "Custom 3D Miniature Statue from Your Photo | Yours3D");
  await expect(head.locator('meta[property="og:image"]')).toHaveAttribute("content", `${base}/og-image-1200x630.png?v=2`);
  await expect(head.locator('meta[property="og:url"]')).toHaveAttribute("content", base);
  await expect(head.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
  await expect(head.locator('link[rel="canonical"]')).toHaveAttribute("href", base);

  for (const path of ["/favicon.ico", "/favicon.svg", "/apple-touch-icon.png", "/android-chrome-192x192.png", "/android-chrome-512x512.png", "/og-image-1200x630.png", "/brand/header-logo-black.svg"]) {
    expect((await request.get(path)).status(), path).toBe(200);
  }
  const manifest = await (await request.get("/site.webmanifest")).json();
  expect(manifest.name).toBe("Yours3D");
  expect(manifest.theme_color).toBe("#111214");

  await page.goto("/contact");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${base}/contact`);
  await expect(page).toHaveTitle("Contact us · Yours3D");
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain(`${base}/contact`);
});
