/**
 * Small, dependency-free user-agent helpers for the admin analytics:
 * device type, browser, OS, and a bot check. Good enough for a shop
 * dashboard; not a full UA parser.
 */

// "moto g power (2022)" is the phone Lighthouse / PageSpeed pretend to be; real Chrome on Android sends "Android 10; K", never the model.
// "WhatsApp/2.23…" alone is WhatsApp fetching a link preview from the SENDER's phone; its in-app browser sends a normal Mozilla string.
const BOT = /^WhatsApp\/|bot|crawl|spider|slurp|preview|facebookexternalhit|meta-externalagent|headless|lighthouse|pagespeed|gtmetrix|pingdom|uptime|monitor|curl|wget|python|httpclient|axios|node-fetch|go-http|okhttp|java\/|semrush|ahrefs|mj12|dotbot|petal|yandex|baidu|bytespider|gptbot|chatgpt-user|oai-searchbot|perplexity|claude|cohere|diffbot|phantomjs|selenium|puppeteer|playwright|moto g power \(2022\)/i;

export function isBotUserAgent(ua: string | null | undefined): boolean {
  if (!ua || ua.length < 20) return true;
  return BOT.test(ua);
}

export function deviceType(ua: string): "mobile" | "tablet" | "desktop" {
  if (/iPad|Tablet|PlayBook|Silk|Android(?!.*Mobile)/i.test(ua)) return "tablet";
  if (/Mobi|iPhone|iPod|Android|IEMobile|Opera Mini/i.test(ua)) return "mobile";
  return "desktop";
}

export function browserName(ua: string): string {
  if (/Instagram/.test(ua)) return "Instagram app";
  if (/FBAN|FBAV|FB_IAB/.test(ua)) return "Facebook app";
  if (/WhatsApp/i.test(ua)) return "WhatsApp";
  if (/SamsungBrowser/.test(ua)) return "Samsung Internet";
  if (/Edg\//.test(ua)) return "Edge";
  if (/OPR\/|Opera/.test(ua)) return "Opera";
  if (/Firefox|FxiOS/.test(ua)) return "Firefox";
  if (/CriOS|Chrome\//.test(ua)) return "Chrome";
  if (/Safari\//.test(ua)) return "Safari";
  return "Other";
}

export function osName(ua: string): string {
  if (/Android/.test(ua)) return "Android";
  if (/iPhone|iPad|iPod/.test(ua)) return "iOS";
  if (/Windows/.test(ua)) return "Windows";
  if (/Mac OS X|Macintosh/.test(ua)) return "macOS";
  if (/CrOS/.test(ua)) return "ChromeOS";
  if (/Linux/.test(ua)) return "Linux";
  return "Other";
}
