import { afterEach, describe, expect, it } from "vitest";

const { adSpendSyncKey, checkAdSpendSyncKey } = await import("@/lib/admin-auth");

const saved = { ...process.env };
afterEach(() => {
  process.env = { ...saved };
});

describe("ad spend sync key (POST /api/ad-spend/sync)", () => {
  it("uses AD_SPEND_SYNC_KEY when the server has one", () => {
    process.env.AD_SPEND_SYNC_KEY = "a".repeat(48);
    expect(checkAdSpendSyncKey("a".repeat(48))).toBe(true);
    expect(checkAdSpendSyncKey("b".repeat(48))).toBe(false);
    expect(checkAdSpendSyncKey("")).toBe(false);
  });

  it("refuses a short key, and is off without an admin password", () => {
    process.env.AD_SPEND_SYNC_KEY = "short";
    expect(adSpendSyncKey()).toBeNull();
    expect(checkAdSpendSyncKey("short")).toBe(false);
    delete process.env.AD_SPEND_SYNC_KEY;
    delete process.env.ADMIN_PASSWORD;
    delete process.env.ADMIN_SESSION_SECRET;
    expect(adSpendSyncKey()).toBeNull();
  });

  it("falls back to a key derived from the session secret", () => {
    delete process.env.AD_SPEND_SYNC_KEY;
    process.env.ADMIN_PASSWORD = "pw";
    process.env.ADMIN_SESSION_SECRET = "s1";
    const k1 = adSpendSyncKey();
    expect(k1).toMatch(/^[0-9a-f]{48}$/);
    process.env.ADMIN_SESSION_SECRET = "s2";
    expect(adSpendSyncKey()).not.toBe(k1);
  });
});
