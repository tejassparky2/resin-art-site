"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { AlarmClock, Box, Check, ChevronDown, FolderOpen, MoreHorizontal, Play, Plus, Printer as PrinterIcon, Trash2, Truck } from "lucide-react";
import {
  addJobAction,
  addOrderToPrintAction,
  addPieceAction,
  continuePauseAction,
  failPieceAction,
  linkJobAction,
  removeJobAction,
  removePieceAction,
  setJobUrgentAction,
  setPieceStartAction,
  setPieceStateAction,
  setJobShippedAction,
} from "@/app/admin/print-actions";
import { TapDetails } from "@/components/admin/load-on-tap";
import { Button, buttonClass } from "@/components/ui/button";
import { Badge, Input, Select, Spinner } from "@/components/ui/primitives";
import { alarmPlanLink, type AlarmReport, clockDay, currentAlarmMark, clockTime, finishAlarmLink, hoursLabel, PIECE_STATE_LABEL, PIECE_STATES, PRINTERS, printTimes, swapText, toIstInput, type AlarmMark, type PieceState, type PrintLive, type PrintPause, type PrintPiece } from "@/lib/print-queue";
import { usedByTime } from "@/lib/filament";
import { printedHours } from "@/lib/maintenance";
import { useAdminAction } from "@/lib/use-admin-action";
import { cn, formatIst } from "@/lib/utils";

const Problem = ({ text }: { text: string }) => (text ? <p className="w-full text-xs font-medium text-destructive" role="alert">{text}</p> : null);

/** Easy to hit with a thumb. */
const TAP = "h-11 px-5 text-base sm:h-9 sm:px-4 sm:text-sm";

const TONE: Record<PieceState, string> = {
  making: "bg-muted",
  fix: "bg-muted",
  waiting_owner: "bg-sun-soft",
  ready: "bg-primary-soft",
  printing: "bg-accent-soft",
  printed: "bg-mint-soft",
  ask: "bg-sun-soft",
};

const swap = (p: PrintPause) => (swapText(p) ? `. ${swapText(p)}` : "");

/** A time that was recorded by a tap, with a way to put it right. Typed in India time. */
function TimeEditor({ label, text, value, busy, onSave, onUndo }: { label: string; text: string; value: Date | null; busy: boolean; onSave: (raw: string, done: () => void) => void; onUndo?: () => void }) {
  const [open, setOpen] = useState(false);
  const [raw, setRaw] = useState("");
  if (!open) {
    return (
      <p className="flex flex-wrap items-center gap-x-3 text-sm">
        {text}
        <button type="button" disabled={busy} onClick={() => { setRaw(value ? toIstInput(value) : ""); setOpen(true); }} aria-label={`Change: ${label}`} className="cursor-pointer py-1 font-semibold text-accent underline underline-offset-4">
          {value ? "Change" : "Set"}
        </button>
        {onUndo && <button type="button" disabled={busy} onClick={onUndo} aria-label={`Undo: ${label}`} className="cursor-pointer py-1 text-muted-foreground underline underline-offset-4">Undo</button>}
      </p>
    );
  }
  return (
    <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); onSave(raw, () => setOpen(false)); }}>
      <Input type="datetime-local" value={raw} onChange={(e) => setRaw(e.currentTarget.value)} required aria-label={label} className="h-9 w-56 text-sm" />
      <Button type="submit" size="sm" disabled={busy}>Save</Button>
      <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
    </form>
  );
}

