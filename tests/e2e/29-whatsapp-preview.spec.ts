import { expect, test } from "@playwright/test";

test("the free preview can be shared separately from the design chat", async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => Object.defineProperty(navigator, "sendBeacon", { value: () => false }));
  await context.route("https://wa.me/**", (route) => route.abort());
  await page.goto("/studio");
  const share = page.getByRole("link", { name: "Share your free preview on WhatsApp" });
  await expect(share).toHaveCount(0);

  await page.getByTestId("welcome-file-input").setInputFiles("tests/fixtures/photo.png");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("WhatsApp number").fill("9876543210");
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "Continue to my preview" }).click();

  await expect(share).toBeVisible();
  const url = new URL((await share.getAttribute("href"))!);
  expect(url.host).toBe("wa.me");
  expect(url.pathname).toBe("/");
  const text = url.searchParams.get("text");
  expect(text).toContain("free 3D miniature preview");
  expect(text).toContain("/demo/figurine-");
  expect(text).toContain("/studio?utm_source=whatsapp&utm_medium=social&utm_campaign=preview_share");
  expect(text).not.toContain(new URL(page.url()).pathname);
  expect(text).not.toContain("9876543210");

  const tap = page.waitForRequest((request) =>
    new URL(request.url()).pathname === "/api/a" && request.postDataJSON()?.n === "preview_whatsapp_share_tap");
  await share.click();
  expect((await tap).postDataJSON().n).toBe("preview_whatsapp_share_tap");

  const otherBrowser = await context.browser()!.newContext();
  try {
    const visitor = await otherBrowser.newPage();
    await visitor.goto(page.url());
    await expect(visitor.getByTestId("preview-options")).toBeVisible();
    await expect(visitor.getByRole("link", { name: "Share your free preview on WhatsApp" })).toHaveCount(0);
  } finally {
    await otherBrowser.close();
  }
});
