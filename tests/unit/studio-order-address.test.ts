import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import type { AgentContext } from "@/lib/ai/context";
import { checkAddress } from "@/lib/address";
import { DEFAULT_SETTINGS } from "@/lib/site-types";

// A throwaway embedded Postgres for this file only.
const dir = mkdtempSync(path.join(tmpdir(), "y3d-address-"));
process.env.PGLITE_DIR = dir;
delete process.env.DATABASE_URL;

const notifyOwner = vi.fn(async () => {});
vi.mock("@/lib/alerts", () => ({ notifyOwner }));

const { tools } = await import("@/lib/ai/tools");
const { saveContact } = await import("@/lib/data/sessions");
const { getOrder } = await import("@/lib/data/orders");

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    /* PGlite may still hold the folder on Windows */
  }
});

const pune = { line1: "12 MG Road, Flat 4B", line2: "Near City Mall", city: "Pune", state: "Maharashtra", pincode: "411001" };

describe("checkAddress", () => {
  it("accepts a full Indian address and tidies the spacing", () => {
    expect(checkAddress({ ...pune, line1: "  12  MG Road, Flat 4B ", pincode: "411 001" })).toEqual({ address: { ...pune, email: "" }, problem: null });
  });
  it("keeps an optional email for Google Customer Reviews and rejects a broken one (3 Dec 2026)", () => {
    expect(checkAddress({ ...pune, email: " Buyer@Example.com " })).toEqual({ address: { ...pune, email: "buyer@example.com" }, problem: null });
    expect(checkAddress({ ...pune, email: "" }).problem).toBeNull();
    expect(checkAddress({ ...pune, email: "not-an-email" }).problem).toMatch(/email/);
  });
  it("names the first thing still missing", () => {
    expect(checkAddress({}).problem).toMatch(/full address/);
    expect(checkAddress({ ...pune, city: "" }).problem).toMatch(/city/);
    expect(checkAddress({ ...pune, pincode: "12345" }).problem).toMatch(/PIN code/);
    expect(checkAddress({ ...pune, state: "" }).problem).toMatch(/state/);
    expect(checkAddress({ ...pune, state: "Narnia" }).problem).toMatch(/state/);
    expect(checkAddress(null).problem).not.toBeNull();
  });
});

describe("studio placeOrder needs a delivery address (owner, 11 Nov 2026)", () => {
  const sessionId = crypto.randomUUID();
  const context: AgentContext = {
    sessionId,
    customerWhatsapp: "919876543210",
    customerName: "Asha",
    images: [{ id: "d1", url: "/design.png", kind: "generated", label: "design" }],
    imageOps: { previews: 0, edits: 0, total: 0 },
    summary: { imageCount: 1, designUrl: "/design.png" },
    products: [
      {
        id: "solo-figurine",
        name: "Solo figurine",
        tagline: "",
        description: "",
        imageUrl: null,
        images: [],
        sizes: [{ id: "13cm", label: "Small · 13 cm", priceInr: 3999 }],
        aiNotes: "",
        active: true,
        sortOrder: 1,
      },
    ],
    settings: { ...DEFAULT_SETTINGS },
    policies: [],
    origin: "https://example.com",
  };
  const run = tools.placeOrder.execute as unknown as (input: unknown, opts: unknown) => Promise<Record<string, unknown>>;
  const order = { imageId: "d1", productId: "solo-figurine", sizeId: "13cm", whatsapp: "9876543210", customerName: "Asha Rao" };

  it("refuses without an address and asks for the order card again", async () => {
    expect(await saveContact(sessionId, "owner-1", "919876543210", "Asha")).toBe(true);
    const out = await run(order, { context, toolCallId: "t1", messages: [] });
    expect(String(out.error)).toMatch(/showOrderCard again/);
    expect(notifyOwner).not.toHaveBeenCalled();
  }, 60_000); // the first call builds the throwaway database

  it("copies the address saved by the order card onto the order and the owner's alert, and keeps it out of the model's view", async () => {
    expect(await saveContact(sessionId, "owner-1", "919876543210", "Asha Rao", null, pune)).toBe(true);
    const out = await run(order, { context, toolCallId: "t2", messages: [] });
    expect(out.ok).toBe(true);
    const saved = await getOrder(String(out.orderId));
    expect(saved?.shipping).toEqual({ name: "Asha Rao", phone: "9876543210", email: "", notes: "", ...pune });
    expect(notifyOwner).toHaveBeenCalledWith(expect.objectContaining({ type: "order", shipTo: "Pune, Maharashtra 411001" }));
    // The tool's result goes back to the AI: no address in it.
    expect(JSON.stringify(out)).not.toContain("MG Road");
    expect(JSON.stringify(out)).not.toContain("411001");
  }, 60_000);

  it("carries the optional email onto the order's shipping", async () => {
    expect(await saveContact(sessionId, "owner-1", "919876543210", "Asha Rao", null, { ...pune, email: "buyer@example.com" })).toBe(true);
    const out = await run(order, { context, toolCallId: "t3", messages: [] });
    expect(out.ok).toBe(true);
    const saved = await getOrder(String(out.orderId));
    expect(saved?.shipping?.email).toBe("buyer@example.com");
    expect(JSON.stringify(out)).not.toContain("buyer@example.com");
  }, 60_000);

  it("another browser can't put an address on someone else's chat", async () => {
    expect(await saveContact(sessionId, "owner-2", "919999999999", "X", null, pune)).toBe(false);
  });
});