/** The print failed: how much of each colour it used up, then it's ready to print again. */
function FailedForm({ piece, label }: { piece: PrintPiece; label: string }) {
  const { run, busy, error } = useAdminAction();
  const [used, setUsed] = useState<Record<string, string> | null>(null);
  const [hours, setHours] = useState("");
  const colours = Object.keys(piece.grams);
  if (!used) {
    return (
      <button
        type="button"
        onClick={() => {
          const now = new Date();
          setHours(String(printedHours(piece, now)));
          setUsed(Object.fromEntries(Object.entries(usedByTime(piece, now)).map(([c, g]) => [c, String(g)])));
        }}
        aria-label={`Print failed: ${label}`}
        className="cursor-pointer py-1 text-sm text-muted-foreground underline underline-offset-4"
      >
        Print failed
      </button>
    );
  }
  return (
    <form className="space-y-2 rounded-xl bg-muted p-3 text-sm" onSubmit={(e) => { e.preventDefault(); run(() => failPieceAction(piece.id, used, hours), () => setUsed(null)); }}>
      {colours.length > 0 ? (
        <>
          <p>Grams to take off your stock. Filled in from how long it printed, so change them if you know better.</p>
          {colours.map((c) => (
            <label key={c} className="flex items-center justify-between gap-3 sm:max-w-72">
              {c}
              <span className="flex items-center gap-1.5"><Input value={used[c] ?? ""} onChange={(e) => setUsed({ ...used, [c]: e.currentTarget.value })} inputMode="decimal" aria-label={`Grams of ${c} used`} className="h-11 w-20 text-base sm:h-9 sm:text-sm" /> g</span>
            </label>
          ))}
        </>
      ) : (
        <p>Its filament isn&apos;t known, so nothing comes off your stock.</p>
      )}
      <label className="flex items-center justify-between gap-3 sm:max-w-72">
        Hours it printed
        <span className="flex items-center gap-1.5"><Input value={hours} onChange={(e) => setHours(e.currentTarget.value)} inputMode="decimal" aria-label="Hours it printed" className="h-11 w-20 text-base sm:h-9 sm:text-sm" /> h</span>
      </label>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={busy}>Failed, print again</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setUsed(null)}>Cancel</Button>
      </div>
      <Problem text={error} />
    </form>
  );
}

const everyMinute = (tick: () => void) => {
  const t = setInterval(tick, 60_000);
  return () => clearInterval(t);
};
/** The current minute on an Android phone, 0 anywhere else (the alarm app is Android only). */
const useAndroidMinute = () => useSyncExternalStore(everyMinute, () => (/Android/i.test(navigator.userAgent) ? Math.floor(Date.now() / 60_000) : 0), () => 0);

/** The clock to the minute on this device, 0 until the page is ready. */
const useNow = () => useSyncExternalStore(everyMinute, () => Math.floor(Date.now() / 60_000) * 60_000, () => 0);

/** What he tapped on the ringing alarm: Stop = at the printer now, Later = out, swaps when he's back. */
function AlarmMarkLine({ mark }: { mark: AlarmMark }) {
  const at = clockTime(new Date(mark.at));
  const text = mark.kind === "later" ? (mark.h === null ? `Later: you'll take it off when you're back (tapped ${at})` : `Later: you'll swap when you're back (tapped ${at})`) : mark.h === null ? `Taking it off (Stop ${at})` : `Swapping now (Stop ${at})`;
  return <p className={cn("mt-1 text-sm font-semibold", mark.kind === "later" ? "text-destructive" : "text-foreground")} data-testid="alarm-mark">{text}</p>;
}

/** What the printer itself says, from the bridge on the PC; its times are already in the pause and finish above. */
function LiveLine({ live }: { live: PrintLive }) {
  const what = live.status === "paused" ? `Stopped${live.pausedAt ? ` at ${clockTime(new Date(live.pausedAt))}` : ""}` : live.status === "finished" ? "Finished" : live.status === "cancelled" ? "Cancelled on the printer" : "Printing";
  const layer = live.layer ? `, layer ${live.layer}${live.layers ? ` of ${live.layers}` : ""}` : "";
  return (
    <p className={cn("text-sm", live.status === "cancelled" ? "text-destructive" : "text-muted-foreground")} data-testid="printer-live">
      Printer: {what}{layer}. From the printer at {clockTime(new Date(live.at))}.
    </p>
  );
}

