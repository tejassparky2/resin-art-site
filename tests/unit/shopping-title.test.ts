import { afterEach, describe, expect, it } from "vitest";
import { shoppingTitle } from "@/lib/shopping-title";

afterEach(() => {
  delete process.env.SITE_THEME;
});

describe("Google Shopping titles start with the search words (owner, 11 Nov 2026)", () => {
  it("solo, couple, family, pet, keychain, piggy bank and devotional products on Yours3D", () => {
    expect(shoppingTitle({ id: "solo-figurine", name: "Solo figurine" }, "Small · 13 cm", 3)).toBe("Custom 3D Miniature from Your Photo – Solo Figurine, Small 13 cm");
    expect(shoppingTitle({ id: "couple-figurine", name: "Couple figurine" }, "Standard · 15 cm", 3)).toBe("Couple 3D Miniature from Your Photo – Custom Couple Figurine, Standard 15 cm");
    expect(shoppingTitle({ id: "family-figurine", name: "Family figurine" }, "Small · 13 cm", 3)).toBe("Family 3D Miniature from Your Photo – Custom Family Figurine, Small 13 cm");
    expect(shoppingTitle({ id: "pet-figurine", name: "Pet figurine" }, "Small · 13 cm", 3)).toBe("Pet 3D Miniature from Your Photo – Custom Dog & Cat Figurine, Small 13 cm");
    expect(shoppingTitle({ id: "custom-keychains", name: "Custom Keychains" }, "Small", 1)).toBe("Custom 2.5D Keychain from Your Photo");
    expect(shoppingTitle({ id: "piggy-bank", name: "Name Piggy Bank" }, "Small", 1)).toBe("Custom 3D Printed Name Piggy Bank – Personalised Money Box for Kids");
    expect(shoppingTitle({ id: "religious-models", name: "Religious Models" }, "Large", 3)).toBe("Custom 3D Printed Religious Models – Multi-Colour Idol & Murti, Large");
    expect(shoppingTitle({ id: "x", name: "A".repeat(200) }, "Small", 1).length).toBe(150);
  });

  it("leaves Sparky3D Craft Co shopping titles unchanged", () => {
    process.env.SITE_THEME = "sparky";
    expect(shoppingTitle({ id: "religious-models", name: "Religious Models" }, "Large", 3)).toBe("Custom 3D Miniature from Your Photo – Religious Models, Large");
  });
});
