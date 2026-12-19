import { describe, expect, it } from "vitest";
import { GOOGLE_LEAD_TAG_LIVE, googleAdsClicksCsv, uploadRows } from "@/lib/google-ads-upload";

const NOW = Date.parse("2026-11-09T12:00:00Z");
const at = (iso: string) => new Date(iso);

describe("Google Ads upload of older studio leads", () => {
  it("keeps only leads from before the website tag went live (no double counting)", () => {
    const rows = uploadRows(
      [
        { gclid: "Cj0KCQ_before_tag_1", clickAt: at("2026-11-05T08:00:00Z"), leadAt: at("2026-11-05T08:04:00Z") },
        { gclid: "Cj0KCQ_after_tag_22", clickAt: at("2026-11-08T08:00:00Z"), leadAt: at("2026-11-08T08:04:00Z") },
        { gclid: "Cj0KCQ_at_cutoff_33", clickAt: at("2026-11-07T12:00:00Z"), leadAt: GOOGLE_LEAD_TAG_LIVE },
      ],
      NOW,
    );
    expect(rows.map((r) => r.gclid)).toEqual(["Cj0KCQ_before_tag_1"]);
  });

  it("one row per click, the earliest lead; never before the click; skips bad ids and clicks over 90 days old", () => {
    const rows = uploadRows(
      [
        { gclid: "Cj0KCQ_same_click_1", clickAt: at("2026-11-06T10:00:00Z"), leadAt: at("2026-11-06T10:30:00Z") },
        { gclid: "Cj0KCQ_same_click_1", clickAt: at("2026-11-06T10:00:00Z"), leadAt: at("2026-11-06T10:10:00Z") },
        // Logged in the same second as the click: moved a minute after it.
        { gclid: "Cj0KCQ_same_second_2", clickAt: at("2026-11-06T11:00:00Z"), leadAt: at("2026-11-06T11:00:00Z") },
        { gclid: "bad id!", clickAt: null, leadAt: at("2026-11-06T11:00:00Z") },
        { gclid: "Cj0KCQ_too_old_click", clickAt: at("2026-07-01T00:00:00Z"), leadAt: at("2026-07-01T00:05:00Z") },
      ],
      NOW,
    );
    expect(rows).toEqual([
      { gclid: "Cj0KCQ_same_click_1", at: at("2026-11-06T10:10:00Z") },
      { gclid: "Cj0KCQ_same_second_2", at: at("2026-11-06T11:01:00Z") },
    ]);
  });

  it("writes a Data Manager file: header row first, India time with its offset", () => {
    const csv = googleAdsClicksCsv([{ gclid: "Cj0KCQ_before_tag_1", at: at("2026-11-05T08:04:00Z") }]);
    expect(csv.split("\n")).toEqual([
      "Google Click ID,Conversion Time,Conversion Value,Conversion Currency",
      "Cj0KCQ_before_tag_1,2026-11-05 13:34:00+05:30,100,INR",
    ]);
  });
});
