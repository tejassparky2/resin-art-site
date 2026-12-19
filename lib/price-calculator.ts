import { type ArrivalWindow, formatDay, isoDay } from "@/lib/delivery";
import { fitSentences } from "@/lib/meta-text";
import { ownDatePlan } from "@/lib/occasions";
import { BULK_LONG_MIN_QTY, bulkApproveBy, bulkShipDays, daysUntil, usesLongBulkTiming } from "@/lib/bulk-timing";
import type { QuoteType } from "@/lib/quote";
import { figurineRange, type Product } from "@/lib/site-types";
import { formatInr } from "@/lib/utils";

export const CALCULATOR_PATH = "/3d-miniature-price-calculator";

/** 40 chars so with " · Yours 3D India" the full <title> stays <= 60 chars. */
export const CALCULATOR_TITLE = "3D Miniature Price & Delivery Calculator";

type CatalogItem = Pick<Product, "id" | "name" | "sizes">;

export function calculatorDescription(products: CatalogItem[], window: { minDays: number; maxDays: number } | null): string {
  const range = figurineRange(products);
  return fitSentences([
    `Calculate the exact INR price${range ? ` (${formatInr(range.min)}–${formatInr(range.max)})` : ""} and India delivery date for your custom 3D miniature.`,
    "Solo, couple, family, pet, bike, keychains & bulk.",
    window ? `Free preview and free delivery across India in ${window.minDays}–${window.maxDays} days.` : "Free preview and free delivery across India.",
  ]);
}

const STUDIO_PRODUCT_FOR_TYPE: Partial<Record<QuoteType, string>> = {
  solo: "solo-figurine",
  couple: "couple-figurine",
  pet: "pet-figurine",
  religious: "religious-models",
  keychain: "custom-keychains",
  corporate: "solo-figurine",
};

/** Best 1-tap studio link for the selected piece type (only passes ?product= when active in catalog). */
export function studioHrefForType(type: QuoteType, products: Pick<Product, "id">[]): string {
  const wanted = STUDIO_PRODUCT_FOR_TYPE[type];
  if (wanted && products.some((p) => p.id === wanted)) return `/studio?product=${encodeURIComponent(wanted)}`;
  return "/studio";
}

export type DateVerdict = {
  status: "safe" | "tight" | "too-soon";
  text: string;
};

/** Evaluates a shopper's event date against the live arrivalWindow() and ownDatePlan() maths. */
export function evaluateTargetDate(needBy: string, window: ArrivalWindow | null, now = new Date()): DateVerdict | null {
  if (!window || !/^\d{4}-\d{2}-\d{2}$/.test(needBy)) return null;
  const parsed = new Date(`${needBy}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  const plan = ownDatePlan(window, now);
  if (!plan) return null;
  const pretty = formatDay(parsed);
  if (needBy >= isoDay(plan.safeFrom)) {
    return {
      status: "safe",
      text: `In time for ${pretty}: order today and it arrives before your date (free delivery across India).`,
    };
  }
  if (needBy >= isoDay(window.to)) {
    return {
      status: "tight",
      text: `Tight for ${pretty}: approve your free preview quickly, or message us on WhatsApp first to confirm.`,
    };
  }
  return {
    status: "too-soon",
    text: `${pretty} is sooner than our standard ${window.minDays}–${window.maxDays} day window. Message us on WhatsApp before ordering and we'll tell you honestly what's possible.`,
  };
}

/**
 * Owner, 7 Dec 2026: up to 39 figurines follow the normal delivery time; 40 or
 * more take about 18–20 days to ship after all the designs are approved
 * (lib/bulk-timing.ts). Keychains keep the normal timing (no bulk figure from
 * the owner).
 */
export function calculatorUsesBulkTiming(type: QuoteType, qty: number): boolean {
  return type !== "keychain" && usesLongBulkTiming(qty);
}

/** An order of 40 or more figurines: the last day to approve every design, or "talk to us" once that has passed. */
export function evaluateBulkTargetDate(needBy: string, courierMaxDays: number | null | undefined, now = new Date()): DateVerdict | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(needBy)) return null;
  const parsed = new Date(`${needBy}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  const approveBy = bulkApproveBy(parsed, courierMaxDays);
  if (!approveBy) return null;
  const pretty = formatDay(parsed);
  if (daysUntil(approveBy, now) >= 0) {
    return {
      status: "safe",
      text: `For ${pretty}: approve all the designs by ${formatDay(approveBy)}. Orders of ${BULK_LONG_MIN_QTY} or more pieces take about ${bulkShipDays()} to ship after approval, then go by courier.`,
    };
  }
  return {
    status: "too-soon",
    text: `${pretty} is too soon for ${BULK_LONG_MIN_QTY} or more pieces (about ${bulkShipDays()} to ship after approval). Message us on WhatsApp before ordering and we'll tell you honestly what's possible.`,
  };
}

/** Pre-filled WhatsApp quote text carrying the exact live calculated item, total and optional event date. */
export function calculatorWhatsappText(input: {
  title: string;
  totalInr: number;
  needBy?: string;
  arrivalRange?: string | null;
}): string {
  const parts = [
    `Hi! I used the price calculator for: ${input.title} (${formatInr(input.totalInr)} total).`,
    input.needBy ? `Need it by: ${input.needBy}.` : input.arrivalRange ? `Expected delivery: ${input.arrivalRange}.` : null,
    "Please help me start with a free preview.",
  ];
  return parts.filter(Boolean).join(" ");
}
