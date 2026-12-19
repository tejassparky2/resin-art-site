"use client";

import { useEffect } from "react";

/**
 * Google Customer Reviews opt-in (owner, 3 Dec 2026: "1 yes" to reviews that people trust
 * more than reviews written on our own site). After a paid order Google shows a small
 * "Get a survey from Google?" box; if the buyer agrees, Google emails them after the
 * estimated delivery date and the rating is collected and shown by Google, not by us.
 *
 * Merchant Center account 5886625881 (Yours3D). Rendered only on yours3dindia.com, only for
 * a paid order with an email, only once per order in this browser, and never for staff.
 * Docs: https://support.google.com/merchants/answer/7106244
 */
export const GCR_MERCHANT_ID = 5886625881;

declare global {
  interface Window {
    renderOptIn?: () => void;
    gapi?: { load: (name: string, cb: () => void) => void; surveyoptin?: { render: (opts: Record<string, unknown>) => void } };
  }
}

export function GoogleReviewOptIn({ orderId, email, deliveryDate }: { orderId: string; email: string; deliveryDate: string }) {
  useEffect(() => {
    const key = `y3d_gcr_${orderId}`;
    try {
      if (localStorage.getItem(key)) return;
    } catch {
      /* private mode: still show it this once */
    }
    window.renderOptIn = () => {
      window.gapi?.load("surveyoptin", () => {
        window.gapi?.surveyoptin?.render({
          merchant_id: GCR_MERCHANT_ID,
          order_id: orderId,
          email,
          delivery_country: "IN",
          estimated_delivery_date: deliveryDate,
          opt_in_style: "BOTTOM_LEFT_DIALOG",
        });
        try {
          localStorage.setItem(key, "1");
        } catch {
          /* ignore */
        }
      });
    };
    if (document.getElementById("gcr-platform")) {
      window.renderOptIn();
      return;
    }
    const s = document.createElement("script");
    s.id = "gcr-platform";
    s.src = "https://apis.google.com/js/platform.js?onload=renderOptIn";
    s.async = true;
    s.defer = true;
    document.body.appendChild(s);
  }, [orderId, email, deliveryDate]);
  return null;
}
