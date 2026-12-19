import Link from "next/link";
import { setJobShipByAction } from "@/app/admin/print-actions";
import { ShipByField } from "@/components/admin/order-row";
import { PrintBotSetup } from "@/components/admin/print-bot";
import { TapDetails } from "@/components/admin/load-on-tap";
import { AddPieceForm, JobCard, JobControls, LinkOrder, NewJobForm, NowPrinting, PieceRow, PrintedBadge, ShipJob, StartNext } from "@/components/admin/print-queue";
import { Badge } from "@/components/ui/primitives";
import { listFilaments } from "@/lib/data/filament";
import { listOrders } from "@/lib/data/orders";
import { baseTextsOf, listPrintJobs } from "@/lib/data/print-jobs";
import { shortFor } from "@/lib/filament";
import { printAlarmKey, printLiveKey } from "@/lib/admin-auth";
import { getPrintBot, printBotConnected } from "@/lib/print-alerts";
import { todayInIndia } from "@/lib/pay-details";
import { alarmName, type AlarmReport, allPrinted, byPriority, isActiveJob, needsOwner, printedCount, PRINTERS, queueFor, type PrintJob, type PrintPiece, type QueueEntry } from "@/lib/print-queue";
import { canPlanShipping, shipByNote } from "@/lib/ship-by";
import { formatDay } from "@/lib/delivery";
import { orderNo } from "@/lib/utils";

/** Where the Print alarm app sends Stop, Later, Printing again and Done for this print (lib/print-queue.ts AlarmReport). */
function alarmReport(jobKey: string, pieceKey: string): AlarmReport | undefined {
  const key = printAlarmKey(`${jobKey}/${pieceKey}`);
  const live = printLiveKey();
  const site = process.env.SITE_URL ? new URL(process.env.SITE_URL).host : "";
  return key && site ? { site, key, ...(live ? { live } : {}) } : undefined;
}

export const dynamic = "force-dynamic";
// Going back to this tab within 30 s shows it at once; any save in admin clears it (owner, 17 Dec 2026: "don't want laggy").
export const unstable_dynamicStaleTime = 30;

/**
 * Admin → Orders → Print queue. On top what each printer does now, with the
 * buttons that matter; below one short row per figurine that opens to its
 * parts (owner, 17 Dec 2026: "separate parts of same figurine should be in 1
 * group"; 18 Dec: "It looks messy make it easy to manage").
 */
