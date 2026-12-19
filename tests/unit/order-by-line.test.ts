import { describe, expect, it } from "vitest";
import { arrivalWindow } from "@/lib/delivery";
import { giftGuide, guideIntro, guideMetaDescription } from "@/lib/gifts";
import { META_DESCRIPTION_MAX } from "@/lib/meta-text";
import { liveOrderBy, orderByLine, seasonalOrderBy, seasonalOrderByLine } from "@/lib/occasions";
import { DEFAULT_SETTINGS } from "@/lib/site-types";

/**
 * The Christmas / New Year "order by" line (plan B1, Dec 2026): on the studio's
 * first screen, product pages and the two gift guides. It is worked out from
 * the delivery settings and must vanish by itself after the cut-off.
 */
// The owner's delivery settings: design 1 + production 4–6 + courier 2–3 = 7–10 days.
const at = (iso: string) => {
  const now = new Date(iso);
  return { now, window: arrivalWindow(DEFAULT_SETTINGS, now) };
};

describe("order-by line before and after the cut-off", () => {
  it("shows the Christmas date while it can still be met (25 Dec minus 10 days minus 2 approval days = 13 Dec)", () => {
    const { now, window } = at("2026-12-02T06:00:00Z");
    expect(seasonalOrderByLine(window, now)).toBe("Order by Sun, 13 Dec for delivery before Christmas");
  });

  it("still shows on the cut-off day itself, in India time", () => {
    // 13 Dec 23:00 IST
    const { now, window } = at("2026-12-13T17:30:00Z");
    expect(seasonalOrderBy(window, now)?.slug).toBe("christmas");
    expect(seasonalOrderBy(window, now)?.daysLeft).toBe(0);
  });

  it("moves on to New Year the day after the Christmas cut-off", () => {
    // 14 Dec 00:30 IST
    const { now, window } = at("2026-12-13T19:00:00Z");
    expect(seasonalOrderByLine(window, now)).toBe("Order by Sun, 20 Dec for delivery before New Year");
  });

  it("moves on to Valentine's Day after the New Year cut-off (owner, 7 Dec 2026)", () => {
    for (const iso of ["2026-12-21T06:00:00Z", "2026-12-26T06:00:00Z", "2027-01-02T06:00:00Z", "2027-02-02T06:00:00Z"]) {
      const { now, window } = at(iso);
      expect(seasonalOrderByLine(window, now), iso).toBe("Order by Tue, 2 Feb for delivery before Valentine's Day");
      expect(seasonalOrderBy(window, now)?.href, iso).toBe("/gifts/valentines");
    }
  });

  it("disappears after the Valentine's cut-off and stays away for the rest of the season", () => {
    for (const iso of ["2027-02-03T06:00:00Z", "2027-02-20T06:00:00Z", "2027-03-15T06:00:00Z"]) {
      const { now, window } = at(iso);
      expect(seasonalOrderByLine(window, now), iso).toBeNull();
    }
  });

  it("comes back the next season", () => {
    const { now, window } = at("2027-11-20T06:00:00Z");
    expect(seasonalOrderByLine(window, now)).toMatch(/^Order by .* 13 Dec for delivery before Christmas$/);
  });

  it("shows nothing without delivery settings", () => {
    expect(seasonalOrderByLine(null)).toBeNull();
    expect(liveOrderBy("christmas", null)).toBeNull();
  });
});

describe("gift guides: first paragraph and meta description", () => {
  const christmas = giftGuide("christmas")!;
  const newYear = giftGuide("new-year")!;

  it("puts the date in the Christmas guide's first paragraph and meta description before the cut-off", () => {
    const { now, window } = at("2026-12-02T06:00:00Z");
    const live = liveOrderBy(christmas.occasion, window, now)!;
    const line = orderByLine(live);
    expect(guideIntro(christmas, line)).toBe(`${christmas.intro} Order by Sun, 13 Dec for delivery before Christmas.`);
    const meta = guideMetaDescription(christmas, line);
    expect(meta).toContain("Order by Sun, 13 Dec for delivery before Christmas.");
    expect(meta.length).toBeLessThanOrEqual(META_DESCRIPTION_MAX);
  });

  it("drops the date from both after the cut-off", () => {
    const { now, window } = at("2026-12-14T06:00:00Z");
    const live = liveOrderBy(christmas.occasion, window, now);
    expect(live).toBeNull();
    expect(guideIntro(christmas, null)).toBe(christmas.intro);
    expect(guideMetaDescription(christmas, null)).toBe(christmas.metaDescription);
    expect(christmas.metaDescription).not.toMatch(/\d{1,2} Dec/);
  });

  it("keeps the New Year date until its own cut-off (1 Jan minus 12 days = 20 Dec)", () => {
    const before = at("2026-12-20T06:00:00Z");
    const live = liveOrderBy(newYear.occasion, before.window, before.now)!;
    const meta = guideMetaDescription(newYear, orderByLine(live));
    expect(meta).toContain("Order by Sun, 20 Dec for delivery before New Year.");
    expect(meta.length).toBeLessThanOrEqual(META_DESCRIPTION_MAX);
    const after = at("2026-12-21T06:00:00Z");
    expect(liveOrderBy(newYear.occasion, after.window, after.now)).toBeNull();
  });

  it("leaves guides without an occasion alone", () => {
    const wedding = giftGuide("wedding")!;
    expect(liveOrderBy(wedding.occasion, at("2026-12-02T06:00:00Z").window)).toBeNull();
    expect(guideMetaDescription(wedding, "Order by Sun, 13 Dec for delivery before Christmas")).toBe(wedding.metaDescription);
  });
});
