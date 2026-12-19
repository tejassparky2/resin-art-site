"use client";

import { useState } from "react";
import { PackageOpen, Plus, Trash2 } from "lucide-react";
import { addFilamentAction, addSpoolAction, moveSpoolAction, removeFilamentAction, removeSpoolAction, setLowLimitAction, setSpoolGramsAction } from "@/app/admin/filament-actions";
import { Button } from "@/components/ui/button";
import { Input, Select, Spinner } from "@/components/ui/primitives";
import { gramsLabel, NEW_SPOOL_GRAMS, PLACE_LABEL, PLACES, type Spool } from "@/lib/filament";
import { useAdminAction } from "@/lib/use-admin-action";

const Problem = ({ text }: { text: string }) => (text ? <p className="w-full text-xs font-medium text-destructive" role="alert">{text}</p> : null);
const TAP = "h-11 sm:h-9";

/** One spool: where it is, what's left, and the taps that change it. */
export function SpoolRow({ spool, colour }: { spool: Spool; colour: string }) {
  const { run, busy, error } = useAdminAction();
  const [grams, setGrams] = useState("");
  const sealed = spool.place === "sealed";
  return (
    <li className="flex flex-wrap items-center gap-2 py-3" data-testid="spool">
      <p className="min-w-32 flex-1 text-sm font-semibold" data-testid="spool-grams">{spool.grams === null ? "Weigh it once" : gramsLabel({ grams: spool.grams, about: spool.about })}</p>
      {sealed ? (
        <Button type="button" size="sm" variant="outline" className={TAP} disabled={busy} onClick={() => run(() => moveSpoolAction(spool.id, "table"))} aria-label={`Open a ${colour} spool`}><PackageOpen /> Open it</Button>
      ) : (
        <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); run(() => setSpoolGramsAction(spool.id, grams), () => setGrams("")); }}>
          <Input value={grams} onChange={(e) => setGrams(e.currentTarget.value)} inputMode="decimal" placeholder="grams" required aria-label={`Grams left on this ${colour} spool`} className={`w-24 text-base sm:text-sm ${TAP}`} />
          <Button type="submit" size="sm" variant="outline" className={TAP} disabled={busy}>Set grams</Button>
        </form>
      )}
      <Select value={spool.place} disabled={busy} onChange={(e) => { const place = e.currentTarget.value; run(() => moveSpoolAction(spool.id, place)); }} aria-label={`Where this ${colour} spool is`} className={`w-44 text-sm ${TAP}`}>
        {PLACES.map((p) => <option key={p} value={p}>{PLACE_LABEL[p]}</option>)}
      </Select>
      <button
        type="button"
        disabled={busy}
        onClick={() => window.confirm(`Remove this ${colour} spool? Do this when it's empty.`) && run(() => removeSpoolAction(spool.id))}
        aria-label={`Remove this ${colour} spool`}
        className="inline-flex size-11 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-destructive sm:size-9"
      >
        <Trash2 className="size-4" />
      </button>
      {busy && <Spinner className="size-4" />}
      <Problem text={error} />
    </li>
  );
}

export function ColourControls({ id, colour, lowGrams }: { id: string; colour: string; lowGrams: number }) {
  const { run, busy, error } = useAdminAction();
  const [size, setSize] = useState(String(NEW_SPOOL_GRAMS));
  const [low, setLow] = useState(String(lowGrams));
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
      <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); run(() => addSpoolAction(id, size)); }}>
        <Input value={size} onChange={(e) => setSize(e.currentTarget.value)} inputMode="numeric" required aria-label={`Grams of the new ${colour} spool`} className={`w-20 text-base sm:text-sm ${TAP}`} />
        <Button type="submit" size="sm" className={TAP} disabled={busy} aria-label={`Add a new ${colour} spool`}><Plus /> New spool</Button>
      </form>
      <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); run(() => setLowLimitAction(id, low)); }}>
        <label className="flex items-center gap-2">Warn below <Input value={low} onChange={(e) => setLow(e.currentTarget.value)} inputMode="numeric" required aria-label={`Warn when ${colour} is below, in grams`} className={`w-20 text-base sm:text-sm ${TAP}`} /> g</label>
        <Button type="submit" size="sm" variant="outline" className={TAP} disabled={busy}>Save</Button>
      </form>
      <button type="button" disabled={busy} onClick={() => window.confirm(`Remove ${colour} and its spools from the list?`) && run(() => removeFilamentAction(id))} className="cursor-pointer text-muted-foreground underline underline-offset-4 hover:text-destructive">
        Remove {colour}
      </button>
      {busy && <Spinner className="size-4" />}
      <Problem text={error} />
    </div>
  );
}

export function NewColourForm() {
  const { run, busy, error } = useAdminAction();
  const [name, setName] = useState("");
  const [maker, setMaker] = useState("");
  const [hex, setHex] = useState("#cccccc");
  const [picked, setPicked] = useState(false);
  return (
    <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); run(() => addFilamentAction(name, maker, picked ? hex : ""), () => { setName(""); setMaker(""); setPicked(false); }); }}>
      <Input value={name} onChange={(e) => setName(e.currentTarget.value)} placeholder="New colour, e.g. Sky Blue" maxLength={60} required aria-label="New colour name" className="h-11 min-w-40 flex-1 text-sm sm:max-w-64" />
      <Input value={maker} onChange={(e) => setMaker(e.currentTarget.value)} placeholder="Maker (optional)" maxLength={80} aria-label="Maker of the new colour" className="h-11 w-40 text-sm" />
      <input type="color" value={hex} onChange={(e) => { setHex(e.currentTarget.value); setPicked(true); }} aria-label="Swatch of the new colour" className="h-11 w-12 cursor-pointer rounded-xl border border-border bg-surface p-1" />
      <Button type="submit" size="sm" variant="outline" className="h-11" disabled={busy}><Plus /> Add colour</Button>
      <Problem text={error} />
    </form>
  );
}
