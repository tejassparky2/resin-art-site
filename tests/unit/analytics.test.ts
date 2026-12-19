import { describe, expect, it } from "vitest";
import { browserName, deviceType, isBotUserAgent, osName } from "@/lib/analytics-ua";

const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Mobile Safari/537.36";
const IPHONE_IG = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0";
const WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Safari/537.36";

describe("analytics user-agent helpers", () => {
  it("classifies devices, browsers and OS", () => {
    expect(deviceType(ANDROID)).toBe("mobile");
    expect(osName(ANDROID)).toBe("Android");
    expect(browserName(ANDROID)).toBe("Chrome");
    expect(deviceType(IPHONE_IG)).toBe("mobile");
    expect(browserName(IPHONE_IG)).toBe("Instagram app");
    expect(osName(IPHONE_IG)).toBe("iOS");
    expect(deviceType(WIN)).toBe("desktop");
    expect(osName(WIN)).toBe("Windows");
  });

  it("drops bots, headless browsers and tools", () => {
    expect(isBotUserAgent("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)")).toBe(true);
    expect(isBotUserAgent("Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2)")).toBe(true);
    expect(isBotUserAgent(WIN.replace("Chrome/", "HeadlessChrome/"))).toBe(true);
    expect(isBotUserAgent("curl/8.4.0")).toBe(true);
    expect(isBotUserAgent("")).toBe(true);
    expect(isBotUserAgent(ANDROID)).toBe(false);
    expect(isBotUserAgent(IPHONE_IG)).toBe(false);
  });

  it("drops Lighthouse / PageSpeed mobile runs (they pretend to be a moto g power), 7 Dec 2026", () => {
    const lighthouse = "Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36";
    expect(isBotUserAgent(lighthouse)).toBe(true);
    expect(isBotUserAgent("Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36")).toBe(false);
  });

  it("drops visits from Claude's own browser", () => {
    expect(isBotUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Claude/18.35363.2 Chrome/156.0.8078.129 Safari/537.36")).toBe(true);
  });
});
