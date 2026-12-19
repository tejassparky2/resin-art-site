import { expect, test, type Page } from "@playwright/test";

/** Bulk prices: set per size in admin, shown on the product page and cart, charged by the server. */
test.describe.configure({ mode: "serial" });

async function adminLogin(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();
}

test("a bulk price set in admin shows on the product page and applies in the cart and at checkout", async ({ page }) => {
  await adminLogin(page);
  await page.goto("/admin/products");
  await page.getByTestId("admin-product").filter({ hasText: "Person + pet" }).getByRole("link", { name: "Edit" }).click();
  await page.getByLabel("Bulk from how many pieces").first().fill("3");
  await page.getByLabel("Bulk price each").first().fill("4999");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Product saved.")).toBeVisible();

  await page.goto("/products/pet-figurine");
  // Bulk prices sit in their own box under the sizes, and in their own column in the specifications.
  await expect(page.getByTestId("bulk-prices")).toContainText("Bulk price · 3 or more pieces");
  await expect(page.getByTestId("bulk-prices")).toContainText("₹4,999 each");
  await expect(page.getByRole("button", { name: /Small · 13 cm/ })).not.toContainText("4,999");
  await expect(page.getByTestId("size-table")).toContainText("Bulk (3+), each");
  await expect(page.getByTestId("size-table").getByRole("row").nth(1)).toContainText("₹4,999");

  await page.evaluate(() => localStorage.setItem("yours3d-cart-v1", JSON.stringify([{ productId: "pet-figurine", sizeId: "13cm", qty: 2, baseText: "", photos: [] }])));
  await page.goto("/cart");
  await expect(page.getByTestId("cart-total")).toHaveText("₹10,998");
  await expect(page.getByTestId("cart-bulk")).toContainText("add 1 more");
  await page.getByRole("button", { name: "Increase quantity" }).click();
  await expect(page.getByTestId("cart-total")).toHaveText("₹14,997");
  await expect(page.getByTestId("cart-bulk")).toContainText("Bulk price: ₹4,999 each (3 pieces)");

  // The server prices it the same way (two cart lines of the same size count together).
  const res = await page.request.post("/api/checkout", {
    data: {
      items: [
        { productId: "pet-figurine", sizeId: "13cm", qty: 2, baseText: "Bulk A" },
        { productId: "pet-figurine", sizeId: "13cm", qty: 1, baseText: "Bulk B" },
      ],
      shipping: { name: "Bulk Buyer", phone: "9876500019", email: "", line1: "12 Test Street", line2: "", city: "Bengaluru", state: "Karnataka", pincode: "560010", notes: "" },
      consent: true,
    },
  });
  const body = (await res.json()) as { ok: boolean; orderId: string };
  expect(body.ok).toBe(true);
  await page.goto(`/order/${body.orderId}`);
  await expect(page.getByTestId("order-items")).toContainText("₹9,998");
  await expect(page.getByTestId("order-items")).toContainText("₹4,999");
});