/** Hands the pauses and the finish of this print to the owner's alarm app. A plain link: Chrome ignores it from scripts. */
function SetAlarms({ piece, jobKey, jobName, label, next, report }: { piece: PrintPiece; jobKey: string; jobName: string; label: string; next?: string; report?: AlarmReport }) {
  const minute = useAndroidMinute();
  if (!minute) return null;
  const now = new Date(minute * 60_000);
  const look = cn(buttonClass("outline", "sm"), TAP, "w-full");
  const plan = alarmPlanLink(jobKey, jobName, piece, now, next, report);
  if (plan) {
    return (
      <a href={plan.href} className={look} aria-label={`Set ${plan.count > 1 ? "alarms" : "alarm"} for ${label}`} data-testid="set-alarms">
        <AlarmClock /> {plan.count > 1 ? `Set ${plan.count} alarms` : "Set alarm"}
      </a>
    );
  }
  // No pause left: the finish time is sure now.
  const finish = finishAlarmLink(jobKey, jobName, piece, next, now, report);
  return finish && (
    <a href={finish} className={look} aria-label={`Set finish alarm for ${label}`} data-testid="set-finish-alarm">
      <AlarmClock /> Set finish alarm
    </a>
  );
}

function StatusSelect({ piece, label, busy, set }: { piece: PrintPiece; label: string; busy: boolean; set: (s: PieceState) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 text-sm">
      Status
      <Select
        value={piece.state}
        disabled={busy}
        onChange={(e) => {
          const to = e.currentTarget.value as PieceState;
          // A wrong tap here would lose the start time, and the pause time with it.
          if (piece.state === "printing" && piece.startedAt && to !== "printed" && !window.confirm(`Take “${label}” off Printing? Its start time and pause times will be cleared.`)) return;
          set(to);
        }}
        aria-label={`Status of ${label}`}
        className={cn("h-11 w-44 text-sm sm:h-9", TONE[piece.state])}
      >
        {PIECE_STATES.map((s) => <option key={s} value={s}>{PIECE_STATE_LABEL[s]}</option>)}
      </Select>
    </label>
  );
}

const Short = ({ short }: { short: string[] }) => short.length > 0 && (
  <p className="text-xs font-medium text-destructive" data-testid="filament-short">Not enough on one spool: {short.join("; ")}</p>
);

/**
 * What a printer is doing: the next moment in big, the one or two buttons that
 * matter now, and everything else under More (owner, 18 Dec 2026: "It looks
 * messy make it easy to manage").
 */
