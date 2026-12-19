import { describe, expect, it } from "vitest";
import { byShipDate, cleanShipBy, shipByNote, shipByOf, shipCounts } from "@/lib/ship-by";

const today = "2026-12-30";
const o = (id: string, status: "paid" | "in_production" | "shipped", shipBy: string | null, createdAt = "2026-12-01") => ({ id, status, shipBy, createdAt });

describe("ship-by dates", () => {
  it("takes real dates only", () => {
    expect(cleanShipBy("2027-01-02")).toBe("2027-01-02");
    for (const bad of ["0002-12-20", "2026-02-31", "20-12-2026", "", null]) expect(cleanShipBy(bad)).toBeNull();
  });

  it("says how long is left, across the new year", () => {
    expect(shipByNote("2026-12-29", today)).toEqual({ text: "1 day late", tone: "danger" });
    expect(shipByNote("2026-12-30", today).text).toBe("Ship today");
    expect(shipByNote("2026-12-31", today).text).toBe("Ship tomorrow");
    expect(shipByNote("2027-01-02", today)).toEqual({ text: "3 days left", tone: "mint" });
  });

  it("is 7 days after the order was paid unless the owner picked a date", () => {
    const order = { createdAt: "2026-12-15T10:00:00Z", paidAt: "2026-12-16T19:00:00Z", shipBy: null }; // paid 17 Dec, 12:30 am in India
    expect(shipByOf(order)).toBe("2026-12-24");
    expect(shipByOf({ ...order, paidAt: null })).toBe("2026-12-22");
    expect(shipByOf({ ...order, shipBy: "2026-12-19" })).toBe("2026-12-19");
  });

  it("sorts soonest first, undated last (oldest first), and counts only orders still to ship", () => {
    const list = [o("new", "paid", null, "2026-12-20"), o("old", "paid", null), o("later", "paid", "2027-01-05"), o("late", "in_production", "2026-12-28"), o("sent", "shipped", "2026-12-01")];
    expect(list.filter((x) => x.status !== "shipped").sort(byShipDate).map((x) => x.id)).toEqual(["late", "later", "old", "new"]);
    expect(shipCounts(list, today)).toEqual({ total: 4, late: 1, soon: 0 });
  });
});
