import { describe, expect, it } from "vitest";
import { startLineFor } from "@/lib/start-line";

// Owner (15 Dec 2026): text must come before the image, so the customer knows the studio is working.
describe("start line before an image tool", () => {
  it("shows a line when the AI called the image tool before writing anything", () => {
    const parts = [{ type: "step-start" }, { type: "reasoning" }, { type: "tool-makePrintReady" }, { type: "step-start" }, { type: "text", text: "Done!" }];
    expect(startLineFor(parts, 2)).toMatch(/print-ready now/);
  });
  it("shows nothing when the AI already wrote first", () => {
    const parts = [{ type: "text", text: "Making two looks now, 1–2 minutes." }, { type: "tool-createFigurinePreviews" }];
    expect(startLineFor(parts, 1)).toBeNull();
  });
  it("only before the first image tool, never for other parts", () => {
    const parts = [{ type: "tool-quickEdit" }, { type: "tool-quickEdit" }, { type: "tool-showOrderCard" }];
    expect(startLineFor(parts, 0)).toMatch(/few seconds/);
    expect(startLineFor(parts, 1)).toBeNull();
    expect(startLineFor(parts, 2)).toBeNull();
  });
  it("an empty text part doesn't count as writing first", () => {
    expect(startLineFor([{ type: "text", text: "  " }, { type: "tool-createFigurinePreviews" }], 1)).toMatch(/two looks/);
  });
});
