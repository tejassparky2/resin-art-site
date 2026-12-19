import { orderProduct } from "@/lib/quote";
import "server-only";
import { tool } from "ai";
import { z } from "zod";
import * as render from "@/lib/ai/render";
import { FULL_BODY_REALISTIC_LABEL, FULL_BODY_SIZE_RULE, fullBodyRealisticSizes, fullBodyRecommendedSizeIds } from "@/lib/ai/full-body";
import { dailyImageBudgetExceeded } from "@/lib/ai/budget";
import { agentContextSchema, imageBudgetExceeded, resolveImage, type AgentContext } from "@/lib/ai/context";
import { createOrder, getOrder, updateOrder } from "@/lib/data/orders";
import { metaRequestContext, sendMetaEvent } from "@/lib/meta";
import { previewEventId } from "@/lib/meta-ids";
import { flagHandoff, getSession } from "@/lib/data/sessions";
import { describeSource } from "@/lib/attribution";
import { createOrderPaymentLink } from "@/lib/payments";
import { notifyOwner } from "@/lib/alerts";
import { checkAddress, shortAddress } from "@/lib/address";
import { errStr, log } from "@/lib/log";
import { normalizePhone, waLink, orderNo } from "@/lib/utils";

/**
 * New designs go to the owner's Telegram as pictures, ready to share on
 * WhatsApp (owner, 9 Nov 2026: "no copy photo button in Telegram"). Never throws.
 */
function alertDesigns(context: AgentContext, images: string[], edited: boolean) {
  void getSession(context.sessionId)
    .catch(() => null)
    .then((chat) =>
      notifyOwner({
        type: "designs",
        sessionId: context.sessionId,
        images,
        edited,
        whatsapp: context.customerWhatsapp ?? null,
        customerName: context.customerName ?? null,
        source: describeSource(chat?.attribution),
      }),
    )
    .catch(() => {});
}

function toolError(name: string, err: unknown) {
  log("error", "tool_failed", { tool: name, err: errStr(err) });
  return { error: "That didn't work on our side. Apologize briefly and offer to try again." };
}

function teamWhatsappUrl(ctx: AgentContext, text: string): string | null {
  return ctx.settings.whatsapp ? waLink(ctx.settings.whatsapp, text) : null;
}

function sessionLink(ctx: AgentContext): string {
  return `${ctx.origin}/s/${ctx.sessionId}`;
}

/**
 * The studio agent's tools. Image tools take workspace image IDS (never
 * URLs), resolved against the per-request context — the model can only touch
 * images that actually exist in this conversation. Prices are always read
 * from the catalog here, never taken from the model.
 */
/**
 * The free AI preview is the event the Meta campaign optimises on
 * (CustomizeProduct). Sent from the server too, with the customer's hashed
 * WhatsApp number and Pixel cookies, under the same event id as the browser
 * Pixel so Meta counts it once and ad blockers can't hide it (research
 * report 5 Nov 2026). Never throws.
 */
async function reportPreviewToMeta(context: AgentContext, toolCallId: string) {
  try {
    const { headers } = await import("next/headers");
    const phone = context.customerWhatsapp ?? null;
    await sendMetaEvent({
      name: "CustomizeProduct",
      eventId: previewEventId(toolCallId),
      url: `${context.origin}/s/${context.sessionId}`,
      user: { ...metaRequestContext(await headers(), context.customerIp), phone, name: context.customerName ?? null, externalId: phone },
    });
  } catch {
    /* outside a request (tests) or Meta not set up: skip */
  }
}

