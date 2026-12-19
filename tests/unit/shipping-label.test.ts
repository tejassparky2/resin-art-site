import { describe, expect, it } from "vitest";
import { shippingLabel } from "@/lib/shipping-label";

const base = { name: "Asha Rao", phone: "", email: "asha@example.com", line1: "12 MG Road", line2: "Flat 4B", city: "Pune", state: "Maharashtra", pincode: "411001", notes: "" };

describe("shippingLabel (Copy address on admin orders)", () => {
  it("name, 10-digit number and address on separate lines; the order's WhatsApp when no phone was typed", () => {
    expect(shippingLabel(base, "919876543210")).toBe("Asha Rao\n9876543210\n12 MG Road, Flat 4B\nPune, Maharashtra - 411001");
  });
  it("prefers the phone typed at checkout and skips empty parts", () => {
    expect(shippingLabel({ ...base, phone: "+91 98765 11111", line2: "", state: "" }, "919876543210")).toBe("Asha Rao\n9876511111\n12 MG Road\nPune - 411001");
  });
});
