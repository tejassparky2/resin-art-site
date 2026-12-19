import { sql } from "drizzle-orm";
import {
  boolean,
  customType,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";
import type { GramsByColour, Place, Taken } from "@/lib/filament";
import type { ServiceKind } from "@/lib/maintenance";
import type { AlarmMark, PieceState, PrintLive, PrintPause, PrintResume, Printer } from "@/lib/print-queue";
import type { Attribution } from "@/lib/attribution";
import type { DeliveryAddress } from "@/lib/address";

const bytea = customType<{ data: Buffer; driverData: Buffer | Uint8Array }>({
  dataType() {
    return "bytea";
  },
  fromDriver(value) {
    return Buffer.isBuffer(value) ? value : Buffer.from(value);
  },
});

/**
 * A design session = one studio chat. The id is minted by the server when a
 * visitor opens /studio and doubles as the /s/[id] URL.
 */
export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    // Anonymous browser identity (see proxy.ts). First writer claims the
    // session; only that browser may continue the chat.
    ownerId: text("owner_id"),
    title: text("title"),
    customerName: text("customer_name"),
    customerWhatsapp: text("customer_whatsapp"),
    // Set while the agent is generating a reply, cleared when the turn is
    // saved. Lets a reconnecting client know the server is still working.
    activeTurnAt: timestamp("active_turn_at", { withTimezone: true }),
    handoffAt: timestamp("handoff_at", { withTimezone: true }),
    handoffReason: text("handoff_reason"),
    followedUpAt: timestamp("followed_up_at", { withTimezone: true }),
    // Follow-up sequence (lib/follow-up.ts): when the number was given, how many
    // WhatsApp messages the owner sent, when, and whether the sequence was stopped.
    leadAt: timestamp("lead_at", { withTimezone: true }),
    followUpCount: integer("follow_up_count").default(0).notNull(),
    firstFollowUpAt: timestamp("first_follow_up_at", { withTimezone: true }),
    lastFollowUpAt: timestamp("last_follow_up_at", { withTimezone: true }),
    followUpStoppedAt: timestamp("follow_up_stopped_at", { withTimezone: true }),
    // The message number the owner was last reminded about on Telegram (no repeats).
    followUpReminded: integer("follow_up_reminded").default(0).notNull(),
    inputTokens: integer("input_tokens").default(0).notNull(),
    outputTokens: integer("output_tokens").default(0).notNull(),
    costUsd: doublePrecision("cost_usd").default(0).notNull(),
    // Where the visitor first came from (ChatGPT, Google, Instagram…), see lib/attribution.ts.
    attribution: jsonb("attribution").$type<Attribution>(),
    // Delivery address from the studio order card, copied onto each order placed in this chat.
    shipping: jsonb("shipping").$type<DeliveryAddress>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("sessions_owner_idx").on(t.ownerId), index("sessions_updated_idx").on(t.updatedAt)],
);

/** Full UIMessage JSON per message; the single source of truth for a chat. */
export const messages = pgTable(
  "messages",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id").notNull(),
    seq: integer("seq").notNull(),
    message: jsonb("message").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("messages_session_idx").on(t.sessionId, t.seq)],
);

