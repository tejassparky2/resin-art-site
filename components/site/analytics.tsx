"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";
import { e164, isAdsSendTo, STUDIO_LEAD_VALUE_INR } from "@/lib/google-ads-tag";
import { isAdminPath, shouldReportPurchase, thirdPartyTags } from "@/lib/analytics-scope";

/**
 * Our own first-party analytics (always on; shown in admin → Analytics),
 * plus Google Analytics 4 and the Meta Pixel, each switched on by its ID in the
 * admin (GA4: /admin/settings, Meta: /admin/meta). Without an ID nothing
 * loads and `track()` is a no-op, so pages can call it freely.
 *
 * One call reports to both: GA4 gets its recommended e-commerce names
 * (view_item → add_to_cart → begin_checkout → purchase, plus preview_created,
 * whatsapp_click, generate_lead); the Pixel gets Meta's standard events
 * (ViewContent, AddToCart, InitiateCheckout, Purchase, CustomizeProduct,
 * Contact, Lead). When the server sends the same event through the Conversions
 * API it uses the same `metaEventId`, so Meta counts it once.
 */
declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    fbq?: (...args: unknown[]) => void;
  }
}

const META_EVENT: Record<string, string> = {
  view_item: "ViewContent",
  add_to_cart: "AddToCart",
  begin_checkout: "InitiateCheckout",
  purchase: "Purchase",
  preview_created: "CustomizeProduct",
  whatsapp_click: "Contact",
  generate_lead: "Lead",
  studio_lead: "Lead",
};

type Item = { item_id?: string; item_name?: string; price?: number; quantity?: number };

/** Meta's custom_data from our GA4-style params. */
function metaParams(params: Record<string, unknown>): Record<string, unknown> {
  const items = (params.items as Item[] | undefined) ?? [];
  const out: Record<string, unknown> = {};
  if (typeof params.value === "number") out.value = params.value;
  if (params.currency || typeof params.value === "number") out.currency = "INR";
  if (items.length) {
    out.content_ids = items.map((i) => i.item_id).filter(Boolean);
    out.content_type = "product";
    out.num_items = items.reduce((n, i) => n + (i.quantity ?? 1), 0);
    if (items[0]?.item_name) out.content_name = items[0].item_name;
  }
  return out;
}

