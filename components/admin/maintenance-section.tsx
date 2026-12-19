import { AddHoursForm, DoneForm, RemoveButton } from "@/components/admin/maintenance";
import { Badge } from "@/components/ui/primitives";
import type { listPrinterHours, listServices } from "@/lib/data/maintenance";
import { formatDay } from "@/lib/delivery";
import { leftLabel, SERVICE, SERVICE_KINDS, SERVICED, serviceStatus, totalHours } from "@/lib/maintenance";
import { todayInIndia } from "@/lib/pay-details";
import { clockDay, PRINTERS } from "@/lib/print-queue";
import { cn } from "@/lib/utils";

const dayLabel = (d: string) => formatDay(new Date(`${d}T00:00:00Z`));
const h = (n: number) => `${Math.round(n * 10) / 10} h`;

/** Maintenance part of Admin → Orders → Filament & maintenance: counted in print hours, which add up as parts are marked printed (owner, 17 Dec 2026). */
export function MaintenanceSection({ log, services }: { log: Awaited<ReturnType<typeof listPrinterHours>>; services: Awaited<ReturnType<typeof listServices>> }) {
  const today = todayInIndia();
  return (
    <section id="maintenance" className="scroll-mt-40 space-y-5 border-t border-border pt-6" aria-label="Maintenance">
      <div>
        <h2 className="text-2xl font-extrabold">Maintenance</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Counted in print hours. They add up by themselves when you mark a part printed. A failed print counts the hours it ran.</p>
      </div>

      {PRINTERS.map((printer) => (
        <section key={printer} className="space-y-3" data-testid={`maintenance-${printer}`}>
          <h3 className="text-xl font-extrabold">{printer} <span className="text-base font-normal text-muted-foreground">· {h(totalHours(log, printer))} counted</span></h3>
          {SERVICED.includes(printer) ? (
            <>
              <div className="grid items-start gap-3 lg:grid-cols-3">
                {SERVICE_KINDS.map((kind) => {
                  const s = SERVICE[kind];
                  const { since, left, last } = serviceStatus(kind, printer, log, services);
                  return (
                    <article key={kind} className="space-y-3 rounded-2xl border border-border bg-surface p-4" data-testid={`service-${kind}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="font-semibold">{s.label} <span className="font-normal text-muted-foreground">every {s.every} h</span></h4>
                        <Badge tone={left <= 0 ? "danger" : left <= s.every * 0.1 ? "sun" : "mint"}>{leftLabel(left)}</Badge>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                        <div className={cn("h-full rounded-full", left <= 0 ? "bg-destructive" : "bg-primary")} style={{ width: `${Math.min(100, (since / s.every) * 100)}%` }} />
                      </div>
                      <p className="text-sm text-muted-foreground">{last ? `${h(since)} since ${dayLabel(last)}` : `${h(since)} since counting began`}</p>
                      <details open={left <= 0}>
                        <summary className="cursor-pointer text-sm font-semibold">What to do</summary>
                        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{s.steps.map((t) => <li key={t}>{t}</li>)}</ul>
                      </details>
                      <DoneForm printer={printer} kind={kind} label={s.label} today={today} />
                    </article>
                  );
                })}
              </div>
              <p className="text-sm text-muted-foreground">After changing a toolhead or clearing a blob, run Multi-toolhead Offset Calibration, whatever the hours say.</p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">No maintenance hours are set for the {printer} yet, so only its print hours are counted.</p>
          )}
        </section>
      ))}

      <section className="space-y-4 rounded-2xl border border-border bg-surface p-4">
        <AddHoursForm />
        {services.length > 0 && (
          <details>
            <summary className="cursor-pointer text-sm font-semibold">Maintenance done ({services.length})</summary>
            <ul className="mt-2 divide-y divide-border text-sm">
              {services.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                  {s.printer} · {SERVICE[s.kind].label} · {dayLabel(s.doneOn)}
                  <RemoveButton id={s.id} what={`${SERVICE[s.kind].label}, ${dayLabel(s.doneOn)}`} kind="service" />
                </li>
              ))}
            </ul>
          </details>
        )}
        {log.length > 0 && (
          <details>
            <summary className="cursor-pointer text-sm font-semibold">Hours counted (last {Math.min(log.length, 30)})</summary>
            <ul className="mt-2 divide-y divide-border text-sm">
              {log.slice(0, 30).map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5" data-testid="hours-row">
                  <span><b>{r.printer}</b> {h(r.hours)} · {r.what} <span className="text-muted-foreground">{clockDay(r.at)}</span></span>
                  {(!r.pieceId || r.failed) && <RemoveButton id={r.id} what={r.what} kind="hours" />}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>
    </section>
  );
}
