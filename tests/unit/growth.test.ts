import { describe, expect, it } from "vitest";
import { arrivalWindow, formatDay, indiaToday, isoDay, needByIsTight } from "@/lib/delivery";
import { parseReferralCode, referralCodeFor } from "@/lib/referral";

const timing = { designDays: 1, productionDaysMin: 7, productionDaysMax: 10, deliveryDaysMin: 2, deliveryDaysMax: 5 };

describe("arrives-by dates", () => {
  it("adds design + production + courier days to today's date in India", () => {
    // 3 Oct 2026, 23:00 UTC is already 4 Oct in India
    const now = new Date("2026-10-03T23:00:00Z");
    expect(isoDay(indiaToday(now))).toBe("2026-10-04");
    const w = arrivalWindow(timing, now)!;
    expect(w.minDays).toBe(10);
    expect(w.maxDays).toBe(16);
    expect(isoDay(w.from)).toBe("2026-10-14");
    expect(isoDay(w.to)).toBe("2026-10-20");
    expect(formatDay(w.to)).toMatch(/Tue,? 20 Oct/);
  });

  it("hides the promise when the numbers don't make sense", () => {
    expect(arrivalWindow({ ...timing, productionDaysMax: 0 })).toBeNull();
    expect(arrivalWindow({ ...timing, productionDaysMax: 3 })).toBeNull(); // max < min
    expect(arrivalWindow({ ...timing, deliveryDaysMin: Number.NaN })).toBeNull();
  });

  it("flags a 'need it by' date before our latest promise", () => {
    const w = arrivalWindow(timing, new Date("2026-10-03T06:00:00Z"))!;
    expect(needByIsTight("2026-10-10", w)).toBe(true);
    expect(needByIsTight("2026-10-30", w)).toBe(false);
    expect(needByIsTight("not a date", w)).toBe(false);
  });
});

describe("referral codes", () => {
  it("are made from the order number and parse leniently", () => {
    expect(referralCodeFor(12)).toBe("Y3D00012");
    expect(parseReferralCode("Y3D00012")).toBe(12);
    expect(parseReferralCode(" y3d-12 ")).toBe(12);
    expect(parseReferralCode("Y3D 00012")).toBe(12);
  });
  it("reject anything else", () => {
    for (const bad of ["", "Y3D", "ABC00012", "Y3D-0", "12", "Y3D12x"]) expect(parseReferralCode(bad)).toBeNull();
  });
});
