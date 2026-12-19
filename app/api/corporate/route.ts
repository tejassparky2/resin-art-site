import { notifyOwner } from "@/lib/alerts";
import { createCorporateEnquiry } from "@/lib/data/corporate";
import { log } from "@/lib/log";
import { metaRequestContext, sendMetaEvent } from "@/lib/meta";
import { siteOrigin } from "@/lib/site-url";
import { getOwnerId } from "@/lib/owner";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { normalizePhone } from "@/lib/utils";
import { BULK_PAGE_PATHS } from "@/lib/bulk-pages";

/** Pages the enquiry form sits on; anything else counts as /corporate-gifts. */
const FORM_PAGES = new Set<string>(["/corporate-gifts", ...BULK_PAGE_PATHS]);

/**
 * Corporate / bulk enquiry from /corporate-gifts and the bulk pages (return
 * gifts, bulk miniatures, award mementos). Saved for the admin and sent to the
 * owner's phone; the customer is then handed a WhatsApp link so the quote
 * conversation starts in the free reply window. The company is optional
 * (return-gift buyers have none); the page it came from is added to the
 * message text, so no new database column is needed.
 */
export async function POST(req: Request) {
  const ip = clientIp(req);
  const limited = await rateLimit(`corporate:${ip}`, 5, 60 * 60);
  if (!limited.ok) return Response.json({ error: "Thanks! We've received your enquiries — please try again later or message us on WhatsApp." }, { status: 429 });

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return Response.json({ error: "Invalid request" }, { status: 400 });
  const field = (k: string, max: number) => String(body[k] ?? "").trim().slice(0, max);
  if (field("website", 100)) return Response.json({ ok: true }); // bots fill the hidden field

  const company = field("company", 120);
  const name = field("name", 60);
  const phone = normalizePhone(field("phone", 30));
  const email = field("email", 120);
  const kind = field("kind", 200);
  const qtyRaw = Number(field("quantity", 8));
  const quantity = Number.isInteger(qtyRaw) && qtyRaw > 0 ? Math.min(qtyRaw, 100000) : null;
  const needByRaw = field("needBy", 10);
  const needBy = /^\d{4}-\d{2}-\d{2}$/.test(needByRaw) ? needByRaw : null;
  const pageRaw = field("page", 80);
  const page = FORM_PAGES.has(pageRaw) ? pageRaw : "/corporate-gifts";
  const text = field("message", 2000);
  const message = page === "/corporate-gifts" ? text : `${text}${text ? "\n" : ""}(Sent from ${page})`;

  if (company.length === 1) return Response.json({ error: "Please write the full company, team or event name." }, { status: 400 });
  if (name.length < 2) return Response.json({ error: "Please add your name." }, { status: 400 });
  if (!phone) return Response.json({ error: "Please add a WhatsApp number we can reply to." }, { status: 400 });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return Response.json({ error: "That email address doesn't look right." }, { status: 400 });
  if (!quantity) return Response.json({ error: "Roughly how many pieces? A rough number is fine." }, { status: 400 });

  const id = crypto.randomUUID();
  try {
    await createCorporateEnquiry({ id, company, name, phone, email, kind, quantity, needBy, message, ownerId: await getOwnerId().catch(() => null), ip });
  } catch (err) {
    log("error", "corporate_enquiry_failed", { err: String(err) });
    return Response.json({ error: "Something went wrong saving your enquiry. Please message us on WhatsApp instead." }, { status: 500 });
  }
  void notifyOwner({ type: "corporate", company, name, phone, kind, quantity, needBy, message });
  const metaEventId = field("metaEventId", 80);
  void sendMetaEvent({
    name: "Lead",
    eventId: /^[\w-]{8,80}$/.test(metaEventId) ? metaEventId : `lead-${id}`,
    url: `${siteOrigin(req)}${page}`,
    user: { ...metaRequestContext(req.headers, ip), phone, email, name, externalId: phone },
    custom: { content_name: "corporate", currency: "INR" },
  });
  log("info", "corporate_enquiry", { id, company, quantity, kind });
  return Response.json({ ok: true, id });
}
