import { grossValue, isRefunded, netValue } from "@/lib/order-status";

/**
 * The owner's running costs, for the profit figure in Admin → Analytics
 * (owner, 20 Nov 2026). Editable there; these are the defaults they gave.
 */
export type CostSettings = {
  /** Printing cost as a share of the order price: ₹1,000 on a ₹3,499 solo = 28.6%, the same share for every order. */
  productionPct: number;
  /** Courier cost per order. */
  shippingInr: number;
  /** Cashfree fee on online payments, GST included (₹161.05 on ₹6,999 = 2.3%). UPI to the owner's own ID costs nothing. */
  cashfreeFeePct: number;
  /** Rupees per US dollar, for the AI (fal) spend tracked in dollars. */
  usdToInr: number;
  /** Tools paid every month: Claude, 2 accounts × ₹2,000. */
  monthlyToolsInr: number;
  monthlyToolsNote: string;
  /** Tools paid once a year: Tripo, 2 accounts × ₹2,000. */
  yearlyToolsInr: number;
  yearlyToolsNote: string;
};

export const DEFAULT_COSTS: CostSettings = {
  productionPct: 28.6,
  shippingInr: 500,
  cashfreeFeePct: 2.3,
  usdToInr: 88,
  monthlyToolsInr: 4000,
  monthlyToolsNote: "Claude, 2 accounts × ₹2,000",
  yearlyToolsInr: 4000,
  yearlyToolsNote: "Tripo, 2 accounts × ₹2,000",
};

export type ProfitOrder = {
  priceInr: number | null;
  items: { unitPriceInr: number; qty: number }[] | null;
  refundedInr: number | null;
  status: string;
  paymentProvider: string | null;
};

export type ProfitLine = { key: string; label: string; inr: number; note: string };

export type ProfitReport = {
  sales: number;
  costs: ProfitLine[];
  totalCosts: number;
  profit: number;
  /** Profit as a % of sales (null when there were no sales). */
  marginPct: number | null;
  /** Second view (owner, 8 Dec 2026): sales minus only the printing (filament) cost. */
  afterPrinting: number;
  afterPrintingPct: number | null;
};

const DAYS_PER_MONTH = 365 / 12;

/**
 * Profit for a period: money kept from paid orders (refunds taken off) minus
 * printing and courier for each order that went out, Cashfree fees, ad spend,
 * AI spend and the tool subscriptions spread over the days in the period.
 * A refunded order only costs its Cashfree fee (not printed for good, not shipped).
 */
export function profitReport(input: { orders: ProfitOrder[]; adSpendInr: number; aiUsd: number; days: number; costs: CostSettings }): ProfitReport {
  const { orders, costs } = input;
  const sold = orders.filter((o) => !isRefunded(o));
  const sales = orders.reduce((s, o) => s + netValue(o), 0);
  const round = (n: number) => Math.round(n);
  const soldValue = sold.reduce((s, o) => s + grossValue(o), 0);
  const online = orders.filter((o) => o.paymentProvider === "cashfree" || o.paymentProvider === "razorpay");
  const onlineValue = online.reduce((s, o) => s + grossValue(o), 0);
  const lines: ProfitLine[] = [
    { key: "production", label: "Printing", inr: round((soldValue * costs.productionPct) / 100), note: `${costs.productionPct}% of ${sold.length} order${sold.length === 1 ? "" : "s"}` },
    { key: "shipping", label: "Courier", inr: round(sold.length * costs.shippingInr), note: `₹${costs.shippingInr.toLocaleString("en-IN")} × ${sold.length}` },
    { key: "cashfree", label: "Cashfree fees", inr: round((onlineValue * costs.cashfreeFeePct) / 100), note: `${costs.cashfreeFeePct}% of ${online.length} online payment${online.length === 1 ? "" : "s"}` },
    { key: "ads", label: "Ads", inr: round(input.adSpendInr), note: "Google + Meta spend" },
    // Only AI paid outside the plans (fal): Claude chat and OpenAI images use the plan credits in "Tool subscriptions".
    { key: "ai", label: "AI (fal)", inr: round(input.aiUsd * costs.usdToInr), note: `$${input.aiUsd.toFixed(2)} × ₹${costs.usdToInr} · chat and OpenAI images are on plan credits` },
    {
      key: "tools",
      label: "Tool subscriptions",
      inr: round((costs.monthlyToolsInr * input.days) / DAYS_PER_MONTH + (costs.yearlyToolsInr * input.days) / 365),
      note: `${input.days} day${input.days === 1 ? "" : "s"} of ${[costs.monthlyToolsNote && `${costs.monthlyToolsNote} a month`, costs.yearlyToolsNote && `${costs.yearlyToolsNote} a year`].filter(Boolean).join("; ")}`,
    },
  ];
  const totalCosts = lines.reduce((s, l) => s + l.inr, 0);
  const profit = sales - totalCosts;
  const pctOf = (n: number) => (sales > 0 ? Math.round((n / sales) * 1000) / 10 : null);
  const afterPrinting = sales - (lines.find((l) => l.key === "production")?.inr ?? 0);
  return { sales, costs: lines, totalCosts, profit, marginPct: pctOf(profit), afterPrinting, afterPrintingPct: pctOf(afterPrinting) };
}
