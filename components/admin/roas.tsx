import { cn, formatInr } from "@/lib/utils";
import { adsHealth, ADS_SHARE_GOOD, ADS_SHARE_MAX, type AdsHealth } from "@/lib/data/ads";

const TONE: Record<AdsHealth, string> = {
  good: "border-mint/50 bg-mint-soft",
  watch: "border-sun/60 bg-sun-soft",
  bad: "border-destructive/40 bg-destructive/10",
  nosales: "border-border bg-surface",
  none: "border-border bg-surface",
};

const VERDICT: Record<AdsHealth, string> = {
  good: "Profitable: you keep 70%+",
  watch: "Thin: you keep 60–70%",
  bad: "Losing: ads take over 40%",
  nosales: "No sale from ads yet",
  none: "No ad spend",
};

const pct = (x: number) => `${Math.round(x * 100)}%`;

/**
 * ROAS as a percentage (revenue ÷ spend: 400% = ₹4 back for every ₹1) and
 * how much of the sales the ads took (GST included), coloured by the owner's
 * margin rule: green ≤30%, amber 30–40%, red over 40%.
 */
export function RoasTile({ label, spend, revenue, paidOrders, testId }: { label: string; spend: number; revenue: number; paidOrders: number; testId?: string }) {
  const h = adsHealth(spend, revenue);
  return (
    <div className={cn("rounded-3xl border p-5", TONE[h.health])} data-testid={testId} data-health={h.health}>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-2 text-3xl font-extrabold tabular-nums">{h.roas === null ? "—" : `ROAS ${pct(h.roas)}`}</p>
      <p className="text-sm font-semibold">{VERDICT[h.health]}</p>
      <p className="mt-1 text-xs text-muted-foreground">
        {spend ? `${formatInr(spend)} spent → ${formatInr(revenue)} from ${paidOrders} paid order${paidOrders === 1 ? "" : "s"}` : "—"}
        {h.share !== null ? ` · ads took ${pct(h.share)} of sales (incl. GST)` : ""}
      </p>
    </div>
  );
}

export const ROAS_RULE = `Green: ads take ${pct(ADS_SHARE_GOOD)} of sales or less (ROAS ${pct(1.18 / ADS_SHARE_GOOD)}+). Amber: up to ${pct(ADS_SHARE_MAX)}. Red: more.`;