/** A fresh id for an event the server will also send (deduplication). */
export function newMetaEventId(prefix: string): string {
  const rnd = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}-${rnd}`;
}

// ---------------------------------------------------------------- first-party analytics (admin → Analytics)

const SESSION_IDLE_MS = 30 * 60 * 1000;
type Sess = { id: string; last: number; eu: string; er: string; nv: boolean };

function store(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * The owner's own browsing is never counted: any device that opened /admin,
 * or that has the staff cookie (Admin login or the "don't count this device"
 * link), is marked internal.
 */
function isInternal(): boolean {
  if (location.pathname.startsWith("/admin") || /(?:^|;\s*)y3d_staff=/.test(document.cookie)) {
    store()?.setItem("y3d_internal", "1");
    return true;
  }
  return store()?.getItem("y3d_internal") === "1";
}

/**
 * Session = activity with gaps under 30 minutes; remembers how it started
 * (landing URL + referrer). Arriving from a new ad or campaign link (gclid,
 * fbclid, utm_source) starts a new session, as in Google Analytics, so an ad
 * click isn't folded into an earlier visit.
 */
function sameStudioEntry(a: string, b: string): boolean {
  if (a === b) return true;
  try {
    const ua = new URL(a);
    const ub = new URL(b);
    return ua.pathname === "/studio" && ub.pathname.startsWith("/s/") && ua.searchParams.toString() === ub.searchParams.toString();
  } catch {
    return false;
  }
}

function session(): Sess {
  const ls = store();
  const now = Date.now();
  let s: Sess | null = null;
  try {
    s = JSON.parse(ls?.getItem("y3d_sess") ?? "null") as Sess | null;
  } catch {
    s = null;
  }
  const newCampaign = Boolean(s) && !sameStudioEntry(s!.eu, location.href) && /[?&](gclid|gbraid|wbraid|fbclid|utm_source)=/.test(location.search);
  if (!s || now - s.last > SESSION_IDLE_MS || newCampaign) {
    const firstEver = !ls?.getItem("y3d_vid");
    if (firstEver) ls?.setItem("y3d_vid", newMetaEventId("v").slice(0, 40));
    s = { id: newMetaEventId("s").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40), last: now, eu: location.href, er: document.referrer, nv: firstEver };
  }
  s.last = now;
  ls?.setItem("y3d_sess", JSON.stringify(s));
  return s;
}

const BEACON_EVENTS = new Set([
  "preview_whatsapp_share_tap",
  "page_view", "view_item", "add_to_cart", "begin_checkout", "preview_created", "whatsapp_click", "generate_lead", "purchase", "page_leave",
  // Design-studio steps between "opened" and "lead" (sales plan, 11 Nov 2026), for admin → Analytics.
  "studio_upload_tap", "studio_photo_chosen", "studio_starter_tap", "studio_gate_shown", "studio_gate_cancel", "studio_lead", "pay_link_open",
  "studio_upload_start", "studio_upload_error", "price_picker_product",
]);

/** A visit still going on (page_leave never starts a new one). */
function liveSession(): boolean {
  try {
    const s = JSON.parse(store()?.getItem("y3d_sess") ?? "null") as Sess | null;
    return Boolean(s && Date.now() - s.last <= SESSION_IDLE_MS);
  } catch {
    return false;
  }
}

function beacon(name: string, params: Record<string, unknown> = {}) {
  if (typeof window === "undefined" || !BEACON_EVENTS.has(name) || isInternal()) return;
  if (name === "page_leave" && !liveSession()) return;
  const s = session();
  const items = (params.items as Item[] | undefined) ?? [];
  const body = JSON.stringify({
    n: name,
    s: s.id,
    v: (store()?.getItem("y3d_vid") ?? "").replace(/[^A-Za-z0-9_-]/g, ""),
    p: location.pathname,
    eu: s.eu,
    er: s.er,
    nv: s.nv,
    pid: items[0]?.item_id,
    val: typeof params.value === "number" ? params.value : undefined,
  });
  try {
    if (navigator.sendBeacon?.("/api/a", new Blob([body], { type: "application/json" }))) return;
  } catch {
    /* fall through */
  }
  fetch("/api/a", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
}

/** Yours3D: no GA4 / Google Ads / Meta events from admin pages (set by <Analytics excludeAdmin>). */
let skipAdminPages = false;
const onAdminPage = () => skipAdminPages && isAdminPath(location.pathname);

export function track(event: string, params?: Record<string, unknown>, opts?: { metaEventId?: string; ga?: boolean }) {
  if (typeof window === "undefined") return;
  beacon(event, params);
  // e.g. the owner tapping a customer's WhatsApp link in admin → Orders is not a lead.
  if (onAdminPage()) return;
  // ga: false = the server reports this one to Google Analytics instead (counted once).
  if (opts?.ga !== false && typeof window.gtag === "function") window.gtag("event", event, params ?? {});
  const metaName = META_EVENT[event];
  if (metaName && typeof window.fbq === "function") {
    window.fbq("track", metaName, metaParams(params ?? {}), opts?.metaEventId ? { eventID: opts.metaEventId } : undefined);
  }
}

/** Google Ads lead conversion (AW-<id>/<label>) set in Admin → Ads; "" = off. */
let adsLeadTarget = "";

/**
 * A studio lead straight to Google Ads (owner, 7 Nov 2026), once per design
 * chat: value ₹STUDIO_LEAD_VALUE_INR (₹100), the chat id as the transaction id (Google drops repeats),
 * and the customer's number for enhanced conversions (Google's tag hashes it
 * in the browser before sending). No-op until the conversion is set up.
 */
export function reportAdsLead(input: { chatId: string; whatsapp?: string | null }) {
  if (typeof window === "undefined" || !adsLeadTarget || typeof window.gtag !== "function" || onAdminPage()) return;
  const phone = e164(input.whatsapp);
  if (phone) window.gtag("set", "user_data", { phone_number: phone });
  window.gtag("event", "conversion", { send_to: adsLeadTarget, value: STUDIO_LEAD_VALUE_INR, currency: "INR", transaction_id: `lead-${input.chatId}` });
}

const WA_LINK = /^https:\/\/(wa\.me|api\.whatsapp\.com)\//;

export function Analytics({
  id, metaPixelId = "", adsLead = "", excludeAdmin = false, deferVendorScripts = false,
}: {
  id: string;
  metaPixelId?: string;
  adsLead?: string;
  excludeAdmin?: boolean;
  deferVendorScripts?: boolean;
}) {
  const ads = isAdsSendTo(adsLead);
  useEffect(() => {
    adsLeadTarget = ads ? adsLead : "";
  }, [ads, adsLead]);
  useEffect(() => {
    skipAdminPages = excludeAdmin;
  }, [excludeAdmin]);
  const pathname = usePathname();
  // Admin pages (Yours3D) load no Google tag and no Meta Pixel. Our own first-party
  // analytics below still runs there: it marks the owner's device as internal.
  const admin = excludeAdmin && isAdminPath(pathname);
  const tags = thirdPartyTags({ pathname, ga4Id: id, metaPixelId, adsLead, excludeAdmin });
  // The same ids on every page (admin or not), for the opt-out switch below.
  const allTagIds = thirdPartyTags({ pathname: "/", ga4Id: id, metaPixelId, adsLead, excludeAdmin: false }).tagIds.join(",");
  const meta = Boolean(tags.metaPixelId);
  const tagIds = tags.tagIds;
  // Reached /admin by an in-app link after a customer page loaded the tag: Google's own opt-out
  // flag stops its automatic page views until the next customer page.
  useEffect(() => {
    if (!excludeAdmin) return;
    for (const t of allTagIds.split(",").filter(Boolean)) Reflect.set(window, `ga-disable-${t}`, admin);
  }, [admin, excludeAdmin, allTagIds]);

  // Every WhatsApp button on the site counts as a lead — one listener, no per-button wiring.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]");
      const href = a?.getAttribute("href") ?? "";
      if (!a || a.hasAttribute("data-preview-share") || !WA_LINK.test(href)) return;
      track("whatsapp_click", { page_path: location.pathname, link_text: (a.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 60) });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  // Time on site (owner, 4 Nov 2026): when the page is hidden or closed, note it, so a
  // visit's length is first event → last event even when they read one page and leave.
  useEffect(() => {
    let lastLeave = 0;
    const leave = () => {
      if (document.visibilityState !== "hidden" || Date.now() - lastLeave < 5_000) return;
      lastLeave = Date.now();
      beacon("page_leave");
    };
    document.addEventListener("visibilitychange", leave);
    window.addEventListener("pagehide", leave);
    return () => {
      document.removeEventListener("visibilitychange", leave);
      window.removeEventListener("pagehide", leave);
    };
  }, []);

  // Page views: our own analytics on every page; Meta on in-app navigation (the init snippet sends the first one).
  const first = useRef(true);
  const lastPath = useRef<string | null>(null);
  useEffect(() => {
    // /studio upgrades its own URL to /s/<uuid> via replaceState right after mount: count it once, not twice.
    const studioUpgrade = lastPath.current === "/studio" && pathname.startsWith("/s/");
    lastPath.current = pathname;
    if (studioUpgrade) return;
    beacon("page_view");
    if (first.current) {
      first.current = false;
      return;
    }
    if (meta && !admin) window.fbq?.("track", "PageView");
  }, [pathname, meta, admin]);

  return (
    <>
      {tagIds.length > 0 && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${tagIds[0]}`} strategy={deferVendorScripts ? "lazyOnload" : "afterInteractive"} />
          <Script id="ga4-init" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());${tagIds
              .map((t) => (t.startsWith("AW-") ? `gtag('config','${t}',{allow_enhanced_conversions:true});` : `gtag('config','${t}');`))
              .join("")}`}
          </Script>
        </>
      )}
      {meta && deferVendorScripts && (
        <>
          <Script id="meta-pixel" strategy="afterInteractive">
            {`!function(f){if(f.fbq)return;var n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[]}(window);fbq('init','${metaPixelId}');fbq('track','PageView');`}
          </Script>
          <Script src="https://connect.facebook.net/en_US/fbevents.js" strategy="lazyOnload" />
        </>
      )}
      {meta && !deferVendorScripts && (
        <Script id="meta-pixel" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${metaPixelId}');fbq('track','PageView');`}
        </Script>
      )}
    </>
  );
}

