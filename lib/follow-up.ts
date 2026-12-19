import { waLink } from "@/lib/utils";

/**
 * The owner's WhatsApp messages to a customer, used by the Dashboard's
 * WhatsApp button and the Telegram alerts (owner, 4 Nov 2026: "same as when I
 * click in admin dashboard").
 *
 * Follow-up sequence (owner said "Yes" to the sales plan, 11 Nov 2026,
 * reports/Google Ads sales and ROI plan.md section D): up to 4 messages per
 * lead — 1 when the designs are ready, 2 about 4 hours later, 3 the next day,
 * 4 two days after that, then stop. Every line only uses facts the site
 * already states.
 */
export const FOLLOW_UP_STEPS = 4;
/** Hours to wait after message n before message n+1 is due. */
export const FOLLOW_UP_GAP_HOURS = [4, 20, 48] as const;

export type FollowUpState = {
  followUpCount: number;
  lastFollowUpAt: Date | null;
  followUpStoppedAt: Date | null;
  /** A paid order ends the sequence. */
  paid?: boolean;
};

/** Order statuses that mean the customer has paid: the sequence is over. */
export const PAID_ORDER_STATUSES = new Set(["paid", "in_production", "shipped", "delivered", "refunded"]);

/** A lead's sequence state (the paid flag comes from its latest order). */
export function followUpStateOf(l: Omit<FollowUpState, "paid"> & { latestOrder: { status: string } | null }): FollowUpState {
  return {
    followUpCount: l.followUpCount,
    lastFollowUpAt: l.lastFollowUpAt,
    followUpStoppedAt: l.followUpStoppedAt,
    paid: Boolean(l.latestOrder && PAID_ORDER_STATUSES.has(l.latestOrder.status)),
  };
}

/** The next message number to send (1–4), or null when the sequence is over. */
export function nextFollowUpStep(s: FollowUpState): number | null {
  if (s.followUpStoppedAt || s.paid || s.followUpCount >= FOLLOW_UP_STEPS) return null;
  return s.followUpCount + 1;
}

/** When message 2–4 is due (null for message 1, which is due at once, or when the sequence is over). */
export function followUpDueAt(s: FollowUpState): Date | null {
  const step = nextFollowUpStep(s);
  if (!step || step === 1 || !s.lastFollowUpAt) return null;
  return new Date(s.lastFollowUpAt.getTime() + FOLLOW_UP_GAP_HOURS[step - 2] * 3_600_000);
}

/** Message 2–4 whose time has come. */
export function followUpDueNow(s: FollowUpState, now = new Date()): boolean {
  const due = followUpDueAt(s);
  return due !== null && due <= now;
}

export type FollowUpInput = {
  brand: string;
  origin: string;
  customerName?: string | null;
  sessionId?: string | null;
  order?: { id: string; productName: string; sizeLabel: string } | null;
  paid?: boolean;
  /** Which message of the sequence (1–4). Default 1. */
  step?: number;
  /** How many designs the customer has (0 = no design yet). */
  designCount?: number;
  /** "Sat, 22 Nov": arrival if they order today (message 3). */
  arrivesBy?: string | null;
  /** "7–10": delivery days from the owner's settings (message 3). */
  deliveryDays?: string | null;
  /** "For Christmas, the last order date is Sat, 13 Dec." (message 3, in season). */
  occasionLine?: string | null;
};

