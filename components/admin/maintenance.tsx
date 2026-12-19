"use client";

import { useState } from "react";
import { Check, Plus } from "lucide-react";
import { addHoursAction, removeHoursAction, serviceDoneAction, undoServiceAction } from "@/app/admin/shipping-actions";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/primitives";
import { PRINTERS } from "@/lib/print-queue";
import { useAdminAction } from "@/lib/use-admin-action";

const Problem = ({ text }: { text: string }) => (text ? <p className="text-sm font-medium text-destructive" role="alert">{text}</p> : null);

export function DoneForm({ printer, kind, label, today }: { printer: string; kind: string; label: string; today: string }) {
  const { run, busy, error } = useAdminAction();
  const [day, setDay] = useState(today);
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (window.confirm(`${label} maintenance of the ${printer} done? Its hours start again from 0.`)) run(() => serviceDoneAction(printer, kind, day));
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Input type="date" value={day} max={today} onChange={(e) => setDay(e.currentTarget.value)} required aria-label={`Day ${label} was done`} className="h-11 w-40 text-base sm:h-9 sm:text-sm" />
        <Button type="submit" size="sm" className="h-11 px-5 sm:h-9" disabled={busy} aria-label={`${label} done`}><Check /> Done</Button>
      </div>
      <Problem text={error} />
    </form>
  );
}

export function RemoveButton({ id, what, kind }: { id: string; what: string; kind: "hours" | "service" }) {
  const { run, busy, error } = useAdminAction();
  return (
    <>
      <button type="button" disabled={busy} aria-label={`Remove: ${what}`} onClick={() => window.confirm(`Remove “${what}”?`) && run(() => (kind === "hours" ? removeHoursAction(id) : undoServiceAction(id)))} className="cursor-pointer py-1 text-muted-foreground underline underline-offset-4">
        Remove
      </button>
      <Problem text={error} />
    </>
  );
}

export function AddHoursForm() {
  const { run, busy, error } = useAdminAction();
  const [printer, setPrinter] = useState<string>("U1");
  const [hours, setHours] = useState("");
  const [what, setWhat] = useState("");
  return (
    <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); run(() => addHoursAction(printer, hours, what), () => { setHours(""); setWhat(""); }); }}>
      <p className="text-sm font-semibold">Add a print that wasn&apos;t in the queue</p>
      <div className="flex flex-wrap items-center gap-2">
        <Select value={printer} onChange={(e) => setPrinter(e.currentTarget.value)} aria-label="Printer" className="h-11 w-20 text-base sm:h-9 sm:text-sm">
          {PRINTERS.map((p) => <option key={p}>{p}</option>)}
        </Select>
        <Input value={hours} onChange={(e) => setHours(e.currentTarget.value)} placeholder="Hours" inputMode="decimal" required aria-label="Hours" className="h-11 w-24 text-base sm:h-9 sm:text-sm" />
        <Input value={what} onChange={(e) => setWhat(e.currentTarget.value)} placeholder="What, e.g. Sample dog" maxLength={80} aria-label="What was printed" className="h-11 min-w-40 flex-1 text-base sm:h-9 sm:max-w-64 sm:text-sm" />
        <Button type="submit" size="sm" variant="outline" className="h-11 sm:h-9" disabled={busy}><Plus /> Add hours</Button>
      </div>
      <Problem text={error} />
    </form>
  );
}
