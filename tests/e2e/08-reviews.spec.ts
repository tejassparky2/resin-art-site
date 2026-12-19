import { expect, test, type Page } from "@playwright/test";
import { openOrders } from "./open-orders";

/**
 * Reviews: written on product pages (and order pages once shipped, as a
 * verified buyer), published only after the owner approves them, then shown
 * with stars on the product page, catalog, home page and in structured data.
 * Runs after 01–07 (07 placed the "Asha Rao" shop order).
 */
test.describe.configure({ mode: "serial" });

async function adminLogin(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();
}

test("a product review waits for approval", async ({ page, request }) => {
  await page.goto("/products/solo-figurine");
  await expect(page.getByText("No reviews yet")).toBeVisible();
  await page.getByText("★ Write a review").click();
  const form = page.getByRole("form", { name: "Review the Solo figurine" });
  await form.getByLabel("Your review").fill("The figurine looks exactly like my dad — he keeps it on his desk!");
  await form.getByLabel("Your name").fill("Priya");
  await form.getByRole("button", { name: "Send review" }).click();
  await expect(form.getByRole("alert")).toHaveText("Please choose a star rating.");
  await form.getByRole("button", { name: "5 stars" }).click();
  await expect(form.getByText("Loved it!")).toBeVisible();
  await form.getByLabel(/City/).fill("Pune");
  await form.locator('input[type="file"]').setInputFiles("tests/fixtures/photo.png");
  await expect(form.getByRole("img", { name: "Your photo" })).toBeVisible();
  await form.getByRole("button", { name: "Send review" }).click();
  await expect(page.getByTestId("review-thanks")).toBeVisible();

  await page.reload();
  await expect(page.getByTestId("review")).toHaveCount(0); // not published yet

  // Bots that fill the hidden field are dropped silently; bad input is refused.
  const bot = await request.post("/api/reviews", {
    multipart: { rating: "5", name: "Spammer", body: "Buy cheap followers now!!!", website: "http://spam.example" },
  });
  expect((await bot.json()).ok).toBe(true);
  const bad = await request.post("/api/reviews", { multipart: { rating: "9", name: "X", body: "short" } });
  expect(bad.status()).toBe(400);
});

test("owner approves and replies; the review shows everywhere with stars", async ({ page }) => {
  await adminLogin(page);
  await page.goto("/admin/reviews");
  const reviews = page.getByTestId("admin-review");
  await expect(reviews).toHaveCount(1); // the spam never arrived
  const priya = reviews.filter({ hasText: "Priya" });
  await expect(priya.getByText("Waiting for approval")).toBeVisible();
  await priya.getByRole("button", { name: "Approve" }).click();
  await expect(priya.getByText("Live on site")).toBeVisible();
  await priya.getByLabel("Your reply").fill("Thank you, Priya! Say hi to your dad.");
  await priya.getByRole("button", { name: "Save reply" }).click();
  await expect(priya.getByText("Reply saved.")).toBeVisible();

  await page.goto("/products/solo-figurine");
  const card = page.getByTestId("review").filter({ hasText: "Priya" });
  await expect(card).toContainText("looks exactly like my dad");
  await expect(card).toContainText("Pune");
  await expect(card.getByRole("img", { name: "5 out of 5 stars" })).toBeVisible();
  await expect(card.getByRole("button", { name: /Enlarge Photo from Priya/ })).toBeVisible();
  await expect(card).toContainText("Reply from Yours3D");
  await expect(card).toContainText("Say hi to your dad.");
  await expect(page.locator("#reviews").getByText("(1 review)")).toBeVisible();
  const blocks = (await page.locator('script[type="application/ld+json"]').allTextContents()).flatMap((t) => [JSON.parse(t)].flat());
  const ld = blocks.find((b) => b["@type"] === "ProductGroup" || b["@type"] === "Product");
  // Product markup (and so its rating) needs a real product photo (audit 1 Dec 2026); the test
  // catalog has none. tests/unit/seo-audit-fixes.test.ts checks the rating markup with a photo.
  if (ld) {
    expect(ld.aggregateRating).toMatchObject({ ratingValue: 5, reviewCount: 1 });
    expect(ld.review[0]).toMatchObject({ author: { name: "Priya" }, reviewRating: { ratingValue: 5 } });
  } else {
    expect(await page.locator(`img[alt*="made from a customer's photo"]`).count()).toBe(0);
  }

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "What customers say" })).toBeVisible();
  await expect(page.locator("#reviews").getByTestId("review")).toContainText("on Solo figurine");
  await expect(page.getByTestId("product-card").filter({ hasText: "Solo figurine" })).toContainText("(1 review)");
});

test("verified buyers review from their order page once it ships", async ({ page }) => {
  await adminLogin(page);
  await page.goto("/admin/orders?status=all");
  await openOrders(page);
  const order = page.getByTestId("admin-order").filter({ hasText: "Asha Rao" });
  const orderUrl = await order.getByRole("link", { name: /Customer view/ }).getAttribute("href");
  await page.goto(orderUrl!);
  await expect(page.getByRole("form", { name: "How was your order? ⭐" })).toHaveCount(0); // not shipped yet

  await page.goto("/admin/orders?status=all");
  await openOrders(page);
  await order.getByLabel("Order status").selectOption("delivered");
  await order.getByRole("button", { name: "Save", exact: true }).click();
  await expect(order.getByText("Saved")).toBeVisible();

  await page.goto(orderUrl!);
  const form = page.getByRole("form", { name: "How was your order? ⭐" });
  await expect(form.getByLabel("Your name")).toHaveValue("Asha Rao");
  await form.getByRole("button", { name: "4 stars" }).click();
  await form.getByLabel("Your review").fill("Lovely finish and packed really well. Delivery took a little longer than I hoped.");
  await form.getByRole("button", { name: "Send review" }).click();
  await expect(page.getByTestId("review-thanks")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Thanks for reviewing this order!")).toBeVisible();

  await page.goto("/admin/reviews");
  const asha = page.getByTestId("admin-review").filter({ hasText: "Asha Rao" });
  await expect(asha.getByText("Verified buyer")).toBeVisible();
  await asha.getByRole("button", { name: "Approve" }).click();
  await expect(asha.getByText("Live on site")).toBeVisible();

  await page.goto("/products/solo-figurine");
  await expect(page.getByTestId("review").filter({ hasText: "Asha Rao" }).getByText("Verified buyer")).toBeVisible();
  await expect(page.locator("#reviews").getByText("(2 reviews)")).toBeVisible();
  // "4.5" shows in the summary line and the rating breakdown: check the big average.
  await expect(page.locator("#reviews").getByTestId("rating-breakdown").getByText("4.5", { exact: true })).toBeVisible();

  // Hiding takes it off the site again
  await page.goto("/admin/reviews");
  await page.getByTestId("admin-review").filter({ hasText: "Asha Rao" }).getByRole("button", { name: "Hide" }).click();
  await expect(page.getByTestId("admin-review").filter({ hasText: "Asha Rao" }).getByText("Hidden")).toBeVisible();
  await page.goto("/products/solo-figurine");
  await expect(page.getByTestId("review")).toHaveCount(1);
});