export function NowPrinting({ piece, jobKey, jobName, next, short = [], report }: { piece: PrintPiece; jobKey: string; jobName: string; /** What this printer does after this part, for the finish alarm. */ next?: string; short?: string[]; /** Where the alarm app tells his taps. */ report?: AlarmReport }) {
  const { run, busy, error } = useAdminAction();
  const now = useNow();
  const set = (state: PieceState) => run(() => setPieceStateAction(piece.id, state));
  const label = `${jobName}: ${piece.name}`;
  const times = printTimes(piece);
  const pause = times?.next ?? null;
  const later = times?.pauses.filter((p) => p !== pause && !p.continuedAt) ?? [];
  const before = times?.pauses.filter((p) => p.continuedAt) ?? [];
  const atPause = pause !== null && now >= pause.at.getTime();
  const over = !pause && times?.finish != null && now >= times.finish.getTime();
  // His last tap on the ringing alarm (Print alarm 3.3), for this pause or the finish.
  const mark = currentAlarmMark(piece);
  const goOn = (h: number, primary: boolean) => (
    <Button type="button" size="sm" variant={primary ? "primary" : "outline"} className={cn(TAP, "w-full")} disabled={busy} onClick={() => run(() => continuePauseAction(piece.id, h))} aria-label={`Continued after the pause at ${hoursLabel(h)}, ${label}`}>
      <Play /> Continued
    </Button>
  );

  return (
    <div className="space-y-3" data-testid="now-printing">
      <p className="font-semibold">{label} {busy && <Spinner className="ml-1 inline-block size-4" />}</p>

      {pause ? (
        <div className={cn("rounded-2xl px-4 py-3", atPause ? "bg-accent-soft" : "bg-sun-soft")} data-testid="next-pause">
          <p className="text-sm">{atPause ? "Paused since" : "Pause at"}</p>
          <p className="text-3xl leading-tight font-extrabold">{clockTime(pause.at)} <span className="text-sm font-normal text-muted-foreground">{clockDay(pause.at)}</span></p>
          <p className="mt-1">{swapText(pause) || `${hoursLabel(pause.h)} after start`}</p>
          {mark && <AlarmMarkLine mark={mark} />}
        </div>
      ) : times?.finish ? (
        <div className={cn("rounded-2xl px-4 py-3", over ? "bg-mint-soft" : "bg-muted")} data-testid="finish">
          <p className="text-sm">{over ? "Should be done since" : "Done at"}</p>
          <p className="text-3xl leading-tight font-extrabold">{clockTime(times.finish)} <span className="text-sm font-normal text-muted-foreground">{clockDay(times.finish)}</span></p>
          {mark && <AlarmMarkLine mark={mark} />}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{piece.startedAt ? "How long it takes isn't known." : "Set its start time under More."}</p>
      )}
      {pause && times?.finish && <p className="text-sm text-muted-foreground">Done about {clockTime(times.finish)}, {clockDay(times.finish)}</p>}
      {piece.live && <LiveLine live={piece.live} />}
      <Short short={short} />

      <div className="grid gap-2 empty:hidden sm:max-w-md sm:auto-cols-fr sm:grid-flow-col">
        {atPause && goOn(pause.h, true)}
        {!atPause && !over && <SetAlarms piece={piece} jobKey={jobKey} jobName={jobName} label={label} next={next} report={report} />}
        {!pause && (
          <Button type="button" size="sm" variant={over ? "primary" : "outline"} className={cn(TAP, "w-full")} disabled={busy} onClick={() => set("printed")} aria-label={`Mark ${label} printed`}><Check /> Printed</Button>
        )}
      </div>

      <TapDetails className="text-sm" summaryClassName="cursor-pointer py-1 font-semibold text-muted-foreground" summaryLabel={`More for ${label}`} summary="More">
        <div className="mt-2 space-y-3 rounded-2xl bg-muted/60 p-3">
          <TimeEditor
            label={`Start time of ${label}`}
            text={piece.startedAt ? `Started ${clockTime(new Date(piece.startedAt))}, ${clockDay(new Date(piece.startedAt))}` : "Start time"}
            value={piece.startedAt ? new Date(piece.startedAt) : null}
            busy={busy}
            onSave={(raw, done) => run(() => setPieceStartAction(piece.id, raw), done)}
          />
          {before.map((p) => (
            <div key={p.h} data-testid="print-pause">
              <TimeEditor
                label={`Continued time of the pause at ${hoursLabel(p.h)}, ${label}`}
                text={`Pause at ${hoursLabel(p.h)}: continued ${clockTime(p.continuedAt!)}`}
                value={p.continuedAt}
                busy={busy}
                onSave={(raw, done) => run(() => continuePauseAction(piece.id, p.h, raw), done)}
                onUndo={() => run(() => continuePauseAction(piece.id, p.h, "undo"))}
              />
            </div>
          ))}
          {later.map((p) => <p key={p.h} data-testid="print-pause">Then a pause {p.about && "about "}{clockTime(p.at)}, {clockDay(p.at)}{swap(p)}</p>)}
          {/* The printer stopped earlier than its slicer said. */}
          {pause && !atPause && goOn(pause.h, false)}
          {pause && <Button type="button" size="sm" variant="outline" className={cn(TAP, "w-full")} disabled={busy} onClick={() => set("printed")} aria-label={`Mark ${label} printed`}><Check /> Printed</Button>}
          <StatusSelect piece={piece} label={label} busy={busy} set={set} />
          <FailedForm piece={piece} label={label} />
          <p className="text-xs text-muted-foreground">Changed a time? Tap the alarm button again. Stop, Later, Printing again and Done on the Print alarm app (3.3 or later) come here by themselves.</p>
        </div>
      </TapDetails>
      <Problem text={error} />
    </div>
  );
}

/** The next part for a printer that has nothing to do. */
export function StartNext({ piece, label, short = [] }: { piece: PrintPiece; label: string; short?: string[] }) {
  const { run, busy, error } = useAdminAction();
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0"><span className="text-sm text-muted-foreground">Next</span><br /><b>{label}</b>{piece.hours ? <span className="text-sm text-muted-foreground"> · {hoursLabel(piece.hours)}</span> : null}</p>
        <Button type="button" size="sm" className={cn(TAP, "shrink-0")} disabled={busy} onClick={() => run(() => setPieceStateAction(piece.id, "printing"))} aria-label={`Start next: ${label}`}><Play /> Start</Button>
      </div>
      <Short short={short} />
      <Problem text={error} />
    </div>
  );
}

