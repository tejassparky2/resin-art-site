import { ColourControls, NewColourForm, SpoolRow } from "@/components/admin/filament";
import { MaintenanceSection } from "@/components/admin/maintenance-section";
import { buttonClass } from "@/components/ui/button";
import { Badge } from "@/components/ui/primitives";
import { listFilamentLog, listFilaments } from "@/lib/data/filament";
import { listPrinterHours, listServices } from "@/lib/data/maintenance";
import { listPrintJobs } from "@/lib/data/print-jobs";
import { gramsLabel, neededForQueue, openAmount, sealedAmount, STATUS_ORDER, stockStatus, type Filament, type StockStatus } from "@/lib/filament";
import { leftLabel, SERVICE_KINDS, serviceStatus } from "@/lib/maintenance";
import { clockDay, clockTime } from "@/lib/print-queue";

export const dynamic = "force-dynamic";
// Going back to this tab within 30 s shows it at once; any save in admin clears it (owner, 17 Dec 2026: "don't want laggy").
export const unstable_dynamicStaleTime = 30;

const TONE: Record<StockStatus, "danger" | "sun" | "default" | "mint"> = { short: "danger", low: "danger", open: "sun", unknown: "sun", ok: "mint" };
const LABEL: Record<StockStatus, string> = { short: "Not enough: buy", low: "Running low", open: "Open a sealed spool", unknown: "Weigh once", ok: "Enough" };

/** Admin → Orders → Filament & maintenance (one tab, owner's wish). Filament: what's left per colour, beside what the print queue still needs (owner, 17 Dec 2026). */
export default async function FilamentPage() {
  const [stock, jobs, log, hours, services] = await Promise.all([listFilaments(), listPrintJobs(), listFilamentLog(), listPrinterHours(), listServices()]);
  const due = Math.min(...SERVICE_KINDS.map((kind) => serviceStatus(kind, "U1", hours, services).left));
  const need = neededForQueue(jobs);
  const rows = stock
    .map((f) => ({ f, needed: need[f.name] ?? 0, status: stockStatus(f, need[f.name] ?? 0) }))
    .sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || b.needed - a.needed || a.f.name.localeCompare(b.f.name));
  const toBuy = rows.filter((r) => r.status === "short").length;
  const missing = Object.entries(need).filter(([c]) => !stock.some((f) => f.name === c));
  const left = (f: Filament) => {
    const open = openAmount(f);
    const sealed = f.spools.filter((s) => s.place === "sealed").length;
    return [
      open.grams > 0 || !open.unknown ? `${gramsLabel(open)} open` : "",
      open.unknown ? `${open.unknown} open spool${open.unknown > 1 ? "s" : ""} to weigh` : "",
      sealed ? `${sealed} sealed (${gramsLabel(sealedAmount(f))})` : "",
    ].filter(Boolean).join(" · ");
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-bold tracking-wider text-accent uppercase">Orders</p>
        <h1 className="text-3xl font-extrabold">Filament &amp; maintenance</h1>
        <nav className="mt-3 flex flex-wrap gap-2" aria-label="On this page">
          <a href="#filament" className={buttonClass("outline", "sm")}>Filament{toBuy > 0 && `: ${toBuy} to buy`}</a>
          <a href="#maintenance" className={buttonClass("outline", "sm")} data-testid="maintenance-jump">Maintenance: U1 {leftLabel(due)}</a>
        </nav>
      </div>

      <div id="filament" className="scroll-mt-40">
        <h2 className="text-2xl font-extrabold">Filament</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          When you mark a part printed, its grams come off by themselves. “About” means it was read from a photo: weigh the spool, take off the weight of the empty spool, and tap Set grams.
        </p>
      </div>

      {missing.length > 0 && (
        <p className="rounded-2xl bg-sun-soft px-4 py-3 text-sm" data-testid="filament-missing">
          The print queue also needs colours that aren&apos;t in this list: {missing.map(([c, g]) => `${c} (${Math.ceil(g)} g)`).join(", ")}.
        </p>
      )}

      <div className="space-y-2.5">
        {rows.length === 0 && <p className="text-sm text-muted-foreground">No colours yet.</p>}
        {rows.map(({ f, needed, status }) => (
          <details key={f.id} className="rounded-2xl border border-border bg-surface shadow-[var(--shadow-soft)]" data-testid="filament" data-status={status}>
            <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 p-4 [&::-webkit-details-marker]:hidden">
              <span className="size-8 shrink-0 rounded-full border border-border" style={f.hex ? { background: f.hex } : { background: "repeating-linear-gradient(45deg,#ddd 0 4px,#fff 4px 8px)" }} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{f.name} <span className="text-xs font-normal text-muted-foreground">{f.maker}</span></span>
                <span className="block text-sm" data-testid="filament-left">{left(f)}</span>
                {needed > 0 && <span className="block text-sm text-muted-foreground" data-testid="filament-needed">{Math.ceil(needed)} g needed for the queue</span>}
              </span>
              <Badge tone={TONE[status]}>{LABEL[status]}</Badge>
            </summary>
            <div className="space-y-3 border-t border-border p-4">
              {f.note && <p className="text-sm text-muted-foreground">{f.note}</p>}
              <ul className="divide-y divide-border">{f.spools.map((s) => <SpoolRow key={s.id} spool={s} colour={f.name} />)}</ul>
              <ColourControls id={f.id} colour={f.name} lowGrams={f.lowGrams} />
              {log.some((l) => l.filamentId === f.id) && (
                <div className="text-sm">
                  <p className="font-semibold">Latest changes</p>
                  <ul className="mt-1 space-y-0.5 text-muted-foreground" data-testid="filament-log">
                    {log.filter((l) => l.filamentId === f.id).slice(0, 8).map((l) => (
                      <li key={l.id}>{clockDay(l.at)}, {clockTime(l.at)}: {l.what}{l.change !== null && ` (${l.change > 0 ? "+" : "−"}${Math.abs(Math.round(l.change * 10) / 10)} g)`}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </details>
        ))}
      </div>
      <NewColourForm />
      <MaintenanceSection log={hours} services={services} />
    </div>
  );
}
