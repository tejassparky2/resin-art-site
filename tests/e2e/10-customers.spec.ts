import { expect, test, type Page } from "@playwright/test";
import { openOrders } from "./open-orders";

/**
 * Customers list + exports (for Meta lookalike audiences) and running order
 * numbers. Runs after 01–09 (orders from Asha Rao and Kiran, cart lead Ravi).
 */
test.describe.configure({ mode: "serial" });

async function adminLogin(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Admin password").fill("e2e-admin-pass");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up queue" })).toBeVisible();
}

test("a customer who opts in to offers at checkout", async ({ page }) => {
  await page.goto("/products/couple-figurine");
  await page.getByRole("button", { name: /Add to cart/ }).click();
  await expect(page).toHaveURL(/\/cart$/);
  const form = page.getByRole("form", { name: "Checkout" });
  await form.getByLabel("Full name").fill("Meera Iyer");
  await form.getByLabel("WhatsApp number").fill("9876533333");
  await form.getByLabel(/Email/).fill("meera@example.com");
  await form.getByLabel("House / flat, street").fill("3 Lake View Road");
  await form.getByLabel("City").fill("Chennai");
  await form.getByLabel("PIN code").fill("600001");
  await form.getByLabel("State").selectOption("Tamil Nadu");
  await form.getByRole("checkbox", { name: /I agree to receive WhatsApp/ }).check();
  await form.getByRole("checkbox", { name: /Send me new designs/ }).check();
  await form.getByRole("button", { name: /Place order/ }).click();
  await expect(page).toHaveURL(/\/order\/[0-9a-f-]{36}/);
});

test("orders carry running numbers in admin and on the order page", async ({ page }) => {
  await adminLogin(page);
  await page.goto("/admin/orders?status=all");
  await openOrders(page);
  const numbers = await page.getByTestId("admin-order-number").allTextContents();
  expect(numbers.length).toBeGreaterThanOrEqual(3);
  for (const n of numbers) expect(n).toMatch(/^#\d{5}$/);
  // newest first, all distinct
  expect(new Set(numbers).size).toBe(numbers.length);
  const meera = page.getByTestId("admin-order").filter({ hasText: "Meera Iyer" });
  const meeraNo = await meera.getByTestId("admin-order-number").textContent();
  await page.goto((await meera.getByRole("link", { name: /Customer view/ }).getAttribute("href"))!);
  await expect(page.getByRole("heading", { name: `Order ${meeraNo}` })).toBeVisible();
});

test("customers are merged by phone, searchable and exportable (admin only)", async ({ page, playwright, baseURL }) => {
  await adminLogin(page);
  await page.goto("/admin/customers");
  const kiran = page.getByTestId("customer").filter({ hasText: "Kiran" });
  await expect(kiran).toContainText("Bengaluru");
  await expect(kiran).toContainText("Ordered");
  await expect(kiran).toContainText("paid ₹3,999");
  await expect(page.getByTestId("customer").filter({ hasText: "Ravi" })).toContainText("Left checkout");
  await expect(page.getByTestId("customer").filter({ hasText: "Meera Iyer" })).toContainText("Opted in to offers");

  await page.getByLabel("Search customers").fill("chennai");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByTestId("customer")).toHaveCount(1);

  const full = await (await page.request.get("/api/admin/customers-export?format=full")).text();
  expect(full).toContain("phone,name,email,address_line1");
  expect(full).toContain("+919876533333,Meera Iyer,meera@example.com,3 Lake View Road");
  const meta = await (await page.request.get("/api/admin/customers-export?format=meta")).text();
  expect(meta.replace(/^﻿/, "").split("\n")[0]).toBe("phone,email,fn,ln,ct,st,zip,country,value");
  expect(meta).toContain("919876522222,,kiran,,bengaluru,karnataka,560025,in,3999");
  const optIn = await (await page.request.get("/api/admin/customers-export?format=meta&optin=1")).text();
  expect(optIn).toContain("meera@example.com");
  expect(optIn).not.toContain("kiran");

  const anon = await playwright.request.newContext({ baseURL });
  expect((await anon.get("/api/admin/customers-export?format=full")).status()).toBe(401);
  await anon.dispose();
});
