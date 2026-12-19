import { cn } from "@/lib/utils";

/**
 * Dependency-free SVG charts for the admin analytics. Server-rendered, so
 * they cost the browser nothing. Each bar has a <title> for a tap/hover value.
 */
export function ColumnChart({
  points,
  format = (v) => String(v),
  label,
  bucket,
  tone = "primary",
  labelEvery,
  fontSize = 10,
}: {
  points: { t: number; v: number }[];
  format?: (v: number) => string;
  label: (t: number) => string;
  bucket: "hour" | "day";
  tone?: "primary" | "accent";
  /** Show an axis label on every Nth bar (default: about 7 labels). */
  labelEvery?: number;
  /** Axis text size in chart units (the SVG is 600 wide, so bigger reads better on phones). */
  fontSize?: number;
}) {
  const max = Math.max(1, ...points.map((p) => p.v));
  const w = 600;
  const h = 160;
  const pad = Math.max(22, fontSize + 12);
  const anyValue = points.some((p) => p.v > 0);
  const gap = points.length > 40 ? 1 : 3;
  const bw = Math.max(1, w / Math.max(1, points.length) - gap);
  const every = labelEvery ?? Math.ceil(points.length / (bucket === "hour" ? 8 : 7));
  return (
    <svg viewBox={`0 0 ${w} ${h + pad}`} className="h-44 w-full" role="img" aria-label="Chart">
      {[0.5, 1].map((f) => (
        <line key={f} x1="0" x2={w} y1={h - h * f} y2={h - h * f} className="stroke-border" strokeDasharray="3 4" />
      ))}
      {points.map((p, i) => {
        const bh = (p.v / max) * (h - 8);
        const x = i * (bw + gap);
        return (
          <g key={p.t}>
            <rect x={x} y={h - bh} width={bw} height={Math.max(bh, p.v ? 2 : 0)} rx="2" className={tone === "accent" ? "fill-accent" : "fill-primary"}>
              <title>{`${label(p.t)}: ${format(p.v)}`}</title>
            </rect>
            {i % every === 0 && (
              // The first label starts at the left edge so it isn't cut off.
              <text x={i === 0 ? x : x + bw / 2} y={h + fontSize + 5} textAnchor={i === 0 ? "start" : "middle"} className="fill-muted-foreground" fontSize={fontSize}>
                {label(p.t)}
              </text>
            )}
          </g>
        );
      })}
      {anyValue && (
        <text x={w} y={fontSize} textAnchor="end" className="fill-muted-foreground" fontSize={fontSize}>
          max {format(max)}
        </text>
      )}
    </svg>
  );
}

/** Horizontal bar list: label · bar · value (Shopify's "by source" style tables). */
export function BarList({ rows, format = (v) => String(v), empty = "No data yet" }: { rows: { label: string; value: number; sub?: string }[]; format?: (v: number) => string; empty?: string }) {
  if (!rows.length) return <p className="py-4 text-sm text-muted-foreground">{empty}</p>;
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.label} className="text-sm">
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate font-medium" title={r.label}>{r.label}</span>
            <span className="shrink-0 font-semibold tabular-nums">{format(r.value)}</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
            <div className={cn("h-full rounded-full bg-primary")} style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
          {r.sub && <p className="mt-0.5 text-xs text-muted-foreground">{r.sub}</p>}
        </li>
      ))}
    </ul>
  );
}

/** Funnel steps with the share of the first step and the drop from the previous one. */
export function Funnel({ steps }: { steps: { label: string; value: number }[] }) {
  const top = Math.max(1, steps[0]?.value ?? 1);
  return (
    <ol className="space-y-2.5">
      {steps.map((s, i) => {
        const prev = i > 0 ? steps[i - 1].value : null;
        const share = Math.round((s.value / top) * 1000) / 10;
        const step = prev ? Math.round((s.value / Math.max(1, prev)) * 1000) / 10 : null;
        return (
          <li key={s.label}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-medium">{s.label}</span>
              <span className="tabular-nums">
                <span className="font-semibold">{s.value}</span>
                <span className="ml-2 text-xs text-muted-foreground">{share}%{step !== null ? ` · ${step}% of previous` : ""}</span>
              </span>
            </div>
            <div className="mt-1 h-3 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-accent" style={{ width: `${Math.max(s.value ? 2 : 0, (s.value / top) * 100)}%` }} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}
