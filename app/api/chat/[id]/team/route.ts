import { revalidatePath } from "next/cache";
import { FULL_BODY_REALISTIC_LABEL } from "@/lib/ai/full-body";
import { isAdmin } from "@/lib/admin-auth";
import { getSession, loadMessages, saveMessages, setFollowedUp } from "@/lib/data/sessions";
import { getSettings, listProducts } from "@/lib/data/site";
import { orderProduct } from "@/lib/quote";
import { deriveOrderSummary, deriveWorkspace } from "@/lib/workspace";
import { MAX_UPLOAD_BYTES, saveFile, sniffImageType } from "@/lib/storage";
import { orderCardMessage, TEAM_MAX_IMAGES, teamMessage, teamMeta, type TeamImage, type TeamMeta } from "@/lib/team-chat";
import { UUID_RE } from "@/lib/utils";

export const maxDuration = 60;

/**
 * Admin only: the owner writes to the customer inside their studio chat, or
 * hands the chat back to the AI ({ handBack: true }). JSON { text } for text;
 * multipart ("text" + up to 4 "photo" files) to send images too, such as a
 * reference render (owner, 12 Nov 2026). { orderCard: { productId } } sends the
 * order card for the latest design in the chat (owner, 22 Nov 2026).
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return Response.json({ error: "Sign in to Admin first." }, { status: 401 });
  const { id } = await params;
  if (!UUID_RE.test(id) || !(await getSession(id))) return Response.json({ error: "Chat not found" }, { status: 404 });

  const multipart = (req.headers.get("content-type") ?? "").includes("multipart/form-data");
  let body: { text?: unknown; handBack?: unknown; orderCard?: { productId?: unknown; fullBody?: unknown } } = {};
  let photos: File[] = [];
  if (multipart) {
    const form = await req.formData().catch(() => null);
    if (!form) return Response.json({ error: "Couldn't read the upload. Try again." }, { status: 400 });
    body = { text: form.get("text") ?? "" };
    photos = form.getAll("photo").filter((f): f is File => f instanceof File && f.size > 0);
  } else {
    body = (await req.json().catch(() => ({}))) as typeof body;
  }
  if (photos.length > TEAM_MAX_IMAGES) return Response.json({ error: `Send at most ${TEAM_MAX_IMAGES} photos at once.` }, { status: 400 });

  const messages = await loadMessages(id);

  if (body.handBack === true) {
    const i = messages.findLastIndex((m) => m.role === "assistant");
    if (i >= 0 && teamMeta(messages[i])) {
      messages[i] = { ...messages[i], metadata: { ...(messages[i].metadata as TeamMeta), handedBack: true } };
      await saveMessages(id, messages);
    }
    return Response.json({ messages });
  }

  if (body.orderCard && typeof body.orderCard === "object") {
    // The latest design: the team's own image or the AI's latest edit, never the customer's photo.
    const design = deriveWorkspace(messages).filter((img) => img.kind === "generated").at(-1);
    if (!design) return Response.json({ error: "There's no design in this chat yet. Send the design image first." }, { status: 400 });
    const [products, settings] = await Promise.all([listProducts(), getSettings()]);
    const wanted = typeof body.orderCard.productId === "string" ? body.orderCard.productId : deriveOrderSummary(messages).productId ?? "";
    const product = orderProduct(wanted, products, settings.priceList);
    if (!product) return Response.json({ error: "Pick a product for the order card." }, { status: 400 });
    // Full body (owner, 8 Dec 2026): the team ticked it, the design came from the full-body tool,
    // or the AI's last order card in this chat was for a full-length semi-realistic design.
    const lastAiCard = messages
      .flatMap((m) => m.parts)
      .filter((p) => p.type === "tool-showOrderCard")
      .at(-1) as { input?: { fullBodySemiRealistic?: unknown } } | undefined;
    const fullBody =
      body.orderCard.fullBody === true || design.label.includes(FULL_BODY_REALISTIC_LABEL) || lastAiCard?.input?.fullBodySemiRealistic === true;
    const next = [...messages, orderCardMessage({ imageId: design.id, imageUrl: design.url, product, by: `${settings.brandName} team`, fullBody })];
    await saveMessages(id, next);
    await setFollowedUp(id, true);
    revalidatePath("/admin");
    return Response.json({ messages: next });
  }

  const text = typeof body.text === "string" ? body.text.trim().slice(0, 2000) : "";
  if (!text && photos.length === 0) return Response.json({ error: "Type a message or add a photo first." }, { status: 400 });

  const images: TeamImage[] = [];
  for (const photo of photos) {
    if (photo.size > MAX_UPLOAD_BYTES) return Response.json({ error: "A photo is too large. Use a JPEG or PNG under 4 MB." }, { status: 413 });
    const data = Buffer.from(await photo.arrayBuffer());
    const mediaType = sniffImageType(data);
    if (!mediaType) return Response.json({ error: "Photos must be JPEG, PNG or WebP." }, { status: 415 });
    images.push({ url: await saveFile(data, mediaType, "team", id), mediaType });
  }

  const { brandName } = await getSettings();
  const next = [...messages, teamMessage(text, `${brandName} team`, images)];
  await saveMessages(id, next);
  // Writing to them counts as following up.
  await setFollowedUp(id, true);
  revalidatePath("/admin");
  return Response.json({ messages: next });
}
