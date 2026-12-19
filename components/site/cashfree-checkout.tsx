"use client";

import { useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/primitives";

type CashfreeSdk = (opts: { mode: "sandbox" | "production" }) => {
  checkout: (opts: { paymentSessionId: string; redirectTarget?: "_self" | "_blank" | "_top" | "_modal" }) => Promise<unknown>;
};
declare global {
  interface Window {
    Cashfree?: CashfreeSdk;
  }
}

/** Opens Cashfree's hosted checkout (same tab) for a payment session. */
export function CashfreeCheckout({ sessionId, mode, sdkUrl, amountLabel }: {
  sessionId: string;
  mode: "sandbox" | "production";
  sdkUrl: string;
  amountLabel: string;
}) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  const open = () => {
    const sdk = window.Cashfree;
    if (!sdk) return false;
    void sdk({ mode }).checkout({ paymentSessionId: sessionId, redirectTarget: "_self" });
    return true;
  };

  useEffect(() => {
    let cancelled = false;
    const go = () => {
      if (cancelled) return;
      if (open()) setState("ready");
      else setState("error");
    };
    if (window.Cashfree) {
      go();
      return;
    }
    const script = document.createElement("script");
    script.src = sdkUrl;
    script.async = true;
    script.onload = go;
    script.onerror = () => !cancelled && setState("error");
    document.head.appendChild(script);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  return (
    <div className="mt-6 space-y-4 text-center" data-testid="cashfree-checkout">
      {state === "loading" && (
        <p className="inline-flex items-center gap-2 text-muted-foreground">
          <Spinner className="size-4" /> Opening secure payment…
        </p>
      )}
      {state === "error" && <p className="text-sm text-destructive">Couldn&apos;t open the payment page. Check your connection and try again.</p>}
      <Button size="lg" className="w-full sm:w-auto" onClick={() => (open() ? setState("ready") : setState("error"))}>
        <Lock /> Pay {amountLabel} securely
      </Button>
      <p className="text-xs text-muted-foreground">Payments are processed by Cashfree (UPI, cards, net banking, wallets).</p>
    </div>
  );
}
