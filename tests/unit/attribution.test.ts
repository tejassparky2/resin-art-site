import { describe, expect, it } from "vitest";
import { adChannel, adOf, classifyVisit, decodeAttribution, encodeAttribution, hasAdParams, withAdTouch, withRecentSource } from "@/lib/attribution";

const own = "yours3dindia.com";
const visit = (path: string, referer: string | null = null, userAgent: string | null = "Mozilla/5.0") =>
  classifyVisit({ url: `https://${own}${path}`, referer, userAgent, ownHost: own });

describe("classifyVisit", () => {
  it("a return from the payment page is not a traffic source (owner, 15 Dec 2026)", () => {
    const back = visit("/order/e95e191b-81fe-439f-8af6-0931855857ad", "https://api.cashfree.com/pg/view/sessions/checkout");
    expect(back).toMatchObject({ source: "Direct", medium: "direct" });
    expect(back.referrer).toBeUndefined();
    expect(visit("/order/x", "https://api.razorpay.com/")).toMatchObject({ source: "Direct" });
    expect(visit("/", "https://www.paypal.com/")).toMatchObject({ source: "Direct" });
    expect(visit("/", "https://notcashfree.com.example.org/")).toMatchObject({ medium: "referral" });
  });

  it("credits ChatGPT links (utm_source=chatgpt.com) even without a referrer", () => {
    const a = visit("/refund-policy?utm_source=chatgpt.com");
    expect(a).toMatchObject({ source: "ChatGPT", medium: "ai", landing: "/refund-policy?utm_source=chatgpt.com" });
  });

  it("recognises search engines and AI assistants by referrer", () => {
    expect(visit("/", "https://www.google.com/")).toMatchObject({ source: "Google", medium: "search", referrer: "google.com" });
    expect(visit("/", "https://www.google.co.in/")).toMatchObject({ source: "Google" });
    expect(visit("/", "https://www.perplexity.ai/search?q=x")).toMatchObject({ source: "Perplexity", medium: "ai" });
    expect(visit("/", "https://chatgpt.com/")).toMatchObject({ source: "ChatGPT" });
  });

  it("tells Instagram and Facebook apart, including in-app browsers", () => {
    expect(visit("/?fbclid=abc", null, "Mozilla/5.0 Instagram 300.0")).toMatchObject({ source: "Instagram" });
    expect(visit("/?fbclid=abc", null, "Mozilla/5.0 [FBAN/FBIOS;FBAV/400.0]")).toMatchObject({ source: "Facebook" });
    expect(visit("/", null, "Mozilla/5.0 Instagram 300.0")).toMatchObject({ source: "Instagram", medium: "social" });
    expect(visit("/", "https://l.instagram.com/")).toMatchObject({ source: "Instagram" });
  });

  it("marks Google Ads clicks and keeps the campaign", () => {
    expect(visit("/?gclid=x&utm_campaign=diwali")).toMatchObject({ source: "Google Ads", medium: "ad", campaign: "diwali" });
    expect(visit("/?utm_source=ig&utm_medium=paid&utm_campaign=reel1")).toMatchObject({ source: "Instagram", medium: "ad", campaign: "reel1" });
    // Final URL suffix: utm_source=google&utm_medium=cpc&utm_term={keyword}, alongside the gclid.
    expect(visit("/products?utm_source=google&utm_medium=cpc&utm_campaign=search&utm_term=couple%203d%20miniature&gclid=x")).toMatchObject({
      source: "Google Ads",
      medium: "ad",
      campaign: "search",
      term: "couple 3d miniature",
    });
    expect(visit("/?utm_source=facebook&utm_medium=ad&utm_campaign=prospecting")).toMatchObject({ source: "Facebook", medium: "ad" });
    expect(visit("/?utm_source=newsletter&utm_medium=email")).toMatchObject({ medium: "email" });
  });

  it("treats no referrer, or our own site as referrer, as Direct", () => {
    expect(visit("/")).toMatchObject({ source: "Direct", medium: "direct" });
    expect(visit("/studio", `https://${own}/`)).toMatchObject({ source: "Direct" });
    expect(visit("/", "https://somebl0g.in/post")).toMatchObject({ source: "somebl0g.in", medium: "referral" });
  });
});

