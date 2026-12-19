import { isStudioBlocked, STUDIO_BLOCKED_MESSAGE } from "@/lib/studio-block";
import { checkAddress } from "@/lib/address";
import { notifyOwner } from "@/lib/alerts";
import { cookies } from "next/headers";
import { addToSessionSource, getSession, saveContact } from "@/lib/data/sessions";
import { getSettings } from "@/lib/data/site";
import { gaIdsFromCookies } from "@/lib/google-analytics";
import { cityFromHeaders, describeSource, withCity } from "@/lib/attribution";
import { getOwnerId, getResolvedAttribution } from "@/lib/owner";
import { clientIp, rateLimit } from "@/lib/ratelimit";
import { metaRequestContext, sendMetaEvent, studioLeadEvent } from "@/lib/meta";
import { siteOrigin } from "@/lib/site-url";
import { normalizePhone, UUID_RE } from "@/lib/utils";

/** Capture the customer's WhatsApp (and optional name) for this design. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) return Response.json({ error: "Invalid session" }, { status: 400 });

  const limited = await rateLimit(`contact:${clientIp(req)}`, 20, 10 * 60);
  if (!limited.ok) {
    return Response.json({ error: "Too many attempts — please wait a few minutes." }, { status: 429 });
  }

  const body = (await req.json().catch(() => ({}))) as { whatsapp?: unknown; name?: unknown; address?: unknown };
  const whatsapp = normalizePhone(body.whatsapp);
  if (!whatsapp) {
    return Response.json({ error: "Enter a valid 10-digit WhatsApp number." }, { status: 400 });
  }
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 60) : "";
  // The order card sends the delivery address too (studio orders, owner 11 Nov 2026).
  const delivery = body.address === undefined ? null : checkAddress(body.address);
  if (delivery?.problem) return Response.json({ error: delivery.problem }, { status: 400 });

  const ownerId = await getOwnerId();
  if (!ownerId) return Response.json({ error: "Please enable cookies to continue." }, { status: 403 });
  if (await isStudioBlocked(ownerId, whatsapp)) return Response.json({ error: STUDIO_BLOCKED_MESSAGE }, { status: 403 });
  const before = await getSession(id);
  const found = before?.attribution ?? (await getResolvedAttribution());
  // Where they are now, when their source was saved before cities were (owner, 5 Nov 2026).
  // The Google Analytics visitor of this browser: a later sale paid elsewhere is reported to Google as them.
  const [jar, site] = await Promise.all([cookies(), getSettings().catch(() => null)]);
  const ga = site?.ga4Id ? gaIdsFromCookies((n) => jar.get(n)?.value, site.ga4Id) : null;
  const withPlace = found ? withCity(found, cityFromHeaders(req.headers)) : null;
  const visitor = withPlace && ga && !withPlace.ga ? { ...withPlace, ga } : withPlace;
  const saved = await saveContact(id, ownerId, whatsapp, name || undefined, visitor, delivery?.address);
  if (!saved) return Response.json({ error: "This design belongs to another browser." }, { status: 403 });
  if (before?.attribution && visitor) await addToSessionSource(id, { city: visitor.city, ga: visitor.ga }).catch(() => {});
  // First contact captured for this design = a new lead (optional alert).
  if (!before?.customerWhatsapp) {
    // Meta learns from leads too (server side; the browser Pixel sends the same event id).
    void sendMetaEvent(
      studioLeadEvent({ sessionId: id, origin: siteOrigin(req), whatsapp, name: name || null, context: metaRequestContext(req.headers, clientIp(req)) }),
    );
    void notifyOwner(
      before?.handoffAt && before.handoffReason
        ? { type: "handoff", sessionId: id, reason: before.handoffReason, whatsapp, customerName: name || before.customerName || null, source: describeSource(visitor) }
        : { type: "lead", sessionId: id, whatsapp, customerName: name || null, source: describeSource(visitor) },
    );
  }
  return Response.json({ whatsapp, name });
}
