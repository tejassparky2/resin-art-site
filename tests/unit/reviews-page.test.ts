import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { META_DESCRIPTION_MAX } from "@/lib/meta-text";
import { POLICY_DRAFTS } from "@/lib/policies";
import { DAMAGE_TOPIC, policyLinesAbout, reviewsDescription, reviewsSummary, reviewsTitle } from "@/lib/reviews-page";
import { sparkyNoindex, sparkyOldLink } from "@/lib/theme";

/** /reviews (plan B7, Dec 2026): real reviews only, a live count, and an honest page when the table is empty. */

// A throwaway embedded Postgres for this file only: a brand-new, empty reviews table.
const dir = mkdtempSync(path.join(tmpdir(), "y3d-reviews-"));
process.env.PGLITE_DIR = dir;
delete process.env.DATABASE_URL;

const { createReview, listApprovedReviews, ratingSummary, setReviewStatus } = await import("@/lib/data/reviews");

afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    /* PGlite may still hold the folder on Windows */
  }
});
afterEach(() => {
  delete process.env.SITE_THEME;
});

describe("the reviews page with an empty table", () => {
  it("reads no reviews and a count of zero", async () => {
    expect(await listApprovedReviews({ limit: 500 })).toEqual([]);
    expect(await ratingSummary()).toEqual({ average: 0, count: 0 });
  }, 60_000);

  it("says plainly that there are none yet, with no number, rating or star", async () => {
    const text = reviewsSummary(await ratingSummary(), "Yours 3D India");
    expect(text).toMatch(/^No customer reviews are published here yet\./);
    expect(text.replaceAll("Yours 3D India", "")).not.toMatch(/\d/);
    expect(text).not.toMatch(/out of 5|★|average/i);
  }, 60_000);

  it("meta description claims no reviews either", async () => {
    const d = reviewsDescription(await ratingSummary(), "Yours 3D India", "Bengaluru");
    expect(d).not.toMatch(/\d+ real customer review|out of 5/);
    expect(d).toContain("Customer reviews of Yours 3D India");
    expect(d.length).toBeLessThanOrEqual(META_DESCRIPTION_MAX);
  }, 60_000);
});

describe("the reviews page with reviews in the table", () => {
  it("counts and shows approved reviews only, with the live count and average", async () => {
    const review = (id: string, rating: number) => ({ id, name: "Test customer", city: "Mysuru", rating, body: "Looks just like us.", productId: "couple-figurine" });
    await createReview(review("r1", 5));
    await createReview(review("r2", 4));
    await createReview(review("r3", 1));
    // Pending reviews are not shown and not counted.
    expect(await listApprovedReviews({ limit: 500 })).toEqual([]);
    expect((await ratingSummary()).count).toBe(0);

    await setReviewStatus("r1", "approved");
    await setReviewStatus("r2", "approved");
    await setReviewStatus("r3", "hidden");
    const shown = await listApprovedReviews({ limit: 500 });
    expect(shown.map((r) => r.id).sort()).toEqual(["r1", "r2"]);
    const totals = await ratingSummary();
    expect(totals).toEqual({ average: 4.5, count: 2 });
    expect(reviewsSummary(totals, "Yours 3D India")).toMatch(/^2 reviews from real customers of Yours 3D India, with an average of 4\.5 out of 5\./);
    expect(reviewsDescription(totals, "Yours 3D India", "Bengaluru")).toContain("Read 2 real customer reviews of Yours 3D India, average 4.5 out of 5.");
  }, 60_000);

  it("says '1 review' for one", () => {
    expect(reviewsSummary({ count: 1, average: 5 }, "Yours 3D India")).toMatch(/^1 review from real customers/);
  });
});

describe("title and policy wording", () => {
  it("uses the brand from settings in the title", () => {
    expect(reviewsTitle("Yours 3D India")).toBe("Yours 3D India Reviews: Real Customers, Real Prints");
  });

  it("'arrives damaged' repeats only lines the refund policy itself has", () => {
    const body = [
      "Every piece we make is custom-made.",
      "## Damaged items",
      "- **Damaged in transit?** Send an unboxing photo within 48 hours and we reprint it free.",
      "- No returns after delivery.",
      "1. If the wrong item arrives, message us on WhatsApp.",
    ].join("\n");
    expect(policyLinesAbout(body, DAMAGE_TOPIC)).toEqual([
      "Damaged in transit? Send an unboxing photo within 48 hours and we reprint it free.",
      "If the wrong item arrives, message us on WhatsApp.",
    ]);
  });

  it("says nothing when the policy doesn't cover damage, is unpublished, or still has placeholders", () => {
    expect(policyLinesAbout("## Refunds\n- No refunds for change of mind.", DAMAGE_TOPIC)).toEqual([]);
    expect(policyLinesAbout(undefined, DAMAGE_TOPIC)).toEqual([]);
    // The starter draft's damage line is an unfilled [[placeholder]], never a promise.
    expect(policyLinesAbout(POLICY_DRAFTS["refund-policy"], DAMAGE_TOPIC)).toEqual([]);
  });
});

describe("Sparky3D Craft Co has no /reviews page", () => {
  it("redirects it and keeps it out of its sitemap", () => {
    expect(sparkyOldLink("/reviews")).toBeNull();
    expect(sparkyNoindex("/reviews")).toBe(false);
    process.env.SITE_THEME = "sparky";
    expect(sparkyOldLink("/reviews")).toBe("/");
    expect(sparkyNoindex("/reviews")).toBe(true);
  });
});