describe("withRecentSource", () => {
  const t0 = 1_800_000_000_000;
  it("keeps a recent known source when the same connection comes back as Direct", () => {
    const google = visit("/", "https://www.google.com/");
    expect(withRecentSource("203.0.113.7", google, t0)).toEqual(google);
    expect(withRecentSource("203.0.113.7", visit("/products/solo-figurine"), t0 + 4 * 60_000)).toEqual(google);
  });

  it("forgets after an hour, and never crosses connections", () => {
    const chatgpt = visit("/?utm_source=chatgpt.com");
    withRecentSource("203.0.113.8", chatgpt, t0);
    expect(withRecentSource("203.0.113.8", visit("/"), t0 + 61 * 60_000).source).toBe("Direct");
    expect(withRecentSource("203.0.113.9", visit("/"), t0 + 60_000).source).toBe("Direct");
    expect(withRecentSource(null, visit("/"), t0).source).toBe("Direct");
  });

  it("a new known source replaces the remembered one", () => {
    withRecentSource("203.0.113.10", visit("/", "https://www.google.com/"), t0);
    withRecentSource("203.0.113.10", visit("/?utm_source=chatgpt.com"), t0 + 60_000);
    expect(withRecentSource("203.0.113.10", visit("/"), t0 + 120_000).source).toBe("ChatGPT");
  });
});

describe("attribution cookie", () => {
  it("round-trips and rejects junk", () => {
    const a = visit("/?utm_source=chatgpt.com");
    expect(decodeAttribution(encodeAttribution(a))).toEqual(a);
    expect(decodeAttribution(encodeURIComponent(encodeAttribution(a)))).toEqual(a);
    expect(decodeAttribution(encodeAttribution(visit("/gifts/for%20parents?utm_source=chatgpt.com")))?.landing).toBe("/gifts/for%20parents?utm_source=chatgpt.com");
    expect(decodeAttribution("not-json")).toBeNull();
    expect(decodeAttribution(encodeURIComponent(JSON.stringify({ source: 5 })))).toBeNull();
    expect(decodeAttribution(undefined)).toBeNull();
  });
});

describe("ad clicks", () => {
  it("a later ad click is kept next to the first source, not instead of it", () => {
    const chatgpt = visit("/?utm_source=chatgpt.com");
    const ad = visit("/products?gclid=abc&utm_term=3d%20miniature%20from%20photo");
    const merged = withAdTouch(chatgpt, ad);
    expect(merged.source).toBe("ChatGPT");
    expect(merged.ad).toMatchObject({ source: "Google Ads", term: "3d miniature from photo", landing: "/products?gclid=abc&utm_term=3d%20miniature%20from%20photo" });
    // Survives the cookie round trip.
    expect(decodeAttribution(encodeAttribution(merged))?.ad).toEqual(merged.ad);
    // Non-ad visits change nothing.
    expect(withAdTouch(chatgpt, visit("/", "https://www.google.com/"))).toEqual(chatgpt);
  });

  it("adOf: the remembered click, or the visit itself when it was an ad", () => {
    expect(adOf(visit("/?gclid=x"))).toMatchObject({ source: "Google Ads" });
    expect(adOf(visit("/", "https://www.google.com/"))).toBeNull();
    expect(adOf(null)).toBeNull();
  });

  it("knows ad links and channels", () => {
    expect(hasAdParams(new URLSearchParams("gclid=1"))).toBe(true);
    expect(hasAdParams(new URLSearchParams("utm_source=facebook&utm_medium=paid_social"))).toBe(true);
    expect(hasAdParams(new URLSearchParams("utm_source=chatgpt.com"))).toBe(false);
    expect(adChannel("Google Ads")).toBe("Google");
    expect(adChannel("Instagram")).toBe("Meta");
    expect(adChannel("Facebook")).toBe("Meta");
  });
});

describe("Google click ID (for uploading WhatsApp-closed sales back to Google Ads)", () => {
  it("is kept whole on the visit and on the ad touch, and survives the cookie", () => {
    const gclid = "Cj0KCQiA_e2e_" + "x".repeat(120);
    const v = visit(`/studio?utm_source=google&utm_medium=cpc&utm_term=3d%20miniature&gclid=${gclid}`);
    expect(v.clickId).toEqual({ type: "gclid", value: gclid });
    const merged = withAdTouch(null, v);
    expect(adOf(merged)?.clickId).toEqual({ type: "gclid", value: gclid });
    expect(decodeAttribution(encodeAttribution(merged))?.ad?.clickId?.value).toBe(gclid);
  });

  it("ignores junk values and keeps iOS gbraid", () => {
    expect(visit("/?gclid=<script>").clickId).toBeUndefined();
    expect(visit("/?gbraid=0AAAAApAbCdEfGhIj").clickId).toEqual({ type: "gbraid", value: "0AAAAApAbCdEfGhIj" });
    expect(decodeAttribution(JSON.stringify({ source: "x", medium: "ad", landing: "/", at: "", clickId: { type: "evil", value: "1234567890" } }))?.clickId).toBeUndefined();
  });
});
