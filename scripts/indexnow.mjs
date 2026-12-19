// Tell Bing (which powers ChatGPT search) and other IndexNow engines that
// pages changed, instead of waiting for the next crawl.
//   node scripts/indexnow.mjs https://yours3dindia.com
// The key file (public/<key>.txt) is public by design — it proves we own the site.
import { readdirSync, readFileSync } from "node:fs";

const site = (process.argv[2] || process.env.SITE_URL || "").replace(/\/+$/, "");
if (!site) throw new Error("Pass the site URL, e.g. node scripts/indexnow.mjs https://yours3dindia.com");
const keyFile = readdirSync("public").find((f) => /^[0-9a-f]{32}\.txt$/.test(f));
if (!keyFile) throw new Error("No IndexNow key file in public/");
const key = readFileSync(`public/${keyFile}`, "utf8").trim();

const xml = await (await fetch(`${site}/sitemap.xml`)).text();
const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).filter((u) => u.startsWith(site));
const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: new URL(site).host, key, keyLocation: `${site}/${keyFile}`, urlList: urls }),
});
console.log(`IndexNow: submitted ${urls.length} URLs → HTTP ${res.status}`);
