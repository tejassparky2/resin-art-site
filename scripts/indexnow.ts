/**
 * Submit the pages that changed in a deploy to IndexNow (Bing; Bing's index
 * also feeds ChatGPT search and Copilot). Run it by hand AFTER the deploy is
 * live, never before: the engines fetch the pages straight away.
 *
 *   npx tsx scripts/indexnow.ts https://yours3dindia.com /cake-topper /reviews
 *   npx tsx scripts/indexnow.ts https://yours3dindia.com --file scripts/indexnow-urls.txt
 *   npx tsx scripts/indexnow.ts https://yours3dindia.com --file scripts/indexnow-urls.txt --dry-run
 *
 * URLs may be paths or full URLs on that site; a file has one per line
 * (blank lines and # comments are skipped). The key is read from the key
 * file in public/ (public/<key>.txt), which the site serves at its root.
 * For the whole sitemap, use scripts/indexnow.mjs instead.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { INDEXNOW_ENDPOINT, INDEXNOW_KEY_FILE, indexNowPayload } from "../lib/indexnow";

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const fileAt = args.indexOf("--file");
  const file = fileAt >= 0 ? args[fileAt + 1] : undefined;
  if (fileAt >= 0 && !file) throw new Error("--file needs a path");
  const rest = args.filter((a, i) => a !== "--dry-run" && i !== fileAt && (fileAt < 0 || i !== fileAt + 1));
  const site = rest[0] || process.env.SITE_URL || "";
  if (!site) throw new Error("Pass the site URL first, e.g. npx tsx scripts/indexnow.ts https://yours3dindia.com /cake-topper");
  const entries = [...rest.slice(1), ...(file ? readFileSync(file, "utf8").split(/\r?\n/) : [])];

  const publicDir = path.join(process.cwd(), "public");
  const keyFile = readdirSync(publicDir).find((f) => INDEXNOW_KEY_FILE.test(f));
  if (!keyFile) throw new Error("No IndexNow key file in public/ (a 32-hex-character name ending in .txt)");
  const key = readFileSync(path.join(publicDir, keyFile), "utf8").trim();
  if (`${key}.txt` !== keyFile) throw new Error(`public/${keyFile} must contain its own name without .txt`);

  const payload = indexNowPayload(site, key, entries);
  if (!payload.urlList.length) throw new Error("No URLs given. Pass paths after the site URL, or --file <list>.");
  console.log(`IndexNow: ${payload.urlList.length} URL(s) for ${payload.host}`);
  for (const u of payload.urlList) console.log(`  ${u}`);
  if (dryRun) {
    console.log("Dry run: nothing was sent.");
    return;
  }

  // The key file must be reachable, or IndexNow rejects the batch.
  const check = await fetch(payload.keyLocation);
  if (!check.ok || (await check.text()).trim() !== key) throw new Error(`Key file not served correctly at ${payload.keyLocation} (HTTP ${check.status})`);

  const res = await fetch(INDEXNOW_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(payload),
  });
  // 200 = accepted, 202 = accepted, key check pending. Anything else is a failure.
  console.log(`IndexNow answered HTTP ${res.status}${res.ok ? "" : `: ${(await res.text()).slice(0, 300)}`}`);
  if (!res.ok) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