export const tools = {
  askCustomer: tool({
    description:
      "Ask the customer ONE question with 2-4 tappable quick-reply buttons (keep pose vs standing, yes/no, colour choices...). The question is displayed with the buttons, so do NOT also write it in text.",
    inputSchema: z.object({
      question: z.string().describe("The question to show."),
      options: z.array(z.string()).min(2).max(4).describe("2-4 short, self-contained answers."),
    }),
    // No execute: the loop pauses until the customer taps (client fills the output).
  }),

  saveOrderDetails: tool({
    description:
      "Record order choices the customer has CONFIRMED (size, base text). Pass only what changed.",
    inputSchema: z.object({
      sizeLabel: z.string().optional().describe("Size label from the catalog, e.g. 'Small · 13 cm'."),
      baseText: z.string().max(40).optional().describe("Text engraved on the base."),
    }),
    execute: async (patch) => patch,
  }),

  createFigurinePreviews: tool({
    description:
      "Turn an uploaded PHOTO of real people (and/or pets) into TWO figurine previews: the signature stylized full-length figurine (recommended) and a semi-realistic bust (head to mid-chest). Not for images that are already designs — use makePrintReady. Takes 1-2 minutes.",
    inputSchema: z.object({
      fromImageId: z.string().describe("Workspace id of the customer's photo."),
      notes: z.string().optional().describe("Clothing/detail requests, e.g. 'red saree with gold border'."),
      preservePose: z
        .string()
        .optional()
        .describe(
          "Only if the customer wants the photo's pose kept: describe it specifically (who is where, how they're positioned, accessories).",
        ),
    }),
    contextSchema: agentContextSchema,
    execute: async ({ fromImageId, notes, preservePose }, { context, toolCallId }) => {
      const capped = imageBudgetExceeded(context, "preview");
      if (capped) return capped;
      const img = resolveImage(context, fromImageId);
      if (!img) return { error: `No image with id ${fromImageId}.` };
      const daily = await dailyImageBudgetExceeded(context, "preview");
      if (daily) return daily;
      try {
        const urls = await render.createPreviews(img.url, context.sessionId, { notes, preservePose });
        void reportPreviewToMeta(context, toolCallId);
        alertDesigns(context, urls, false);
        return {
          imageUrls: urls,
          optionLabels: ["Stylized", "Semi-realistic bust"],
          optionDescriptions: ["Our signature playful look", "Closer to your photo, simplified for print"],
          recommendedIndex: 0,
          label: "figurine preview",
        };
      } catch (err) {
        return toolError("createFigurinePreviews", err);
      }
    },
  }),

  createSemiRealisticFullBody: tool({
    description:
      "ONLY when the customer explicitly asks for a semi-realistic / realistic FULL-BODY (full-length, head to feet) figurine. Never by default and never alongside the first previews (those come from createFigurinePreviews). Turns their PHOTO into one semi-realistic full-length preview. Takes 1-2 minutes. Sold at 15 cm or larger; recommend 18 or 20 cm.",
    inputSchema: z.object({
      fromImageId: z.string().describe("Workspace id of the customer's photo."),
      notes: z.string().optional().describe("Clothing/detail requests, e.g. 'green nauvari saree with orange border'."),
      preservePose: z
        .string()
        .optional()
        .describe("Describe the photo's pose specifically (who is where, how they're positioned, accessories) to keep it."),
    }),
    contextSchema: agentContextSchema,
    execute: async ({ fromImageId, notes, preservePose }, { context, toolCallId }) => {
      const capped = imageBudgetExceeded(context, "edit");
      if (capped) return capped;
      const img = resolveImage(context, fromImageId);
      if (!img) return { error: `No image with id ${fromImageId}.` };
      const daily = await dailyImageBudgetExceeded(context, "edit");
      if (daily) return daily;
      try {
        const imageUrl = await render.createRealisticFullBody(img.url, context.sessionId, { notes, preservePose });
        void reportPreviewToMeta(context, toolCallId);
        alertDesigns(context, [imageUrl], false);
        return {
          imageUrl,
          label: FULL_BODY_REALISTIC_LABEL,
          sizeRule: FULL_BODY_SIZE_RULE,
        };
      } catch (err) {
        return toolError("createSemiRealisticFullBody", err);
      }
    },
  }),

  quickEdit: tool({
    description:
      "POINTED edit: change one specific thing and keep everything else (remove a bag, add glasses, make the shirt blue, fix a face using the original photo as reference). A few seconds.",
    inputSchema: z.object({
      targetImageId: z.string(),
      referenceImageIds: z.array(z.string()).optional().describe("Optional reference images, e.g. the original photo."),
      instruction: z.string().describe("The single change, in plain language."),
    }),
    contextSchema: agentContextSchema,
    execute: async ({ targetImageId, referenceImageIds, instruction }, { context }) => {
      const capped = imageBudgetExceeded(context, "edit");
      if (capped) return capped;
      const target = resolveImage(context, targetImageId);
      if (!target) return { error: `No image with id ${targetImageId}.` };
      const daily = await dailyImageBudgetExceeded(context, "edit");
      if (daily) return daily;
      const refs = (referenceImageIds ?? [])
        .map((id) => resolveImage(context, id)?.url)
        .filter((u): u is string => Boolean(u));
      try {
        const imageUrl = await render.quickEdit(target.url, refs, instruction, context.sessionId);
        alertDesigns(context, [imageUrl], true);
        return { imageUrl, label: "edited design" };
      } catch (err) {
        return toolError("quickEdit", err);
      }
    },
  }),

  restyleImage: tool({
    description:
      "WHOLE-IMAGE change: overall style, proportions, colour scheme, pose overhaul. About 1 minute. For one small change use quickEdit.",
    inputSchema: z.object({
      targetImageId: z.string(),
      instruction: z.string().describe("The transformation, e.g. 'chibi proportions with an oversized head'."),
    }),
    contextSchema: agentContextSchema,
    execute: async ({ targetImageId, instruction }, { context }) => {
      const capped = imageBudgetExceeded(context, "edit");
      if (capped) return capped;
      const target = resolveImage(context, targetImageId);
      if (!target) return { error: `No image with id ${targetImageId}.` };
      const daily = await dailyImageBudgetExceeded(context, "edit");
      if (daily) return daily;
      try {
        const imageUrl = await render.restyle(target.url, instruction, context.sessionId);
        alertDesigns(context, [imageUrl], true);
        return { imageUrl, label: "reworked design" };
      } catch (err) {
        return toolError("restyleImage", err);
      }
    },
  }),

  makePrintReady: tool({
    description:
      "Turn a design the customer already has (ChatGPT image, artwork) into a 3D-printable version: removes the background, flattens to solid colours. Not for raw photos of people. About 1 minute.",
    inputSchema: z.object({ imageId: z.string() }),
    contextSchema: agentContextSchema,
    execute: async ({ imageId }, { context }) => {
      const capped = imageBudgetExceeded(context, "edit");
      if (capped) return capped;
      const img = resolveImage(context, imageId);
      if (!img) return { error: `No image with id ${imageId}.` };
      const daily = await dailyImageBudgetExceeded(context, "edit");
      if (daily) return daily;
      try {
        const imageUrl = await render.makePrintReady(img.url, context.sessionId);
        alertDesigns(context, [imageUrl], true);
        return { imageUrl, label: "print-ready design" };
      } catch (err) {
        return toolError("makePrintReady", err);
      }
    },
  }),

  showOrderCard: tool({
    description:
      "Show the interactive order card for the approved design: live base preview, sizes with prices, base text, name, WhatsApp and delivery address fields, and a Place-order button. Call it as soon as they confirm which design to order.",
    inputSchema: z.object({
      imageId: z.string().describe("Workspace id of the approved design."),
      productId: z.string().describe("productId from the catalog, a price-list productId (e.g. family-figurine-4), or a full 3D keychain id (e.g. 3d-keychain-solo-figurine)."),
      baseText: z.string().max(40).optional().describe("Prefill, only if already discussed."),
      fullBodySemiRealistic: z
        .boolean()
        .describe(
          "Always decide this by looking at the approved design. TRUE when it is a FULL-LENGTH figure (legs and feet visible) with natural, semi-realistic proportions, wherever it came from: createSemiRealisticFullBody, the customer's own uploaded or ready-made design, a makePrintReady result, or a semi-realistic 'bust' preview that came out full length. FALSE for the stylized big-head figurine, a semi-realistic bust (head to chest), keychains, piggy banks and other non-figurine pieces. When true, only 15 cm and larger are offered and 18 and 20 cm are recommended.",
        ),
    }),
    contextSchema: agentContextSchema,
    execute: async ({ imageId, productId, baseText, fullBodySemiRealistic }, { context }) => {
      const img = resolveImage(context, imageId);
      if (!img) return { error: `No image with id ${imageId}.` };
      // Catalog products, full 3D keychains, or the owner's price-list pieces (family, pets, big objects), priced on the server.
      const product = orderProduct(productId, context.products, context.settings.priceList);
      if (!product) {
        return { error: `Unknown productId "${productId}". Use one from the catalog or the price list.` };
      }
      const fullBody = fullBodySemiRealistic || img.label.includes(FULL_BODY_REALISTIC_LABEL);
      const sizes = fullBody ? fullBodyRealisticSizes(product.sizes) : product.sizes;
      // Owner (8 Dec 2026): full body → recommend 18 or 20 cm, 15 cm at least; the card starts on 18 cm.
      const recommendedSizeIds = fullBody ? fullBodyRecommendedSizeIds(sizes) : [];
      return {
        imageUrl: img.url,
        productId: product.id,
        productName: product.name,
        sizes,
        ...(recommendedSizeIds.length ? { recommendedSizeIds, defaultSizeId: recommendedSizeIds[0], sizeRule: FULL_BODY_SIZE_RULE } : {}),
        baseText,
      };
    },
  }),

  placeOrder: tool({
    description:
      "File the order when the customer's 'Place my order: …' message arrives, with exactly the product, size, base text and WhatsApp it contains. The delivery address comes from the order card automatically.",
    inputSchema: z.object({
      imageId: z.string().describe("Workspace id of the FINAL design."),
      productId: z.string(),
      sizeId: z.string().describe("sizeId from the catalog."),
      baseText: z.string().max(40).optional(),
      whatsapp: z.string(),
      customerName: z.string().optional(),
    }),
    contextSchema: agentContextSchema,
    execute: async ({ imageId, productId, sizeId, baseText, whatsapp, customerName }, { context }) => {
      const img = resolveImage(context, imageId);
      if (!img) return { error: `No image with id ${imageId}.` };
      const product = orderProduct(productId, context.products, context.settings.priceList);
      const size = product?.sizes.find((s) => s.id === sizeId);
      if (!product || !size) {
        return { error: "That product/size isn't in the catalog. Show the order card again." };
      }
      const digits = normalizePhone(whatsapp);
      if (!digits) {
        return { error: "The WhatsApp number isn't valid — ask for a 10-digit number (or with country code)." };
      }
      // Every studio order needs a delivery address (owner, 11 Nov 2026). The order card saves
      // it on this chat just before the order message, so it never passes through the model.
      const chat = await getSession(context.sessionId).catch(() => null);
      const delivery = chat?.shipping ? checkAddress(chat.shipping) : null;
      if (!delivery || delivery.problem) {
        return {
          error:
            "No delivery address is saved for this order yet. Call showOrderCard again so they can fill in their delivery address on the card — don't ask for it in text.",
        };
      }
      const orderId = crypto.randomUUID();
      const name = customerName?.trim() || context.customerName;
      let orderNumber = 0;
      try {
        orderNumber = await createOrder({
          id: orderId,
          sessionId: context.sessionId,
          imageUrl: img.url,
          productId: product.id,
          productName: product.name,
          sizeId: size.id,
          sizeLabel: size.label,
          baseText: baseText?.trim() || null,
          priceInr: size.priceInr,
          customerName: name ?? null,
          whatsapp: digits,
          shipping: { name: name ?? "", phone: digits, notes: "", ...delivery.address, email: delivery.address.email ?? "" },
          customerIp: context.customerIp ?? null,
          status: "new",
        });
        // Meta Pixel cookies for the server-side Purchase event (see lib/meta.ts).
        try {
          const { headers } = await import("next/headers");
          const meta = metaRequestContext(await headers(), context.customerIp);
          await updateOrder(orderId, { metaClick: { fbp: meta.fbp, fbc: meta.fbc, userAgent: meta.userAgent } });
        } catch {
          /* outside a request (tests): skip */
        }
      } catch (err) {
        log("error", "tool_failed", { tool: "placeOrder", err: errStr(err) });
        return {
          error:
            "Could not record the order right now. Apologize and offer requestHuman so the team can take it over.",
        };
      }

      let paymentUrl: string | null = null;
      if (size.priceInr) {
        const link = await createOrderPaymentLink({
          orderId,
          amountInr: size.priceInr,
          description: `${product.name} · ${size.label}`,
          customerName: name,
          whatsapp: digits,
          origin: context.origin,
        });
        if (link) {
          paymentUrl = link.url;
          await updateOrder(orderId, {
            status: "awaiting_payment",
            paymentProvider: link.provider,
            paymentLinkId: link.id,
            paymentLinkUrl: link.url,
          });
        }
      }

      const placed = await getOrder(orderId).catch(() => null);
      void notifyOwner({
        type: "order",
        source: describeSource(placed?.attribution),
        orderId,
        orderNumber,
        productName: product.name,
        sizeLabel: size.label,
        priceInr: size.priceInr,
        baseText: baseText?.trim() || null,
        customerName: name ?? null,
        whatsapp: digits,
        shipTo: shortAddress(delivery.address),
        paymentLink: Boolean(paymentUrl),
        sessionId: context.sessionId,
      });

      return {
        ok: true,
        orderId,
        orderNumber: orderNo(orderNumber),
        productName: product.name,
        sizeLabel: size.label,
        baseText: baseText?.trim() || undefined,
        priceInr: size.priceInr,
        whatsapp: digits,
        imageUrl: img.url,
        paymentUrl,
        orderUrl: `/order/${orderId}`,
        teamWhatsappUrl: teamWhatsappUrl(
          context,
          `Hi! I just placed order ${orderNo(orderNumber)} (${product.name}, ${size.label}). Order: ${context.origin}/order/${orderId}`,
        ),
      };
    },
  }),

  requestHuman: tool({
    description:
      "Hand the customer to a human team member: they asked for a person, need custom work (logos, readable text on the figure, special materials, bulk), you failed the same request twice, or they're frustrated. The saved session WhatsApp is used automatically.",
    inputSchema: z.object({
      reason: z.string().describe("One line for the team: what they want and where it got stuck."),
      whatsapp: z.string().optional().describe("Customer's WhatsApp, only if they just gave one."),
    }),
    contextSchema: agentContextSchema,
    execute: async ({ reason, whatsapp }, { context }) => {
      try {
        await flagHandoff(
          context.sessionId,
          reason,
          normalizePhone(whatsapp ?? "") ?? context.customerWhatsapp,
        );
      } catch (err) {
        return toolError("requestHuman", err);
      }
      const chat = await getSession(context.sessionId).catch(() => null);
      void notifyOwner({
        type: "handoff",
        sessionId: context.sessionId,
        reason,
        whatsapp: normalizePhone(whatsapp ?? "") ?? context.customerWhatsapp ?? null,
        customerName: context.customerName ?? null,
        source: describeSource(chat?.attribution),
      });
      return {
        ok: true,
        whatsappUrl: teamWhatsappUrl(
          context,
          `Hi! I was designing in the studio and would like some help. My design: ${sessionLink(context)}`,
        ),
        email: context.settings.email || null,
      };
    },
  }),
};

export type StudioTools = typeof tools;