export default async function PrintQueuePage() {
  const [jobs, orders, bot, stock] = await Promise.all([listPrintJobs(), listOrders(500), getPrintBot(), listFilaments()]);
  const botOn = printBotConnected(bot);
  const today = todayInIndia();
  const active = jobs.filter(isActiveJob).sort(byPriority);
  const shipped = jobs.filter((j) => !isActiveJob(j)).reverse().slice(0, 30);
  const waiting = active.filter(needsOwner);
  const orderOptions = (job: PrintJob) =>
    orders
      .filter((o) => canPlanShipping(o.status) || o.id === job.orderId)
      .map((o) => ({ id: o.id, label: `${orderNo(o.orderNumber)} · ${o.customerName || o.shipping?.name || "No name"} · ${o.productName}${baseTextsOf(o).length ? ` · “${baseTextsOf(o).join("”, “")}”` : ""}` }));

  /** What to print after this part, for its finish alarm (owner, 17 Dec 2026: "so i can print next once running print completes"). */
  const nextAfter = (p: PrintPiece) => {
    const next = p.state === "printing" && p.printer ? queueFor(active, p.printer, ["ready"])[0] : undefined;
    return next && alarmName(next.job.name, next.piece.name);
  };

  const link = ({ job, piece }: QueueEntry) => (
    <a href={`#job-${job.key}`} className="font-semibold underline underline-offset-4">{job.name}: {piece.name}</a>
  );

  const card = (job: PrintJob, done = false) => {
    const note = !done && job.shipBy ? shipByNote(job.shipBy, today) : null;
    const ready = allPrinted(job.pieces);
    return (
      <JobCard
        key={job.id}
        jobKey={job.key}
        name={job.name}
        line={<>{job.sizeMm ? `${job.sizeMm / 10} cm ` : ""}{job.orderNumber != null && <span className="font-mono font-bold text-foreground" data-testid="job-order">{orderNo(job.orderNumber)}</span>}</>}
        badges={
          <>
            <PrintedBadge printed={printedCount(job.pieces)} total={job.pieces.length} urgent={job.urgent} done={done} />
            {note && <Badge tone={note.tone}>{note.text}</Badge>}
            {!done && job.pieces.some((p) => p.state === "printing") && <Badge tone="accent">Printing</Badge>}
            {!done && needsOwner(job) && <Badge tone="sun">Waiting for you</Badge>}
            {!done && job.orderNumber == null && <Badge tone="sun">No order</Badge>}
          </>
        }
      >
        {/* The date is the order's, set in Orders (owner, 17 Dec 2026: "take print queue ship by from orders tab ship by"). */}
        {!done && job.orderNumber != null && job.shipBy && (
          <p className="pt-2 text-sm" data-testid="job-ship-by">
            Ship by <b>{formatDay(new Date(`${job.shipBy}T00:00:00Z`))}</b>{" "}
            <Link prefetch={false} href="/admin/orders?status=to_ship" className="text-muted-foreground underline underline-offset-4">change in Orders</Link>
          </p>
        )}
        {!done && job.orderNumber == null && (
          <div className="space-y-1 pt-2">
            <LinkOrder jobId={job.id} name={job.name} linked={null} orders={orderOptions(job)} />
            <p className="text-xs text-muted-foreground">Choose its order to get the ship date from Orders.</p>
          </div>
        )}
        <div className="divide-y divide-border">
          {job.pieces.map((p) => <PieceRow key={p.id} piece={p} jobName={job.name} short={done ? [] : shortFor(p.grams, stock)} />)}
        </div>
        {!done && ready && <ShipJob jobId={job.id} name={job.name} linked={job.orderNumber != null} />}
        <TapDetails
          className="mt-2 border-t border-border pt-3"
          summaryClassName="cursor-pointer text-sm font-semibold"
          summaryLabel={`Edit ${job.name}`}
          summary={<>Edit<span className="font-normal text-muted-foreground"> · order, urgent, parts</span></>}
        >
          <div className="mt-3 space-y-3">
            {!done && job.orderNumber == null && <ShipByField save={setJobShipByAction.bind(null, job.id)} label={job.name} value={job.shipBy} fallback={job.defaultShipBy} today={today} toShip />}
            <JobControls
              jobId={job.id}
              name={job.name}
              urgent={job.urgent}
              linked={job.orderNumber != null ? job.orderId : null}
              shipped={done}
              allPrinted={ready}
              orders={done || job.orderNumber != null ? orderOptions(job) : []}
              pieces={job.pieces.map((p) => ({ id: p.id, name: p.name }))}
            />
            {!done && <AddPieceForm jobId={job.id} />}
          </div>
        </TapDetails>
      </JobCard>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-bold tracking-wider text-accent uppercase">Orders</p>
        <h1 className="text-3xl font-extrabold">Print queue</h1>
      </div>

      <section id="now" className="grid scroll-mt-28 items-start gap-3 sm:scroll-mt-40 lg:grid-cols-2" aria-label="Printers" data-testid="print-strip">
        {PRINTERS.map((printer) => {
          const now = queueFor(active, printer, ["printing"]);
          const [next, ...after] = queueFor(active, printer, ["ready"]);
          return (
            <div key={printer} className="space-y-3 rounded-2xl border border-border bg-surface p-4 shadow-[var(--shadow-soft)]" data-testid={`printer-${printer}`}>
              <h2 className="flex items-center gap-2 text-lg font-extrabold">{printer} <Badge tone={now.length ? "accent" : "default"}>{now.length ? "Printing" : "Free"}</Badge></h2>
              {now.map((e) => <NowPrinting key={e.piece.id} piece={e.piece} jobKey={e.job.key} jobName={e.job.name} next={nextAfter(e.piece)} report={alarmReport(e.job.key, e.piece.key)} />)}
              {now.length === 0 && next && <StartNext piece={next.piece} label={`${next.job.name}: ${next.piece.name}`} short={shortFor(next.piece.grams, stock)} />}
              {now.length === 0 && !next && <p className="text-sm text-muted-foreground">Nothing is ready to print yet.</p>}
              {now.length > 0 && next && <p className="border-t border-border pt-3 text-sm"><span className="text-muted-foreground">Next:</span> {link(next)}{after.length > 0 && <span className="text-muted-foreground"> · {after.length} more ready</span>}</p>}
            </div>
          );
        })}
        {waiting.length > 0 && (
          <p className="rounded-2xl bg-sun-soft px-4 py-3 text-sm lg:col-span-2" data-testid="print-waiting">
            <b>Waiting for you:</b>{" "}
            {waiting.map((j, i) => <span key={j.id}>{i > 0 && ", "}<a href={`#job-${j.key}`} className="underline underline-offset-4">{j.name}</a></span>)}
          </p>
        )}
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-xl font-extrabold">Figurines ({active.length})</h2>
          <p className="text-sm text-muted-foreground">Most urgent first. Tap one to see its parts.</p>
        </div>
        {active.length === 0 && <p className="text-sm text-muted-foreground">Nothing here yet. Open an order and tap “Add to print queue”.</p>}
        <div className="grid items-start gap-3 lg:grid-cols-2">{active.map((j) => card(j))}</div>
        <TapDetails summaryClassName="cursor-pointer text-sm font-semibold" summary="Add a figurine without an order">
          <div className="mt-3"><NewJobForm /></div>
        </TapDetails>
      </section>

      {shipped.length > 0 && (
        <TapDetails summaryClassName="cursor-pointer text-sm font-semibold" summary={<>Shipped or closed ({shipped.length})</>}>
          <div className="mt-3 grid items-start gap-3 lg:grid-cols-2">{shipped.map((j) => card(j, true))}</div>
        </TapDetails>
      )}

      <TapDetails summaryClassName="cursor-pointer text-sm font-semibold" summary={`Print messages on Telegram (${botOn ? "on" : "off"})`}>
        <div className="mt-3"><PrintBotSetup username={bot.telegramBotUsername} connected={botOn} /></div>
      </TapDetails>
    </div>
  );
}
