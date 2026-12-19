import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { figureTouchesEdges } from "@/lib/ai/crop-check";

/** A white 400×600 canvas with a dark "figure" rectangle. */
const canvas = (figure: { left: number; top: number; width: number; height: number }) =>
  sharp({ create: { width: 400, height: 600, channels: 3, background: "#ffffff" } })
    .composite([{ input: { create: { ...figure, channels: 3, background: "#2a2b30" } }, left: figure.left, top: figure.top }])
    .png()
    .toBuffer();

describe("cut-off figure check (free, no AI)", () => {
  it("passes a whole figure with white space around it", async () => {
    expect((await figureTouchesEdges(await canvas({ left: 120, top: 40, width: 160, height: 500 }))).cut).toBe(false);
  });
  it("flags a figure that runs off the bottom (no feet)", async () => {
    expect((await figureTouchesEdges(await canvas({ left: 100, top: 80, width: 200, height: 520 }))).cut).toBe(true);
  });
  it("flags a figure cut off at the side", async () => {
    expect((await figureTouchesEdges(await canvas({ left: 0, top: 50, width: 180, height: 450 }))).cut).toBe(true);
  });
  it("ignores a faint shadow line near the bottom", async () => {
    const img = await sharp({ create: { width: 400, height: 600, channels: 3, background: "#ffffff" } })
      .composite([{ input: { create: { width: 160, height: 4, channels: 3, background: "#f0f0f0" } }, left: 120, top: 596 }])
      .png()
      .toBuffer();
    expect((await figureTouchesEdges(img)).cut).toBe(false);
  });
});
