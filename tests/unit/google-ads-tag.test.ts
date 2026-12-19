import { describe, expect, it } from "vitest";
import { adsAccountOf, adsSendToFrom, e164, isAdsSendTo } from "@/lib/google-ads-tag";

describe("studio leads straight to Google Ads (owner, 7 Nov 2026)", () => {
  it("accepts the send_to value, bare or inside a pasted snippet", () => {
    expect(adsSendToFrom("AW-123456789/AbCd-Ef_1")).toBe("AW-123456789/AbCd-Ef_1");
    expect(adsSendToFrom(`gtag('event', 'conversion', {'send_to': 'AW-123456789/AbCdEfGh', 'value': 250.0});`)).toBe("AW-123456789/AbCdEfGh");
    expect(adsSendToFrom("  AW-123456789/AbCdEfGh  ")).toBe("AW-123456789/AbCdEfGh");
  });

  it("rejects anything that isn't a Google Ads conversion", () => {
    expect(adsSendToFrom("G-6VVWG492EJ")).toBe("");
    expect(adsSendToFrom("AW-123456789")).toBe("");
    expect(adsSendToFrom("")).toBe("");
    expect(isAdsSendTo("AW-123456789/AbCdEfGh")).toBe(true);
    expect(isAdsSendTo("AW-123456789/AbCdEfGh');alert(1)//")).toBe(false);
    expect(isAdsSendTo("aw-123456789/AbCdEfGh")).toBe(false);
  });

  it("configures the Google tag with the account part", () => {
    expect(adsAccountOf("AW-123456789/AbCdEfGh")).toBe("AW-123456789");
  });

  it("formats the customer's number as +91… for enhanced conversions", () => {
    expect(e164("9812345678")).toBe("+919812345678");
    expect(e164("919812345678")).toBe("+919812345678");
    expect(e164("+91 98123 45678")).toBe("+919812345678");
    expect(e164("14155550123")).toBe("+14155550123");
    expect(e164("12345")).toBeNull();
    expect(e164(null)).toBeNull();
  });
});
