import { describe, expect, it } from "vitest";
import { HTML_LIMITED_BOTS } from "@/lib/html-limited-bots";
import config from "../../next.config";

describe("htmlLimitedBots (SEO plan C1)", () => {
  it("is what next.config uses", () => {
    expect(config.htmlLimitedBots).toBe(HTML_LIMITED_BOTS);
  });
  it.each([
    "Mozilla/5.0 (compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot)",
    "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot",
    "Mozilla/5.0 (compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)",
    "Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)",
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
    "WhatsApp/2.23.20.0",
  ])("serves head metadata to %s", (ua) => {
    expect(HTML_LIMITED_BOTS.test(ua)).toBe(true);
  });
  it.each([
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36",
  ])("keeps streaming metadata for customers: %s", (ua) => {
    expect(HTML_LIMITED_BOTS.test(ua)).toBe(false);
  });
});