export function followUpMessage(input: FollowUpInput): string {
  const greeting = input.customerName ? `Hi ${input.customerName}!` : "Hi!";
  const step = Math.min(Math.max(input.step ?? 1, 1), FOLLOW_UP_STEPS);
  const o = input.order;
  if (o && input.paid) return `${greeting} We've received your payment for your ${input.brand} order (${o.productName}, ${o.sizeLabel}). Thank you! You can follow it here: ${input.origin}/order/${o.id}`;
  if (o) {
    if (step === 1) return `${greeting} Thanks for your order with ${input.brand} (${o.productName}, ${o.sizeLabel}). I'm here to help you finish it: ${input.origin}/order/${o.id}`;
    return `${greeting} Just checking on your ${input.brand} order (${o.productName}, ${o.sizeLabel}). You can pay or ask me anything here: ${input.origin}/order/${o.id}`;
  }
  const link = `${input.origin}/s/${input.sessionId ?? ""}`;
  const designs = input.designCount ?? 0;
  switch (step) {
    case 1:
      if (designs >= 2) return `${greeting} This is ${input.brand}. Your designs are ready: ${link}\nWhich one do you like more, 1 or 2?`;
      if (designs === 1) return `${greeting} This is ${input.brand}. Your design is ready: ${link}\nDo you like it, or shall we change anything?`;
      return `${greeting} This is ${input.brand}. You started a design with us. Just send me a clear photo here and I'll make your free preview: ${link}`;
    case 2:
      if (designs > 0) return `${greeting} This is how a design like yours comes out as a real print: ${input.origin}/recent-orders\nWant me to change anything in yours? ${link}`;
      return `${greeting} Here are real pieces we've made from customers' photos: ${input.origin}/recent-orders\nSend me a clear photo and I'll make your free preview: ${link}`;
    case 3: {
      const when = input.arrivesBy ? `If you order today, it reaches you by ${input.arrivesBy}.` : "";
      const days = input.deliveryDays ? `Delivery takes ${input.deliveryDays} days, often sooner.` : "";
      const lines = [[greeting, when, days].filter(Boolean).join(" "), input.occasionLine ?? "", `Your design: ${link}`];
      return lines.filter(Boolean).join("\n");
    }
    default:
      return `${greeting} Shall I keep your design saved for you, or close it? Either is fine. ${link}`;
  }
}

export function followUpLink(whatsapp: string, input: FollowUpInput): string {
  return waLink(whatsapp, followUpMessage(input));
}

/** Ready answers to the questions customers ask most (section D of the sales plan). */
export function quickReplies(input: { origin: string; soloFromInr: number | null; coupleFromInr: number | null; city?: string | null }): { label: string; text: string }[] {
  const inr = (v: number) => `₹${v.toLocaleString("en-IN")}`;
  const prices = [input.soloFromInr && `Solo is from ${inr(input.soloFromInr)}`, input.coupleFromInr && `couple from ${inr(input.coupleFromInr)}`].filter(Boolean).join(" and ");
  return [
    ...(prices ? [{ label: "Price?", text: `${prices}. Free delivery across India and a free name base are included. No hidden charges.` }] : []),
    {
      label: "Will it look like me?",
      text: `We refine the design with you from your photo, and you approve it before anything is printed. Here are real pieces we've made: ${input.origin}/recent-orders`,
    },
    {
      label: "Is it safe to pay first?",
      text: `You see your design free before you pay, and we print only after you approve it. If it's damaged in transit, send an unboxing photo within 48 hours and we reprint it free.${input.city ? ` We're in ${input.city}.` : ""}`,
    },
  ];
}

/** "due now" / "due in 3h" / "due in 25m" for a message's due time. */
export function dueLabel(due: Date, now = Date.now()): string {
  const mins = Math.round((due.getTime() - now) / 60_000);
  if (mins <= 0) return "due now";
  if (mins < 60) return `due in ${mins}m`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `due in ${hours}h`;
  return `due in ${Math.round(hours / 24)}d`;
}

/** Median minutes from a lead to the owner's first message (leads of the last `days` days). */
export function medianFirstReplyMinutes(
  leads: { leadAt: Date | null; firstFollowUpAt: Date | null }[],
  now = Date.now(),
  days = 30,
): { minutes: number | null; count: number } {
  const since = now - days * 86_400_000;
  const mins = leads
    .filter((l) => l.leadAt && l.firstFollowUpAt && l.leadAt.getTime() >= since && l.firstFollowUpAt >= l.leadAt)
    .map((l) => (l.firstFollowUpAt!.getTime() - l.leadAt!.getTime()) / 60_000)
    .sort((a, b) => a - b);
  if (!mins.length) return { minutes: null, count: 0 };
  const mid = Math.floor(mins.length / 2);
  return { minutes: Math.round(mins.length % 2 ? mins[mid] : (mins[mid - 1] + mins[mid]) / 2), count: mins.length };
}

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

/** The design (session) an alert is about, from its "/s/<id>" link. */
export function sessionIdFromAlertText(text: string): string | null {
  return new RegExp(`/s/(${UUID})`, "i").exec(text)?.[1]?.toLowerCase() ?? null;
}
