"use client";

import { useState } from "react";
import { ColumnChart } from "@/components/admin/charts";
import type { RevenuePoint, RevenueSeries } from "@/lib/revenue";
import { cn, formatInr } from "@/lib/utils";

/** Daily / weekly / monthly paid revenue on the dashboard (owner, 8 Nov 2026). */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// Fixed names rather than toLocaleDateString, so the server and the browser print the same text.
const dayLabel = (t: number) => `${new Date(t).getUTCDate()} ${MONTHS[new Date(t).getUTCMonth()]}`;
const monthLabel = (t: number) => `${MONTHS[new Date(t).getUTCMonth()]} ${String(new Date(t).getUTCFullYear()).slice(2)}`;

const VIEWS = {
  day: { tab: "Daily", now: "Today", prev: "Yesterday", span: "Last 30 days", label: dayLabel, every: 6 },
  week: { tab: "Weekly", now: "This week", prev: "Last week", span: "Last 12 weeks", label: (t: number) => `Wk ${dayLabel(t)}`, every: 3 },
  month: { tab: "Monthly", now: "This month", prev: "Last month", span: "Last 12 months", label: monthLabel, every: 2 },
} as const;
type View = keyof typeof VIEWS;

const orders = (n: number) => `${n} order${n === 1 ? "" : "s"}`;

export function RevenueChart({ series }: { series: RevenueSeries }) {
  const [view, setView] = useState<View>("day");
  const v = VIEWS[view];
  const points: RevenuePoint[] = series[view];
  const cur = points.at(-1);
  const prev = points.at(-2);
  const total = points.reduce((s, p) => s + p.v, 0);
  const count = points.reduce((s, p) => s + p.orders, 0);

  return (
    <section className="space-y-3 rounded-3xl border border-border bg-surface p-5" aria-label="Revenue" data-testid="revenue-chart">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">Revenue</h2>
        <div role="tablist" aria-label="Revenue period" className="inline-flex rounded-full border border-border p-1 text-sm">
          {(Object.keys(VIEWS) as View[]).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={view === k}
              onClick={() => setView(k)}
              className={cn("rounded-full px-3 py-1 font-semibold transition-colors", view === k ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}
            >
              {VIEWS[k].tab}
            </button>
          ))}
        </div>
      </div>

      <dl className="grid grid-cols-3 gap-3 text-sm">
        {[
          { k: v.now, p: cur },
          { k: v.prev, p: prev },
          { k: v.span, p: { v: total, orders: count } },
        ].map(({ k, p }) => (
          <div key={k}>
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="text-xl font-extrabold tabular-nums text-mint">{formatInr(p?.v ?? 0)}</dd>
            <dd className="text-xs text-muted-foreground">{orders(p?.orders ?? 0)}</dd>
          </div>
        ))}
      </dl>

      <ColumnChart points={points} label={v.label} bucket="day" format={formatInr} tone="accent" labelEvery={v.every} fontSize={18} />
      <p className="text-xs text-muted-foreground">
        Paid orders by payment date, India time{view === "week" ? "; weeks run Monday to Sunday" : ""}.
      </p>
    </section>
  );
}
