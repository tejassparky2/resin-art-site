import { gzipSync } from "node:zlib";
import { GET as jsonlFeed } from "../openai-products.jsonl/route";

export const dynamic = "force-dynamic";

/**
 * The same ChatGPT product feed, gzip-compressed. ChatGPT Business Hub's "hosted URL"
 * import only takes .jsonl.gz (or parquet/csv), not plain .jsonl (owner connected it 7 Dec 2026).
 */
export async function GET() {
  const plain = await jsonlFeed();
  const body = gzipSync(Buffer.from(await plain.text(), "utf8"));
  const headers = new Headers(plain.headers);
  headers.set("Content-Type", "application/gzip");
  headers.set("Content-Disposition", 'inline; filename="openai-products.jsonl.gz"');
  return new Response(new Uint8Array(body), { headers });
}
