import { expect, test } from "@playwright/test";

/** The studio on a phone-sized screen. */
test("mobile: the closed menu never blocks taps below the header", async ({ page }) => {
  await page.goto("/products");
  // Nothing under the sticky header may belong to the (closed) mobile menu.
  const hits = await page.evaluate(() => {
    const below = document.querySelector("header")!.getBoundingClientRect().bottom;
    return [10, 80, 160, 240, 320].map((dy) => {
      const el = document.elementFromPoint(window.innerWidth / 2, below + dy);
      return Boolean(el?.closest("header"));
    });
  });
  expect(hits).toEqual([false, false, false, false, false]);
  // and a product card just under the header opens on the first tap
  await page.getByTestId("product-card").first().tap();
  await expect(page).toHaveURL(/\/products\/.+/);
});

test("mobile: the studio's first screen fits small phones (nothing cut off at the right edge)", async ({ page }) => {
  // 9 Nov 2026: a one-line WhatsApp button made the column 377 px wide, so on 360–390 px phones the heading,
  // the upload box and the button were clipped (no scrollbar, so a scrollWidth check alone missed it).
  // The button only shows once the shop's WhatsApp number is saved (same number as the admin tests).
  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();
  await page.goto("/admin/settings");
  await page.getByLabel("WhatsApp number").fill("91234 56789");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Settings saved")).toBeVisible();
  for (const width of [320, 360, 375, 393]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/studio");
    await expect(page.getByRole("heading", { name: "Your 3D miniature from a photo" })).toBeVisible();
    await expect(page.getByTestId("welcome-whatsapp")).toBeVisible();
    // Proof and the upload button fit on the first screen of a phone, without scrolling (11 Nov 2026).
    await expect(page.getByTestId("welcome-proof")).toBeVisible();
    await expect(page.getByRole("button", { name: /Upload a photo/ })).toBeInViewport();
    const clipped = await page.evaluate(() =>
      [document.querySelector("[data-testid=studio-welcome]")!, ...document.querySelectorAll("[data-testid=studio-welcome] *")]
        .filter((e) => {
          const r = e.getBoundingClientRect();
          return r.width > 0 && r.height > 0 && r.right > window.innerWidth + 0.5;
        })
        .map((e) => `${e.tagName.toLowerCase()} ${Math.round(e.getBoundingClientRect().right)}px`),
    );
    expect(clipped, `at ${width}px`).toEqual([]);
  }
});

test("mobile: menu, upload and previews work on a phone", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(page.getByRole("navigation", { name: "Mobile" }).getByRole("link", { name: "Catalog" })).toBeVisible();

  await page.goto("/studio");
  await expect(page.getByRole("heading", { name: "Your 3D miniature from a photo" })).toBeVisible();
  // No horizontal scrolling on small screens.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);

  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(page.getByRole("link", { name: "New design" })).toBeVisible();
  await page.getByRole("button", { name: "Close menu" }).click();

  await page.getByTestId("welcome-file-input").setInputFiles("tests/fixtures/photo.png");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("WhatsApp number").fill("9876501234");
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "Continue to my preview" }).click();
  await expect(page.getByTestId("preview-options")).toBeVisible();
  // Owner, 15 Dec 2026: previews are big and one per row, not small side by side.
  const options = page.getByTestId("preview-options").getByRole("button", { name: /^Choose / });
  await expect(options.first()).toBeVisible();
  const width = page.viewportSize()!.width;
  // The cards pop in with an animation, so wait until every one is at full size.
  await expect
    .poll(async () => Math.min(...(await Promise.all((await options.all()).map(async (o) => (await o.boundingBox())?.width ?? 0)))))
    .toBeGreaterThan(width * 0.6);
  const boxes = await Promise.all((await options.all()).map((o) => o.boundingBox()));
  if (boxes.length > 1) expect(boxes[1]!.y).toBeGreaterThan(boxes[0]!.y + 100);
  if (process.env.SHOT) await page.getByTestId("preview-options").screenshot({ path: process.env.SHOT });
  const overflowAfter = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflowAfter).toBeLessThanOrEqual(1);
});

test("mobile: home hero shows the heading and buttons, then the photos, then the text", async ({ page }) => {
  // Owner, 5 Dec 2026: on phones people look at the pictures first and read after.
  await page.goto("/");
  const top = async (id: string) => (await page.getByTestId(id).boundingBox())!.y;
  const [buttons, photos, facts] = [await top("hero-primary"), await top("hero-photos"), await top("hero-facts")];
  expect(buttons).toBeLessThan(photos);
  expect(photos).toBeLessThan(facts);
});