/** One part of a figurine: its name, and the one thing to do with it. The rest is behind the dots. */
export function PieceRow({ piece, jobName, removable, short = [] }: { piece: PrintPiece; jobName?: string; removable?: boolean; /** Colours with too little on one open spool. */ short?: string[] }) {
  const { run, busy, error } = useAdminAction();
  const [more, setMore] = useState(false);
  const set = (state: PieceState, done?: () => void) => run(() => setPieceStateAction(piece.id, state), done);
  const label = jobName ? `${jobName}: ${piece.name}` : piece.name;
  const printed = piece.state === "printed";

  return (
    <div className="space-y-2 py-2.5" data-testid="print-piece" data-state={piece.state}>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className={cn("text-sm font-semibold", printed && "text-muted-foreground")}>{piece.name}</p>
          <p className="text-xs text-muted-foreground">
            {[piece.printer ?? "No printer set", piece.hours ? hoursLabel(piece.hours) : "", piece.pauses.length ? `${piece.pauses.length} pause${piece.pauses.length > 1 ? "s" : ""}` : ""].filter(Boolean).join(" · ")}
          </p>
        </div>
        {busy && <Spinner className="size-4" />}
        {piece.state === "ready" ? (
          <Button
            type="button"
            size="sm"
            className="h-10 shrink-0 px-4"
            disabled={busy}
            // Its pause time and alarm button are at the top of the print page.
            onClick={() => set("printing", () => document.getElementById("now")?.scrollIntoView({ behavior: "smooth" }))}
            aria-label={`Start printing ${label}`}
          >
            <Play /> Start
          </Button>
        ) : (
          <Badge tone={printed ? "mint" : piece.state === "printing" ? "accent" : piece.state === "waiting_owner" || piece.state === "ask" ? "sun" : "default"}>
            {printed && <Check />} {PIECE_STATE_LABEL[piece.state]}
          </Badge>
        )}
        <button type="button" onClick={() => setMore(!more)} aria-expanded={more} aria-label={`More for ${label}`} className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-muted">
          <MoreHorizontal className="size-5" />
        </button>
      </div>
      {piece.why && piece.state !== "printing" && !printed && <p className="text-sm text-accent">{piece.why}</p>}
      {piece.state === "ready" && <Short short={short} />}
      {more && (
        <div className="space-y-3 rounded-2xl bg-muted/60 p-3 text-sm">
          <StatusSelect piece={piece} label={label} busy={busy} set={set} />
          {printed && piece.printedAt && <p className="text-muted-foreground">Printed {formatIst(new Date(piece.printedAt))}</p>}
          {!printed && piece.state !== "printing" && piece.pauses.length > 0 && (
            <ul className="space-y-1" data-testid="print-pauses">
              {piece.pauses.map((p) => <li key={p.h}>Pause {hoursLabel(p.h)} after start{swap(p)}</li>)}
            </ul>
          )}
          {piece.fileKey && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {/* Opens the file on the owner's PC (y3dprint:// handler there); a phone can't. */}
              <a href={`y3dprint://open/${piece.fileKey}`} className="hidden items-center gap-1.5 font-semibold text-accent underline underline-offset-4 pointer-fine:inline-flex" data-testid="open-model">
                <Box className="size-4" /> Open 3D model
              </a>
              <a href={`y3dprint://show/${piece.fileKey}`} className="hidden items-center gap-1.5 text-muted-foreground underline underline-offset-4 pointer-fine:inline-flex">
                <FolderOpen className="size-4" /> Show in folder
              </a>
              <span className="text-muted-foreground pointer-fine:hidden">File ready: open it on your PC</span>
            </div>
          )}
          {removable && (
            <button
              type="button"
              disabled={busy}
              aria-label={`Remove piece ${label}`}
              onClick={() => window.confirm(`Remove “${label}” from the print queue?`) && run(() => removePieceAction(piece.id))}
              className="inline-flex cursor-pointer items-center gap-1 text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="size-3.5" /> Remove this part
            </button>
          )}
        </div>
      )}
      <Problem text={error} />
    </div>
  );
}

