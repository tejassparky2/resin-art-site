import { describe, expect, it } from "vitest";
import { cityFromHeaders, cleanCity, decodeAttribution, describeSource, encodeAttribution, fixUtf8, landingPage, withAdTouch, withCity, type Attribution } from "@/lib/attribution";

const headers = (city?: string) => new Headers(city === undefined ? {} : { "cf-ipcity": city });

describe("customer cities (owner, 5 Nov 2026)", () => {
  it("reads Cloudflare's city header and spells each city one way", () => {
    expect(cityFromHeaders(headers("Bengaluru"))).toBe("Bengaluru");
    expect(cityFromHeaders(headers("New%20Delhi"))).toBe("Delhi");
    expect(cityFromHeaders(headers("Navi%20Mumbai"))).toBe("Navi Mumbai");
    expect(cityFromHeaders(headers("%E0%A4"))).toBe("%E0%A4"); // broken encoding: kept as is, no crash
    expect(cityFromHeaders(headers(""))).toBeUndefined();
    expect(cityFromHeaders(headers())).toBeUndefined();
    expect(cleanCity(" bangalore ")).toBe("Bengaluru");
    expect(cleanCity("GURGAON")).toBe("Gurugram");
    expect(cleanCity("navi  mumbai")).toBe("Navi Mumbai");
    expect(cleanCity("")).toBeNull();
  });

  it("keeps the first city with the source, survives the cookie, and shows in Telegram's From line", () => {
    const a: Attribution = { source: "Google", medium: "search", landing: "/", at: "2026-11-05T04:00:00.000Z" };
    const withPune = withCity(a, "Pune");
    expect(withCity(withPune, "Mumbai").city).toBe("Pune");
    expect(withCity(a, undefined)).toBe(a);
    expect(decodeAttribution(encodeAttribution(withPune))?.city).toBe("Pune");
    expect(describeSource(withPune)).toBe("Google · free search · Pune");
    const ad = { ...withPune, ad: { source: "Google Ads", landing: "/studio", at: a.at, term: "3d figurine" } };
    expect(describeSource(ad)).toBe("Google Ads (paid ad) · “3d figurine” · Pune");
    expect(describeSource(a)).toBe("Google · free search");
  });

  it("reads Cloudflare's raw UTF-8 city names (seen live: PallÄvaram)", () => {
    const raw = "PallÄvaram"; // "Pallāvaram" as UTF-8 bytes read one byte per character
    expect(fixUtf8(raw)).toBe("Pallāvaram");
    expect(cleanCity(raw)).toBe("Pallavaram");
    expect(cityFromHeaders(headers(raw))).toBe("Pallavaram");
    expect(fixUtf8("Bengaluru")).toBe("Bengaluru");
    expect(fixUtf8("Pallāvaram")).toBe("Pallāvaram"); // already right: untouched
    expect(fixUtf8("café")).toBe("café"); // not valid UTF-8 bytes: untouched
  });
});

describe("Google Ads click on /studio (owner, 5 Nov 2026: ad visits showed 0)", () => {
  it("the design chat address counts as /studio", () => {
    expect(landingPage("/s/4fdcb721-c08a-4d02-842e-a964191fdd1c?gclid=x")).toBe("/studio");
    expect(landingPage("/products/couple-figurine?utm_source=google")).toBe("/products/couple-figurine");
    expect(landingPage("")).toBe("/");
  });

  it("the hop /studio → /s/<id> with the same click doesn't replace the ad's landing page", () => {
    const at = "2026-11-05T06:00:00.000Z";
    const first: Attribution = { source: "Google Ads", medium: "ad", landing: "/studio?gclid=abc", at, clickId: { type: "gclid", value: "abcdefghij" } };
    const hop: Attribution = { ...first, landing: "/s/4fdcb721-c08a-4d02-842e-a964191fdd1c?gclid=abc", at: "2026-11-05T06:00:01.000Z" };
    expect(withAdTouch(first, hop)).toBe(first);
    const later = { ...hop, clickId: { type: "gclid" as const, value: "zzzzzzzzzz" } };
    expect(withAdTouch(first, later).ad?.landing).toBe(hop.landing); // a new click is recorded
    const meta: Attribution = { source: "Facebook", medium: "ad", landing: "/studio?utm_medium=ad", at, campaign: "c" };
    expect(withAdTouch(meta, { ...meta, landing: "/s/x?utm_medium=ad", at: "2026-11-05T06:00:30.000Z" })).toBe(meta);
    expect(withAdTouch(meta, { ...meta, at: "2026-11-05T07:00:00.000Z" }).ad?.at).toBe("2026-11-05T07:00:00.000Z");
  });
});
