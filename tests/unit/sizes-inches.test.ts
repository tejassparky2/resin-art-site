import { describe, expect, it } from "vitest";
import { withInches } from "@/lib/utils";

/** Owner, 2 Dec 2026: "add cm and inches both". */
describe("withInches", () => {
  it("adds inches after each cm size", () => {
    expect(withInches("Small · 13 cm")).toBe("Small · 13 cm (5.1 in)");
    expect(withInches("Standard · 15 cm")).toBe("Standard · 15 cm (5.9 in)");
    expect(withInches("Large · 18 cm")).toBe("Large · 18 cm (7.1 in)");
    expect(withInches("13cm")).toBe("13cm (5.1 in)");
  });

  it("leaves labels without cm, or already in inches, alone", () => {
    expect(withInches("Small")).toBe("Small");
    expect(withInches("Small · 6 in")).toBe("Small · 6 in");
    expect(withInches('Medium · 8"')).toBe('Medium · 8"');
  });
});