/** A figurine in one short row; a tap opens its parts. A link to #job-<key> (from Telegram, or on the page) opens it too. */
export function JobCard({ jobKey, name, line, badges, children }: { jobKey: string; name: string; line: React.ReactNode; badges: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(false);
  const id = `job-${jobKey}`;
  useEffect(() => {
    const look = () => {
      if (window.location.hash !== `#${id}`) return;
      setSeen(true);
      setOpen(true);
      setTimeout(() => document.getElementById(id)?.scrollIntoView(), 50);
    };
    const t = setTimeout(look, 0);
    window.addEventListener("hashchange", look);
    return () => {
      clearTimeout(t);
      window.removeEventListener("hashchange", look);
    };
  }, [id]);
  return (
    <article id={id} className="scroll-mt-28 rounded-2xl border border-border bg-surface shadow-[var(--shadow-soft)] sm:scroll-mt-40" data-testid="print-job">
      <button type="button" onClick={() => { setSeen(true); setOpen(!open); }} aria-expanded={open} aria-controls={`${id}-box`} className="flex w-full cursor-pointer items-center gap-3 p-4 text-left" data-testid="job-open">
        <span className="min-w-0 flex-1 space-y-1.5">
          <span className="block">
            <b>{name}</b> <span className="text-sm text-muted-foreground">{line}</span>
          </span>
          <span className="flex flex-wrap gap-1.5">{badges}</span>
        </span>
        <ChevronDown className={cn("size-5 shrink-0 text-muted-foreground transition", open && "rotate-180")} />
      </button>
      <div id={`${id}-box`} hidden={!open} className="border-t border-border px-4 pt-1 pb-4">{seen && children}</div>
    </article>
  );
}

export function AddPieceForm({ jobId }: { jobId: string }) {
  const { run, busy, error } = useAdminAction();
  const [name, setName] = useState("");
  const [printer, setPrinter] = useState("U1");
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => addPieceAction(jobId, name, printer), () => setName(""));
      }}
    >
      <Input value={name} onChange={(e) => setName(e.currentTarget.value)} placeholder="Add a part, e.g. Wand" maxLength={60} required aria-label="New piece name" className="h-9 min-w-0 flex-1 text-sm sm:max-w-64" />
      <Select value={printer} onChange={(e) => setPrinter(e.currentTarget.value)} aria-label="Printer for the new piece" className="h-9 w-20 text-sm">
        {PRINTERS.map((p) => <option key={p}>{p}</option>)}
      </Select>
      <Button type="submit" size="sm" variant="outline" disabled={busy}><Plus /> Add</Button>
      <Problem text={error} />
    </form>
  );
}

