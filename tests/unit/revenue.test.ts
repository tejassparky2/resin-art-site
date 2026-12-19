import { describe, expect, it } from "vitest";
import { revenueBuckets, revenueSince } from "@/lib/revenue";

// Sunday 8 Nov 2026, 12:00 IST (06:30 UTC).
const NOW = Date.UTC(2026, 10, 8, 6, 30);
const ist = (y: number, m: number, d: number, h = 12, min = 0) => new Date(Date.UTC(y, m - 1, d, h, min) - 5.5 * 3_600_000);
const key = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d);

describe("revenue chart buckets (dashboard)", () => {
  it("has 30 days, 12 weeks and 12 months ending now", () => {
    const s = revenueBuckets([], NOW);
    expect(s.day).toHaveLength(30);
    expect(s.week).toHaveLength(12);
    expect(s.month).toHaveLength(12);
    expect(s.day.at(-1)!.t).toBe(key(2026, 11, 8));
    expect(s.week.at(-1)!.t).toBe(key(2026, 11, 2)); // Monday of this week
    expect(s.month.at(-1)!.t).toBe(key(2026, 11, 1));
    expect(s.month[0].t).toBe(key(2025, 12, 1));
  });

  it("puts each paid order in its India day, week and month", () => {
    const s = revenueBuckets(
      [
        { paidAt: ist(2026, 11, 8, 0, 10), value: 4499 }, // 00:10 IST on 8 Nov is still 7 Nov in UTC
        { paidAt: ist(2026, 11, 7, 23, 50), value: 3499 },
        { paidAt: ist(2026, 11, 1), value: 5999 }, // Sunday: last week
        { paidAt: ist(2026, 10, 31), value: 1000 },
        { paidAt: ist(2025, 11, 30), value: 999 }, // older than 12 months: ignored
      ],
      NOW,
    );
    expect(s.day.at(-1)).toEqual({ t: key(2026, 11, 8), v: 4499, orders: 1 });
    expect(s.day.at(-2)).toEqual({ t: key(2026, 11, 7), v: 3499, orders: 1 });
    expect(s.week.at(-1)).toEqual({ t: key(2026, 11, 2), v: 7998, orders: 2 });
    expect(s.week.at(-2)).toEqual({ t: key(2026, 10, 26), v: 6999, orders: 2 });
    expect(s.month.at(-1)).toEqual({ t: key(2026, 11, 1), v: 13997, orders: 3 });
    expect(s.month.at(-2)).toEqual({ t: key(2026, 10, 1), v: 1000, orders: 1 });
    expect(s.month.reduce((a, p) => a + p.orders, 0)).toBe(4);
  });

  it("queries from the 1st of the month 11 months back, India time", () => {
    expect(revenueSince(NOW).toISOString()).toBe("2025-11-30T18:30:00.000Z");
  });
});