/** Uploaded photos, generated designs and admin images, stored in Postgres. */
export const files = pgTable("files", {
  id: text("id").primaryKey(),
  mediaType: text("media_type").notNull(),
  size: integer("size").notNull(),
  data: bytea("data").notNull(),
  // "upload" (customer photo), "generated" (AI design), "admin" (catalog/gallery)
  kind: text("kind").notNull(),
  sessionId: text("session_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export type ProductSize = {
  /** Stable key, e.g. "13cm". */
  id: string;
  /** Customer-facing label, e.g. "Small · 13 cm". */
  label: string;
  /** Price in whole rupees; null = quoted by the team. */
  priceInr: number | null;
  /** Bulk price: `bulkPriceInr` each once the cart has `bulkMinQty` or more of this size. */
  bulkMinQty?: number | null;
  bulkPriceInr?: number | null;
};

/** The catalog, fully managed from /admin/products. */
export const products = pgTable("products", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  tagline: text("tagline").default("").notNull(),
  description: text("description").default("").notNull(),
  imageUrl: text("image_url"),
  // More photos after the main one (shown as a gallery on the product page).
  images: jsonb("images").$type<string[]>().default([]).notNull(),
  sizes: jsonb("sizes").$type<ProductSize[]>().notNull(),
  // Tells the assistant when to pick this product, e.g. "one person".
  aiNotes: text("ai_notes").default("").notNull(),
  active: boolean("active").default(true).notNull(),
  sortOrder: integer("sort_order").default(0).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const orderStatuses = [
  "new",
  "awaiting_payment",
  "paid",
  "in_production",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
] as const;
export type OrderStatus = (typeof orderStatuses)[number];

export type OrderItem = {
  productId: string;
  productName: string;
  sizeId: string;
  sizeLabel: string;
  unitPriceInr: number;
  qty: number;
  baseText: string;
  imageUrl: string | null;
  /** The customer's photos for this piece (uploaded at checkout; designed by hand). */
  photos?: string[];
};

export type OrderShipping = {
  name: string;
  phone: string;
  email: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  pincode: string;
  notes: string;
  /** Ticked "send me offers" at checkout (optional marketing consent). */
  marketing?: boolean;
  /** "Need it by" date the customer asked for (YYYY-MM-DD), if any. */
  needBy?: string;
};

/** A progress update the team posts on an order (shown on the order page). */
export type OrderProgress = { url: string; caption: string; at: string };

export const orders = pgTable(
  "orders",
  {
    id: text("id").primaryKey(),
    // Friendly running number shown to customers and the team: #00001, #00002…
    orderNumber: integer("order_number")
      .default(sql`nextval('orders_order_number_seq')`)
      .notNull()
      .unique(),
    // Design-studio orders belong to a chat session; shop (cart) orders don't.
    sessionId: text("session_id"),
    imageUrl: text("image_url").notNull(),
    // The design this customer approved, added by the owner in admin. Shown instead of imageUrl (lib/order-photos.ts orderCover).
    approvedImageUrl: text("approved_image_url"),
    // Payment-link orders: photos the customer uploaded on the pay page. Cart orders keep theirs per item.
    photos: jsonb("photos").$type<string[]>().default([]).notNull(),
    // "studio" = designed in the chat, "shop" = bought from the catalog cart,
    // "custom" = a payment link the owner made in admin for a WhatsApp deal.
    source: text("source").$type<"studio" | "shop" | "custom">().default("studio").notNull(),
    // Shop orders: every cart line (prices are the server's, at order time).
    items: jsonb("items").$type<OrderItem[]>(),
    // Shop orders: delivery details from checkout.
    shipping: jsonb("shipping").$type<OrderShipping>(),
    productId: text("product_id").notNull(),
    productName: text("product_name").notNull(),
    sizeId: text("size_id").notNull(),
    sizeLabel: text("size_label").notNull(),
    baseText: text("base_text"),
    priceInr: integer("price_inr"),
    customerName: text("customer_name"),
    whatsapp: text("whatsapp").notNull(),
    // Visitor IP when the order was placed (real IP behind Cloudflare).
    customerIp: text("customer_ip"),
    status: text("status").$type<OrderStatus>().default("new").notNull(),
    // "cashfree" | "razorpay" — which gateway issued the payment link.
    paymentProvider: text("payment_provider"),
    paymentLinkId: text("payment_link_id"),
    paymentLinkUrl: text("payment_link_url"),
    paymentId: text("payment_id"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    /** Money given back (owner, 20 Nov 2026: "Refunded" status). Analytics count the paid amount minus this. */
    refundedInr: integer("refunded_inr"),
    refundedAt: timestamp("refunded_at", { withTimezone: true }),
    adminNotes: text("admin_notes").default("").notNull(),
    /** The day the owner plans to ship it (YYYY-MM-DD), see lib/ship-by.ts. Not shown to customers. */
    shipBy: text("ship_by"),
    /** How it was sent (the order's card in admin, lib/couriers.ts). Owner only: never on the customer's page. */
    courier: text("courier"),
    trackingId: text("tracking_id"),
    sentOn: text("sent_on"),
    /** Update emails already sent to the customer (lib/order-emails.ts): kind → ISO time. */
    emailsSent: jsonb("emails_sent").$type<Record<string, string>>().default({}).notNull(),
    // Photos/updates from the workshop ("printing now!"), newest last.
    progress: jsonb("progress").$type<OrderProgress[]>().default([]).notNull(),
    // Referral: the code used at checkout, whose order it came from, and the discount given.
    referralCode: text("referral_code"),
    referrerOrderId: text("referrer_order_id"),
    discountInr: integer("discount_inr").default(0).notNull(),
    // Where the customer first came from (ChatGPT, Google, Instagram…), see lib/attribution.ts.
    attribution: jsonb("attribution").$type<Attribution>(),
    // Meta Pixel cookies + browser at order time, so the server-side Purchase event (CAPI) matches the ad click.
    metaClick: jsonb("meta_click").$type<{ fbp?: string | null; fbc?: string | null; userAgent?: string | null }>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("orders_session_idx").on(t.sessionId), index("orders_created_idx").on(t.createdAt)],
);

/** What to print for an order (or for something without an order): see lib/print-queue.ts. */
export const printJobs = pgTable(
  "print_jobs",
  {
    id: text("id").primaryKey(),
    /** Short name the figurines session uses, e.g. "kick-girl". */
    key: text("key").notNull().unique(),
    name: text("name").notNull(),
    sizeMm: integer("size_mm"),
    urgent: boolean("urgent").default(false).notNull(),
    orderId: text("order_id"),
    /** Only for jobs without an order; a linked job uses the order's date and status. */
    shipBy: text("ship_by"),
    shippedAt: timestamp("shipped_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("print_jobs_order_idx").on(t.orderId)],
);

export const printPieces = pgTable(
  "print_pieces",
  {
    id: text("id").primaryKey(),
    jobId: text("job_id")
      .notNull()
      .references(() => printJobs.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    name: text("name").notNull(),
    printer: text("printer").$type<Printer>(),
    hours: doublePrecision("hours"),
    state: text("state").$type<PieceState>().default("ask").notNull(),
    why: text("why").default("").notNull(),
    pauses: jsonb("pauses").$type<PrintPause[]>().default([]).notNull(),
    /** When the owner continued each pause. */
    resumes: jsonb("resumes").$type<PrintResume[]>().default([]).notNull(),
    /** The owner's last Stop or Later on the alarm app (lib/print-queue.ts AlarmMark). */
    alarmMark: jsonb("alarm_mark").$type<AlarmMark>(),
    /** What the printer itself says, from the bridge on the owner's PC (lib/print-queue.ts PrintLive). */
    live: jsonb("live").$type<PrintLive>(),
    /** Telegram messages already sent for this print (PrintNotice keys). */
    notified: jsonb("notified").$type<string[]>().default([]).notNull(),
    /** Filament this print uses, per colour name (from the slicer). */
    grams: jsonb("grams").$type<GramsByColour>().default({}).notNull(),
    /** What was taken off the spools when it was marked printed. */
    taken: jsonb("taken").$type<Taken>(),
    /** Opens the approved print file on the owner's PC (y3dprint://open/<key>). Never a path. */
    fileKey: text("file_key"),
    /** The 3MF object name the printer's file starts with ("f4-boy" in "f4-boy_PLA_7h16m.gcode"). */
    printName: text("print_name"),
    sort: integer("sort").default(0).notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    printedAt: timestamp("printed_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [unique("print_pieces_job_key").on(t.jobId, t.key)],
);

/** Filament stock (/admin/filament), see lib/filament.ts. */
export const filaments = pgTable("filaments", {
  id: text("id").primaryKey(),
  name: text("name").notNull().unique(),
  hex: text("hex"),
  maker: text("maker").default("").notNull(),
  note: text("note").default("").notNull(),
  lowGrams: integer("low_grams").default(150).notNull(),
  /** The stock warning last sent on Telegram; null when all is fine. */
  lowSent: text("low_sent"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const filamentSpools = pgTable(
  "filament_spools",
  {
    id: text("id").primaryKey(),
    filamentId: text("filament_id")
      .notNull()
      .references(() => filaments.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    place: text("place").$type<Place>().default("sealed").notNull(),
    /** null: nobody knows yet. */
    grams: doublePrecision("grams"),
    /** Estimated from a photo, not weighed. */
    about: boolean("about").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [unique("filament_spools_key").on(t.filamentId, t.key)],
);

export const filamentLog = pgTable(
  "filament_log",
  {
    id: text("id").primaryKey(),
    filamentId: text("filament_id")
      .notNull()
      .references(() => filaments.id, { onDelete: "cascade" }),
    spoolId: text("spool_id"),
    change: doublePrecision("change"),
    what: text("what").notNull(),
    at: timestamp("at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("filament_log_at_idx").on(t.filamentId, t.at)],
);

/** Hours each printer ran: one row per printed part, failed print or hand-typed entry (/admin/filament, Maintenance). */
export const printerHours = pgTable(
  "printer_hours",
  {
    id: text("id").primaryKey(),
    printer: text("printer").$type<Printer>().notNull(),
    hours: doublePrecision("hours").notNull(),
    what: text("what").notNull(),
    /** No foreign key: the hours stay when the part is removed from the queue. */
    pieceId: text("piece_id"),
    failed: boolean("failed").default(false).notNull(),
    at: timestamp("at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("printer_hours_piece_idx").on(t.pieceId)],
);

/** Maintenance that was done. `at` is the moment the hours count from again. */
export const printerService = pgTable("printer_service", {
  id: text("id").primaryKey(),
  printer: text("printer").$type<Printer>().notNull(),
  kind: text("kind").$type<ServiceKind>().notNull(),
  doneOn: text("done_on").notNull(),
  at: timestamp("at", { withTimezone: true }).defaultNow().notNull(),
});

/** Showcase photos on the home page (/admin/gallery). */
export const galleryItems = pgTable("gallery_items", {
  id: text("id").primaryKey(),
  imageUrl: text("image_url").notNull(),
  title: text("title").default("").notNull(),
  caption: text("caption").default("").notNull(),
  sortOrder: integer("sort_order").default(0).notNull(),
  // "Recent orders" (migration 0019): where the piece went, which product,
  // which order, and when the customer agreed to show it.
  city: text("city").default("").notNull(),
  productId: text("product_id"),
  orderId: text("order_id"),
  consentAt: timestamp("consent_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const faqs = pgTable("faqs", {
  id: text("id").primaryKey(),
  question: text("question").notNull(),
  answer: text("answer").notNull(),
  sortOrder: integer("sort_order").default(0).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

/** Key/value store; the "site" row holds business details (/admin/settings). */
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/** Fixed-window counters for per-IP rate limits. */
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

/** One live shopping cart per browser, synced from the cart page (for abandoned-cart follow-up). */
export type CartLineRow = { productId: string; sizeId: string; qty: number; baseText: string; photos?: string[] };

export const carts = pgTable(
  "carts",
  {
    // Random id — also the private "restore my cart" link sent on WhatsApp.
    id: text("id").primaryKey(),
    ownerId: text("owner_id").notNull().unique(),
    lines: jsonb("lines").$type<CartLineRow[]>().notNull(),
    itemCount: integer("item_count").default(0).notNull(),
    valueInr: integer("value_inr").default(0).notNull(),
    // "active" while shopping; "ordered" once checked out (a new add starts a fresh cart).
    status: text("status").$type<"active" | "ordered">().default("active").notNull(),
    orderId: text("order_id"),
    // Typed at checkout (WhatsApp number) — lets the team follow up if they leave.
    customerName: text("customer_name"),
    customerPhone: text("customer_phone"),
    checkoutAt: timestamp("checkout_at", { withTimezone: true }),
    followedUpAt: timestamp("followed_up_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("carts_status_updated_idx").on(t.status, t.updatedAt)],
);

/** Shop funnel events: "add_to_cart" and "checkout" (orders/payments come from the orders table). */
export const shopEvents = pgTable(
  "shop_events",
  {
    id: text("id").primaryKey(),
    ownerId: text("owner_id").notNull(),
    type: text("type").$type<"add_to_cart" | "checkout">().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("shop_events_type_created_idx").on(t.type, t.createdAt)],
);

/**
 * Recent known arrivals (ChatGPT, Google…) keyed by a one-way hash of the
 * connection + device type, so a later "Direct" visit from the same phone in
 * another app (WhatsApp's browser, Safari…) can keep the real source. No IP
 * is stored; rows older than 3 days are deleted.
 */
export const sourceHints = pgTable(
  "source_hints",
  {
    key: text("key").primaryKey(),
    attribution: jsonb("attribution").$type<Attribution>().notNull(),
    visitorId: text("visitor_id"),
    ts: timestamp("ts", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("source_hints_ts_idx").on(t.ts)],
);

/** AI chat/title token cost per call (for "AI spend per day"; images are counted from messages). */
export const aiUsage = pgTable(
  "ai_usage",
  {
    id: text("id").primaryKey(),
    ts: timestamp("ts", { withTimezone: true }).defaultNow().notNull(),
    sessionId: text("session_id").notNull(),
    inputTokens: integer("input_tokens").default(0).notNull(),
    outputTokens: integer("output_tokens").default(0).notNull(),
    costUsd: doublePrecision("cost_usd").default(0).notNull(),
    /** Who did the work: "anthropic" | "openai" (both paid by plan credits) | "fal" | "gateway". Null on rows before 8 Dec 2026. */
    provider: text("provider"),
    /** "chat" | "image". Null on rows before 8 Dec 2026 (all chat). */
    kind: text("kind"),
  },
  (t) => [index("ai_usage_ts_idx").on(t.ts), index("ai_usage_session_idx").on(t.sessionId)],
);

/**
 * First-party analytics: one row per page view or shop event, sent by a small
 * browser beacon (so bots that don't run JavaScript are never counted). The
 * session's traffic source, device and location are copied onto every row so
 * the admin reports are simple GROUP BYs. No IP addresses are stored.
 */
export const analyticsEvents = pgTable(
  "analytics_events",
  {
    id: text("id").primaryKey(),
    ts: timestamp("ts", { withTimezone: true }).defaultNow().notNull(),
    visitorId: text("visitor_id").notNull(),
    sessionId: text("session_id").notNull(),
    // page_view, view_item, add_to_cart, begin_checkout, preview_created, whatsapp_click, generate_lead, purchase
    name: text("name").notNull(),
    path: text("path").notNull(),
    source: text("source").notNull(),
    medium: text("medium").notNull(),
    campaign: text("campaign"),
    // Search keyword / ad name from utm_term (Google Ads Final URL suffix).
    term: text("term"),
    referrer: text("referrer"),
    landing: text("landing"),
    device: text("device").notNull(),
    browser: text("browser"),
    os: text("os"),
    country: text("country"),
    region: text("region"),
    city: text("city"),
    productId: text("product_id"),
    valueInr: integer("value_inr"),
    newVisitor: boolean("new_visitor").default(false).notNull(),
    // One-way key of the phone connection + device type (lib/data/order-source.ts netKey), never the IP.
    // Ties a "Direct" order to a Google/ChatGPT visit on the same connection; cleared after 30 days.
    netKey: text("net_key"),
  },
  (t) => [
    index("analytics_ts_idx").on(t.ts),
    index("analytics_net_key_idx").on(t.netKey),
    index("analytics_session_idx").on(t.sessionId),
    index("analytics_name_ts_idx").on(t.name, t.ts),
  ],
);

/** Corporate / bulk enquiries from /corporate-gifts (the owner quotes on WhatsApp). */
export const corporateEnquiries = pgTable(
  "corporate_enquiries",
  {
    id: text("id").primaryKey(),
    company: text("company").notNull(),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    email: text("email").default("").notNull(),
    /** What they want: name plates, pen stands, figurines, trophies… */
    kind: text("kind").default("").notNull(),
    quantity: integer("quantity"),
    /** YYYY-MM-DD, when they need it by. */
    needBy: text("need_by"),
    message: text("message").default("").notNull(),
    status: text("status").$type<"new" | "quoted" | "won" | "lost">().default("new").notNull(),
    ownerId: text("owner_id"),
    ip: text("ip"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("corporate_enquiries_created_idx").on(t.createdAt)],
);

/** Customer reviews — shown on the site only after the owner approves them. */
export const reviews = pgTable(
  "reviews",
  {
    id: text("id").primaryKey(),
    // Product reviewed (null = a review of the shop in general).
    productId: text("product_id"),
    // Set when written from an order page: shown as "Verified buyer".
    orderId: text("order_id").unique(),
    name: text("name").notNull(),
    city: text("city").default("").notNull(),
    rating: integer("rating").notNull(),
    body: text("body").notNull(),
    photoUrl: text("photo_url"),
    // Screenshot of the customer's own message (e.g. WhatsApp) the owner adds as proof the review is real.
    proofUrl: text("proof_url"),
    // Where the review came from: written on the site, or a real customer's
    // words the owner added from WhatsApp / Instagram / in person (with consent).
    source: text("source").$type<"site" | "whatsapp" | "instagram" | "in_person">().default("site").notNull(),
    sourceNote: text("source_note").default("").notNull(),
    status: text("status").$type<"pending" | "approved" | "hidden">().default("pending").notNull(),
    reply: text("reply").default("").notNull(),
    ownerId: text("owner_id"),
    ip: text("ip"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
  },
  (t) => [index("reviews_product_status_idx").on(t.productId, t.status), index("reviews_status_created_idx").on(t.status, t.createdAt)],
);

/**
 * Ad spend the owner types in (admin → Ads), per channel and day, so the
 * Ads page can show cost per lead and per order. One row can cover a week.
 */
export const adSpend = pgTable(
  "ad_spend",
  {
    id: text("id").primaryKey(),
    // "Google" | "Meta"
    channel: text("channel").notNull(),
    // India date the spend belongs to (YYYY-MM-DD).
    day: text("day").notNull(),
    amountInr: integer("amount_inr").notNull(),
    note: text("note").default("").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("ad_spend_day_idx").on(t.day)],
);
