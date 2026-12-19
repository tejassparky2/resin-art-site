import { describe, expect, it } from "vitest";
import { adsHealth } from "@/lib/data/ads";

describe("are the ads paying? (owner's rule, 5 Nov 2026: keep 60–70% of every sale)", () => {
  it("green while ads take ≤30% of sales (GST included), amber up to 40%, red above", () => {
    // ₹560 spent → one ₹4,499 sale: ROAS 803%, ads took 15% → green
    expect(adsHealth(560, 4499)).toMatchObject({ health: "good" });
    expect(adsHealth(560, 4499).roas).toBeCloseTo(8.03, 2);
    expect(adsHealth(560, 4499).share).toBeCloseTo(0.147, 3);
    expect(adsHealth(1143, 4499).health).toBe("good"); // 29.98%
    expect(adsHealth(1300, 4499).health).toBe("watch"); // 34%
    expect(adsHealth(1525, 4499).health).toBe("watch"); // exactly ~40%
    expect(adsHealth(2000, 4499).health).toBe("bad"); // 52%
  });

  it("no sale yet and no spend are their own states", () => {
    expect(adsHealth(114, 0)).toEqual({ roas: 0, share: null, health: "nosales" });
    expect(adsHealth(0, 4499)).toEqual({ roas: null, share: null, health: "none" });
  });
});