const fired = new Set<string>();

/**
 * Fires one event when mounted, once per key (survives re-renders; with
 * `persist`, also reloads — for things like a preview that a replayed chat
 * shows again on every visit).
 */
export function TrackEvent({ event, params, dedupeKey, persist = false, metaEventId }: {
  event: string;
  params?: Record<string, unknown>;
  dedupeKey?: string;
  persist?: boolean;
  /** Same id the server sends to the Conversions API, so Meta deduplicates. */
  metaEventId?: string;
}) {
  useEffect(() => {
    const key = dedupeKey ?? `${event}:${JSON.stringify(params ?? {})}`;
    if (fired.has(key)) return;
    fired.add(key);
    if (persist) {
      try {
        const k = `y3d_ev_${key}`;
        if (localStorage.getItem(k)) return;
        localStorage.setItem(k, "1");
      } catch {
        /* private mode: fall back to once per page */
      }
    }
    // Scripts load after hydration: give them a moment so the first page's event isn't lost.
    const t = setTimeout(() => track(event, params, metaEventId ? { metaEventId } : undefined), 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event, dedupeKey]);
  return null;
}

/**
 * A purchase is reported once per order even across reloads of the order
 * page (the page is also the payment return URL, so it is reloaded a lot).
 * The Meta event id matches the server's Conversions API Purchase.
 * Never reported from the owner's or an admin's browser (`staff`, or a device
 * that has opened /admin): they open customers' order pages, and those views
 * are not sales.
 */
export function TrackPurchase({ orderId, value, items, ga = true, staff = false }: { orderId: string; value: number; items: { item_id: string; item_name: string; item_variant?: string; price: number; quantity: number }[]; ga?: boolean; staff?: boolean }) {
  useEffect(() => {
    const key = `y3d_purchase_${orderId}`;
    let alreadyReported = false;
    try {
      alreadyReported = Boolean(localStorage.getItem(key));
    } catch {
      /* private mode: report anyway */
    }
    if (!shouldReportPurchase({ pathname: location.pathname, staff, internalDevice: isInternal(), alreadyReported })) return;
    try {
      localStorage.setItem(key, "1");
    } catch {
      /* private mode */
    }
    const t = setTimeout(() => track("purchase", { transaction_id: orderId, currency: "INR", value, items }, { metaEventId: `purchase-${orderId}`, ga }), 1500);
    return () => clearTimeout(t);
  }, [orderId, value, items, ga, staff]);
  return null;
}
