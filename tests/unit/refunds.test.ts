import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import { grossValue, netValue, REFUND_CHARGE_INR } from "@/lib/order-status";

// A throwaway embedded Postgres for this file only.
const dir = mkdtempSync(path.join(tmpdir(), "y3d-refund-"));
process.env.PGLITE_DIR = dir;
delete process.env.DATABASE_URL;

vi.mock("@/lib/alerts", () => ({ notifyOwner: vi.fn(async () => {}) }));
vi.mock("@/lib/meta", () => ({ sendMetaEvent: vi.fn(async () => true), purchaseEventId: (id: string) => `purchase-${id}` }));

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    /* PGlite may still hold the folder on Windows */
  }
});

describe("refunded orders (owner, 20 Nov 2026: 'so the analytics stays clear')", () => {
  it("net value is what was paid minus the refund, never below zero", () => {
    expect(REFUND_CHARGE_INR).toBe(1499);
    expect(netValue({ priceInr: 6499, items: null, refundedInr: 5000 })).toBe(1499);
    expect(netValue({ priceInr: 6499, items: null, refundedInr: 9999 })).toBe(0);
    expect(netValue({ priceInr: null, items: [{ unitPriceInr: 3499, qty: 2 }], refundedInr: null })).toBe(6998);
    expect(grossValue({ priceInr: 6499, items: null, refundedInr: 5000 })).toBe(6499);
  });

  it("sales count only the kept charge; a refunded order isn't a paid order, product sale or returning customer", async () => {
    const { createOrder, updateOrder } = await import("@/lib/data/orders");
    const { salesReport, revenueSeries, resolveRange } = await import("@/lib/data/analytics");
    const base = { source: "shop" as const, sessionId: null, imageUrl: "/brand/mark.svg", productId: "solo-figurine", productName: "Solo figurine", sizeId: "15cm", sizeLabel: "Standard · 15 cm", status: "paid" as const, paidAt: new Date() };
    await createOrder({ ...base, id: crypto.randomUUID(), priceInr: 4499, whatsapp: "9000000001", attribution: { source: "ChatGPT", medium: "ai", landing: "/", at: new Date().toISOString() } });
    const refunded = crypto.randomUUID();
    await createOrder({ ...base, id: refunded, priceInr: 6499, whatsapp: "9000000002", attribution: { source: "Google", medium: "search", landing: "/", at: new Date().toISOString() } });
    await updateOrder(refunded, { status: "refunded", refundedInr: 5000, refundedAt: new Date() });

    const r = await salesReport(resolveRange("7d"));
    expect(r.current.sales).toBe(4499 + 1499);
    expect(r.current.paidOrders).toBe(1);
    expect(r.current.aov).toBe(4499);
    expect(r.current.refunds).toBe(5000);
    expect(r.bySource.find((s) => s.source === "Google")).toMatchObject({ orders: 0, sales: 1499 });
    expect(r.byProduct.find((p) => p.id === "solo-figurine")).toMatchObject({ qty: 1, sales: 4499 });

    const series = await revenueSeries();
    expect(series.day.reduce((s, b) => s + b.v, 0)).toBe(4499 + 1499);
    expect(series.day.reduce((s, b) => s + b.orders, 0)).toBe(1);
  }, 60_000);
});

describe("profit (owner, 20 Nov 2026)", () => {
  it("sales kept minus printing, courier, Cashfree, ads, AI and tools", async () => {
    const { profitReport, DEFAULT_COSTS } = await import("@/lib/profit");
    const r = profitReport({
      orders: [
        { priceInr: 6999, items: null, refundedInr: null, status: "paid", paymentProvider: "cashfree" },
        { priceInr: 3499, items: null, refundedInr: null, status: "delivered", paymentProvider: "upi" },
        { priceInr: 6499, items: null, refundedInr: 5000, status: "refunded", paymentProvider: "cashfree" },
      ],
      adSpendInr: 1200,
      aiUsd: 2,
      days: 30,
      costs: DEFAULT_COSTS,
    });
    const cost = (k: string) => r.costs.find((c) => c.key === k)!.inr;
    expect(r.sales).toBe(6999 + 3499 + 1499);
    expect(cost("production")).toBe(Math.round((6999 + 3499) * 0.286)); // refunded order not counted
    expect(cost("shipping")).toBe(1000);
    expect(cost("cashfree")).toBe(Math.round((6999 + 6499) * 0.023)); // fee stays on the refunded payment
    expect(Math.round(6999 * 0.023)).toBe(161); // the owner's Cashfree screenshot: ₹161.05
    expect(cost("ads")).toBe(1200);
    expect(cost("ai")).toBe(176);
    expect(cost("tools")).toBe(Math.round((4000 * 30) / (365 / 12) + (4000 * 30) / 365));
    expect(r.profit).toBe(r.sales - r.totalCosts);
    expect(r.marginPct).toBeCloseTo((r.profit / r.sales) * 100, 0);
    // Owner, 8 Dec 2026: a second profit with only the printing (filament) taken off.
    expect(r.afterPrinting).toBe(r.sales - cost("production"));
    expect(r.afterPrintingPct).toBeCloseTo((r.afterPrinting / r.sales) * 100, 0);
  });
});

describe("refund rule (owner, 19 Dec 2026: 70%)", () => {
  it("Yours3D refunds 70% before printing starts; Sparky3D keeps its ₹1,499 charge", async () => {
    const { policyRefund } = await import("@/lib/order-status");
    expect(policyRefund(3499, false)).toBe(2449);
    expect(policyRefund(5999, false)).toBe(4199);
    expect(policyRefund(3499, true)).toBe(2000);
  });
});
