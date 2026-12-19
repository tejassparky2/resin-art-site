import { describe, expect, it } from "vitest";
import { arrivalWindow } from "@/lib/delivery";
import { OCCASIONS, occasionBanner, occasionPlan, upcomingOccasions } from "@/lib/occasions";

const timing = { designDays: 1, productionDaysMin: 7, productionDaysMax: 10, deliveryDaysMin: 2, deliveryDaysMax: 5 };

describe("occasion order-by dates", () => {
  it("counts back from the occasion by the slowest delivery plus approval days", () => {
    const now = new Date("2026-11-01T06:00:00Z");
    const window = arrivalWindow(timing, now)!;
    const christmas = occasionPlan(OCCASIONS.find((o) => o.slug === "christmas")!, window, now);
    expect(christmas.date.toISOString().slice(0, 10)).toBe("2026-12-25");
    // 25 Dec − (16 days max + 2 days approval) = 7 Dec
    expect(christmas.orderBy.toISOString().slice(0, 10)).toBe("2026-12-07");
    expect(christmas.daysLeft).toBe(36);
    expect(occasionBanner(christmas)).toBe("Christmas gifts: order by Mon, 7 Dec for delivery across India");
  });

  it("rolls an occasion that has passed into next year", () => {
    const now = new Date("2026-12-26T06:00:00Z");
    const window = arrivalWindow(timing, now)!;
    const christmas = occasionPlan(OCCASIONS.find((o) => o.slug === "christmas")!, window, now);
    expect(christmas.date.toISOString().slice(0, 10)).toBe("2027-12-25");
  });

  it("lists only occasions whose order-by date is still ahead, soonest first", () => {
    const now = new Date("2026-12-10T06:00:00Z"); // Christmas cut-off (7 Dec) already passed
    const window = arrivalWindow(timing, now);
    const slugs = upcomingOccasions(window, now).map((p) => p.slug);
    expect(slugs[0]).toBe("new-year");
    expect(slugs).toContain("valentines");
    expect(slugs).not.toContain("christmas");
  });

  it("returns nothing without delivery settings", () => {
    expect(upcomingOccasions(null)).toEqual([]);
  });
});

describe("moving festival dates (audit 19 Dec 2026)", () => {
  const w = { minDays: 7, maxDays: 10, from: new Date(), to: new Date() };
  const plan = (slug: string, now: string) => occasionPlan(OCCASIONS.find((o) => o.slug === slug)!, w, new Date(now));
  it("Mother's and Father's Day follow the 2nd and 3rd Sunday", () => {
    expect(plan("mothers-day", "2027-01-05T06:00:00Z").date.toISOString().slice(0, 10)).toBe("2027-05-09");
    expect(plan("fathers-day", "2027-01-05T06:00:00Z").date.toISOString().slice(0, 10)).toBe("2027-06-20");
    expect(plan("mothers-day", "2026-01-05T06:00:00Z").date.toISOString().slice(0, 10)).toBe("2026-05-10");
  });
  it("Raksha Bandhan uses the listed lunar date and is skipped in an unlisted year", () => {
    expect(plan("raksha-bandhan", "2027-01-05T06:00:00Z").date.toISOString().slice(0, 10)).toBe("2027-08-17");
    expect(upcomingOccasions(w, new Date("2028-07-01T06:00:00Z")).some((p) => p.slug === "raksha-bandhan")).toBe(false);
  });
});
