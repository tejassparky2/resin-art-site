import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db/client", () => ({ getDb: async () => ({}) }));
const { resolveRange } = await import("@/lib/data/analytics");

// 1 Nov 2026, 21:00 IST = 15:30 UTC
const NOW = Date.UTC(2026, 10, 1, 15, 30);

describe("analytics date ranges (India time)", () => {
  it("today starts at IST midnight and compares with yesterday", () => {
    const r = resolveRange("today", NOW);
    expect(r.from.toISOString()).toBe("2026-10-31T18:30:00.000Z");
    expect(r.to.getTime()).toBe(NOW);
    expect(r.prevTo.toISOString()).toBe(r.from.toISOString());
    expect(r.bucket).toBe("hour");
  });

  it("last 7 days covers 7 India days by day", () => {
    const r = resolveRange("7d", NOW);
    expect(r.from.toISOString()).toBe("2026-10-25T18:30:00.000Z");
    expect(r.bucket).toBe("day");
  });

  it("last month is the whole previous calendar month", () => {
    const r = resolveRange("lastmonth", NOW);
    expect(r.from.toISOString()).toBe("2026-09-30T18:30:00.000Z");
    expect(r.to.toISOString()).toBe("2026-10-31T18:30:00.000Z");
  });

  it("unknown keys fall back to the last 7 days", () => {
    expect(resolveRange("nonsense", NOW).key).toBe("7d");
  });
});
