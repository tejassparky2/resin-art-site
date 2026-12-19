import { describe, expect, it } from "vitest";
import { formatOwnerEvent, isBotToken } from "@/lib/alerts";
import { POLICY_DRAFTS, POLICY_PAGES, isPolicySlug, unfilledPlaceholders } from "@/lib/policies";

describe("owner alert messages", () => {
  it("formats a new order with price, base text and customer", () => {
    const text = formatOwnerEvent({
      type: "order",
      orderId: "o1",
      productName: "Couple figurine",
      sizeLabel: "Standard · 15 cm",
      priceInr: 6999,
      baseText: "Asha & Rohan",
      customerName: "Asha",
      whatsapp: "9876543210",
      paymentLink: true,
    });
    expect(text).toContain("🛒 <b>New order</b>");
    expect(text).toContain("Couple figurine · Standard · 15 cm · ₹6,999");
    expect(text).toContain("Base text: “Asha &amp; Rohan”");
    expect(text).toContain("Customer: Asha · +91 98765 43210");
    expect(text).toContain("waiting for payment");
  });

  it("escapes customer-provided text so it can't inject Telegram HTML", () => {
    const text = formatOwnerEvent({ type: "handoff", sessionId: "s1", reason: "<b>urgent</b> & now", whatsapp: null, customerName: "<i>x</i>" });
    expect(text).toContain("&lt;b&gt;urgent&lt;/b&gt; &amp; now");
    expect(text).toContain("&lt;i&gt;x&lt;/i&gt;");
    expect(text).not.toContain("<i>");
  });

  it("formats payments and quotes", () => {
    expect(formatOwnerEvent({ type: "paid", orderId: "o", productName: "Solo", sizeLabel: "Large", priceInr: 5999, whatsapp: "919876543210" })).toContain("✅ <b>Payment received</b>");
    const quote = formatOwnerEvent({ type: "order", orderId: "o", productName: "Custom 3D model", sizeLabel: "Small", priceInr: null, whatsapp: "9876543210", paymentLink: false });
    expect(quote).toContain("· quote");
    expect(quote).toContain("Confirm & collect payment on WhatsApp.");
  });

  it("validates bot tokens", () => {
    expect(isBotToken("123456789:AAEhBOweik6ad9r_QXMENQjcrGbqCr4K-Rk")).toBe(true);
    expect(isBotToken("not-a-token")).toBe(false);
    expect(isBotToken("123:short")).toBe(false);
  });
});

describe("policy pages", () => {
  it("every starter draft has placeholders, so it can't be published unedited", () => {
    for (const p of POLICY_PAGES) {
      expect(unfilledPlaceholders(POLICY_DRAFTS[p.slug]).length).toBeGreaterThan(0);
    }
  });

  it("finds unique placeholders and accepts filled text", () => {
    expect(unfilledPlaceholders("From [[city]] to [[city]] in [[days]] days")).toEqual(["[[city]]", "[[days]]"]);
    expect(unfilledPlaceholders("From Pune in 3 days")).toEqual([]);
  });

  it("only knows the three policy slugs", () => {
    expect(isPolicySlug("terms")).toBe(true);
    expect(isPolicySlug("shipping-policy")).toBe(true);
    expect(isPolicySlug("admin")).toBe(false);
  });
});
