import { describe, expect, it } from "vitest";
import { starRows } from "@/components/site/reviews";

describe("starRows (review star breakdown)", () => {
  it("lists 5 stars first with each count and its share of all reviews", () => {
    // index 0 = 1 star … index 4 = 5 stars
    expect(starRows([0, 0, 1, 0, 1])).toEqual([
      { stars: 5, count: 1, pct: 50 },
      { stars: 4, count: 0, pct: 0 },
      { stars: 3, count: 1, pct: 50 },
      { stars: 2, count: 0, pct: 0 },
      { stars: 1, count: 0, pct: 0 },
    ]);
  });

  it("gives every bar 0% when there are no reviews", () => {
    expect(starRows([0, 0, 0, 0, 0]).every((r) => r.pct === 0 && r.count === 0)).toBe(true);
  });

  it("fills the 5-star bar when every review is 5 stars", () => {
    expect(starRows([0, 0, 0, 0, 8])[0]).toEqual({ stars: 5, count: 8, pct: 100 });
  });
});
