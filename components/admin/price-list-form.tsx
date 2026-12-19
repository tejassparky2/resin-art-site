"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { Check } from "lucide-react";
import { savePriceListAction, type FormState } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Input, Spinner } from "@/components/ui/primitives";
import { QUOTE_SIZES } from "@/lib/quote";
import type { PriceList } from "@/lib/site-types";
import { formatInr } from "@/lib/utils";

type Key = keyof PriceList;

const GROUPS: { title: string; hint: string; fields: { key: Key; label: string }[] }[] = [
  {
    title: "Family / group",
    hint: "Price for 3 people at 13 cm, what each bigger size adds, and what each extra person adds.",
    fields: [
      { key: "familyBase3", label: "3 people, 13 cm (₹)" },
      { key: "familySizeStep", label: "Each size up adds (₹)" },
      { key: "familyExtraPerson", label: "Each extra person adds (₹)" },
    ],
  },
  {
    title: "Pet only",
    hint: "One pet at 13 cm, and what each bigger size adds.",
    fields: [
      { key: "petBase", label: "Pet, 13 cm (₹)" },
      { key: "petSizeStep", label: "Each size up adds (₹)" },
    ],
  },
  {
    title: "Person + pet / big object",
    hint: "One person with their pet or any big object (e.g. sitting on a giant hand), at 13 cm, and what each extra pet adds (a person with 2 or more pets).",
    fields: [
      { key: "personPlusBase", label: "Person + pet, 13 cm (₹)" },
      { key: "personPlusSizeStep", label: "Each size up adds (₹)" },
      { key: "extraPet", label: "Each extra pet adds (₹)" },
    ],
  },
  {
    title: "Person + vehicle",
    hint: "One person with their bike, scooter or car, at 13 cm. Same as the couple price (owner, 15 Dec 2026).",
    fields: [
      { key: "personVehicleBase", label: "Person + vehicle, 13 cm (₹)" },
      { key: "personVehicleSizeStep", label: "Each size up adds (₹)" },
    ],
  },
  {
    title: "Corporate mini-me",
    hint: "Price each for team orders, from the minimum number of pieces. Below it, the normal solo price applies.",
    fields: [
      { key: "corporateEach", label: "Price each (₹)" },
      { key: "corporateMinQty", label: "From how many pieces" },
    ],
  },
];

function Submit() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending && <Spinner className="size-4" />} Save prices
    </Button>
  );
}

const sizes = (base: number, step: number) => QUOTE_SIZES.map((s) => `${s.label.split(" · ")[1]} ${formatInr(base + s.step * step)}`).join(" · ");

export function PriceListForm({ priceList }: { priceList: PriceList }) {
  const [state, action] = useActionState<FormState, FormData>(savePriceListAction, undefined);
  const [v, setV] = useState<Record<Key, string>>(() => Object.fromEntries(Object.entries(priceList).map(([k, n]) => [k, String(n)])) as Record<Key, string>);
  const n = (k: Key) => Number(v[k]) || 0;

  const preview = [
    `Family of 3: ${sizes(n("familyBase3"), n("familySizeStep"))} · +${formatInr(n("familyExtraPerson"))} per extra person`,
    `Family of 4 at 15 cm: ${formatInr(n("familyBase3") + n("familySizeStep") + n("familyExtraPerson"))}`,
    `Pet only: ${sizes(n("petBase"), n("petSizeStep"))}`,
    `Person + pet / big object: ${sizes(n("personPlusBase"), n("personPlusSizeStep"))}`,
    `Person + vehicle: ${sizes(n("personVehicleBase"), n("personVehicleSizeStep"))}`,
    `Person + 2 pets: ${sizes(n("personPlusBase") + n("extraPet"), n("personPlusSizeStep"))}`,
    `Corporate: ${formatInr(n("corporateEach"))} each from ${n("corporateMinQty")} pieces`,
  ];

  return (
    <form action={action} className="space-y-5" data-testid="price-list-form">
      {GROUPS.map((g) => (
        <fieldset key={g.title} className="rounded-3xl border border-border bg-surface p-5 shadow-[var(--shadow-soft)]">
          <legend className="px-1 text-base font-bold">{g.title}</legend>
          <p className="mb-3 text-sm text-muted-foreground">{g.hint}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            {g.fields.map((f) => (
              <label key={f.key} className="text-sm font-semibold">
                {f.label}
                <Input
                  name={f.key}
                  inputMode="numeric"
                  value={v[f.key]}
                  onChange={(e) => setV((old) => ({ ...old, [f.key]: e.target.value.replace(/\D/g, "").slice(0, 6) }))}
                  required
                  className="mt-1"
                  aria-label={`${g.title}: ${f.label}`}
                />
              </label>
            ))}
          </div>
        </fieldset>
      ))}

      <div className="rounded-3xl bg-muted p-5" data-testid="price-list-preview">
        <p className="font-bold">What customers will be quoted</p>
        <ul className="mt-2 space-y-1 text-sm">
          {preview.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted-foreground">Delivery, pose, props (e.g. a guitar) and the name on the base stay free. Solo, couple, religious and keychain prices come from the products themselves.</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Submit />
        {state?.error && (
          <p className="text-sm font-medium text-destructive" role="alert">
            {state.error}
          </p>
        )}
        {state?.ok && (
          <p className="inline-flex items-center gap-1 text-sm font-medium text-mint" role="status">
            <Check className="size-4" /> {state.message}
          </p>
        )}
      </div>
    </form>
  );
}
