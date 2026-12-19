import { describe, expect, it } from "vitest";
import { buildImportRows, type LogHit } from "@/lib/analytics-import";

const UA = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Mobile Safari/537.36";
const T0 = 1_793_000_000;
const hit = (over: Partial<LogHit>): LogHit => ({ t: T0, k: "visitorA", ua: UA, p: "/", q: "", r: "", c: "IN", e: "page", pid: null, ...over });
let i = 0;
const rows = buildImportRows(
  [
    hit({ q: "utm_source=chatgpt.com" }),
    hit({ t: T0 + 60, p: "/products/couple-figurine", pid: "couple-figurine", r: "https://yours3dindia.com/" }),
    hit({ t: T0 + 90, e: "cart", p: "/api/cart", pid: "couple-figurine" }),
    hit({ t: T0 + 120, e: "checkout", p: "/api/checkout" }),
    // same visitor, 2 hours later, from Google
    hit({ t: T0 + 7200, p: "/gifts/anniversary", r: "https://www.google.com/" }),
    // another visitor, direct
    hit({ k: "visitorB", t: T0 + 10, p: "/corporate-gifts", ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36" }),
  ],
  "https://yours3dindia.com",
  () => String(++i),
);

describe("importing past visits from server logs", () => {
  it("splits sessions after 30 minutes and labels each session's source", () => {
    const sessions = new Map<string, string>();
    for (const r of rows) sessions.set(r.sessionId, r.source);
    expect([...sessions.values()].sort()).toEqual(["ChatGPT", "Direct", "Google"]);
  });

  it("creates page views, product views, add-to-cart and checkout events", () => {
    const names = rows.filter((r) => r.visitorId === "bf-visitorA").map((r) => r.name);
    expect(names).toEqual(["page_view", "page_view", "view_item", "add_to_cart", "begin_checkout", "page_view"]);
    expect(rows.find((r) => r.name === "add_to_cart")?.productId).toBe("couple-figurine");
  });

  it("marks only the visitor's first session as new, and keeps device and country", () => {
    const a = rows.filter((r) => r.visitorId === "bf-visitorA");
    expect(a[0].newVisitor).toBe(true);
    expect(a[a.length - 1].newVisitor).toBe(false);
    expect(a[0].device).toBe("mobile");
    expect(a[0].country).toBe("IN");
    expect(rows.find((r) => r.visitorId === "bf-visitorB")?.device).toBe("desktop");
    expect(rows.every((r) => r.id.startsWith("bf-"))).toBe(true);
  });
});