/** Which order a figurine is for: its ship date and base text come from there. */
export function LinkOrder({ jobId, name, linked, orders }: { jobId: string; name: string; linked: string | null; orders: { id: string; label: string }[] }) {
  const { run, busy, error } = useAdminAction();
  return (
    <>
      <Select value={linked ?? ""} disabled={busy} onChange={(e) => { const id = e.currentTarget.value; run(() => linkJobAction(jobId, id)); }} aria-label={`Order for ${name}`} className="h-9 w-full text-sm sm:w-72">
        <option value="">No order linked</option>
        {orders.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </Select>
      <Problem text={error} />
    </>
  );
}

const askShipped = (name: string, linked: boolean) => window.confirm(`Mark “${name}” shipped?${linked ? " The customer's order page will say it's on its way." : ""}`);

/** Every part is printed: the one thing left to do with a figurine. */
export function ShipJob({ jobId, name, linked }: { jobId: string; name: string; linked: boolean }) {
  const { run, busy, error } = useAdminAction();
  return (
    <div className="pt-2">
      <Button type="button" size="sm" className={cn(TAP, "w-full sm:w-auto")} disabled={busy} onClick={() => askShipped(name, linked) && run(() => setJobShippedAction(jobId, true))}><Truck /> Mark shipped</Button>
      <Problem text={error} />
    </div>
  );
}

export function JobControls({ jobId, name, urgent, linked, shipped, allPrinted, orders, pieces }: {
  jobId: string;
  name: string;
  urgent: boolean;
  /** Linked order's id, if any. */
  linked: string | null;
  shipped: boolean;
  allPrinted: boolean;
  orders: { id: string; label: string }[];
  pieces: { id: string; name: string }[];
}) {
  const { run, busy, error } = useAdminAction();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border border-border px-3 text-sm font-semibold">
        <input type="checkbox" checked={urgent} disabled={busy} onChange={(e) => { const on = e.currentTarget.checked; run(() => setJobUrgentAction(jobId, on)); }} className="size-4 accent-[var(--primary)]" aria-label={`${name} is urgent`} /> Urgent
      </label>
      {orders.length > 0 && <LinkOrder jobId={jobId} name={name} linked={linked} orders={orders} />}
      {shipped ? (
        !linked && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => run(() => setJobShippedAction(jobId, false))}>Not shipped</Button>
      ) : (
        !allPrinted && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => askShipped(name, linked !== null) && run(() => setJobShippedAction(jobId, true))}><Truck /> Mark shipped</Button>
      )}
      <button
        type="button"
        disabled={busy}
        aria-label={`Remove ${name} from the print queue`}
        title="Remove the whole figurine"
        onClick={() => window.confirm(`Remove “${name}” and all its pieces from the print queue? The order stays.`) && run(() => removeJobAction(jobId))}
        className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-destructive"
      >
        <Trash2 className="size-4" />
      </button>
      {pieces.length > 1 && (
        <Select
          value=""
          disabled={busy}
          onChange={(e) => {
            const p = pieces.find((x) => x.id === e.currentTarget.value);
            if (p && window.confirm(`Remove “${p.name}” from “${name}”?`)) run(() => removePieceAction(p.id));
          }}
          aria-label={`Remove a part of ${name}`}
          className="h-9 w-44 text-sm"
        >
          <option value="">Remove a part…</option>
          {pieces.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
      )}
      {busy && <Spinner className="size-4" />}
      <Problem text={error} />
    </div>
  );
}

export function NewJobForm() {
  const { run, busy, error } = useAdminAction();
  const [name, setName] = useState("");
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => addJobAction(name), () => setName(""));
      }}
    >
      <Input value={name} onChange={(e) => setName(e.currentTarget.value)} placeholder="Something without an order, e.g. Sample dog" maxLength={80} required aria-label="New job name" className="h-10 min-w-0 flex-1 text-sm sm:max-w-80" />
      <Button type="submit" size="sm" variant="outline" disabled={busy}><Plus /> Add figurine</Button>
      <Problem text={error} />
    </form>
  );
}

/** In an order's box, when nothing is in the queue for it yet. */
export function AddOrderToPrint({ orderId, unlinked }: { orderId: string; unlinked: { id: string; name: string }[] }) {
  const { run, busy, error } = useAdminAction();
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="add-to-print">
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => run(() => addOrderToPrintAction(orderId))}><PrinterIcon /> Add to print queue</Button>
      {unlinked.length > 0 && (
        <Select value="" disabled={busy} onChange={(e) => { const id = e.currentTarget.value; if (id) run(() => linkJobAction(id, orderId)); }} aria-label="Use a job already in the queue" className="h-9 w-full text-sm sm:w-64">
          <option value="">or pick one already in the queue</option>
          {unlinked.map((j) => <option key={j.id} value={j.id}>{j.name}</option>)}
        </Select>
      )}
      {busy && <Spinner className="size-4" />}
      <Problem text={error} />
    </div>
  );
}

export const PrintedBadge = ({ printed, total, urgent, done }: { printed: number; total: number; urgent: boolean; /** Already sent. */ done?: boolean }) => (
  <>
    {urgent && <Badge tone="danger">Urgent</Badge>}
    <Badge tone={total > 0 && printed === total ? "mint" : "default"} data-testid="printed-badge">
      <PrinterIcon /> {total > 0 && printed === total && !done ? "Ready to ship" : `${printed}/${total} printed`}
    </Badge>
  </>
);
