"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin-auth";
import { addFilament, addSpool, deleteFilament, moveSpool, removeSpool, setSpoolGrams, updateFilament } from "@/lib/data/filament";
import { PLACES, type Place } from "@/lib/filament";

/** Owner's taps in Admin → Filament. */
type Result = { error?: string };
const GONE = { error: "That spool was removed. Reload the page." };
const refresh = () => {
  revalidatePath("/admin/filament");
  revalidatePath("/admin/print");
  revalidatePath("/admin/orders");
  return {};
};
/** 0–20,000 g, or null when it isn't a number. */
const gramsOf = (raw: string): number | null => {
  const n = Number(String(raw).trim());
  return String(raw).trim() !== "" && Number.isFinite(n) && n >= 0 && n <= 20_000 ? Math.round(n * 10) / 10 : null;
};

export async function setSpoolGramsAction(spoolId: string, raw: string): Promise<Result> {
  await requireAdmin();
  const grams = gramsOf(raw);
  if (grams === null) return { error: "Type the grams, e.g. 640." };
  return (await setSpoolGrams(String(spoolId), grams)) ? refresh() : GONE;
}

export async function moveSpoolAction(spoolId: string, place: string): Promise<Result> {
  await requireAdmin();
  if (!(PLACES as readonly string[]).includes(place)) return { error: "Unknown place." };
  return (await moveSpool(String(spoolId), place as Place)) ? refresh() : GONE;
}

export async function removeSpoolAction(spoolId: string): Promise<Result> {
  await requireAdmin();
  return (await removeSpool(String(spoolId))) ? refresh() : GONE;
}

export async function addSpoolAction(filamentId: string, raw: string): Promise<Result> {
  await requireAdmin();
  const grams = gramsOf(raw);
  if (!grams) return { error: "Type the grams on the label, e.g. 1000." };
  await addSpool(String(filamentId), grams);
  return refresh();
}

export async function setLowLimitAction(filamentId: string, raw: string): Promise<Result> {
  await requireAdmin();
  const grams = gramsOf(raw);
  if (grams === null) return { error: "Type the grams, e.g. 150." };
  await updateFilament(String(filamentId), { lowGrams: Math.round(grams) });
  return refresh();
}

export async function addFilamentAction(name: string, maker: string, hex: string): Promise<Result> {
  await requireAdmin();
  const clean = String(name ?? "").trim().slice(0, 60);
  if (!clean) return { error: "Name the colour." };
  const id = await addFilament({ name: clean, maker: String(maker ?? "").trim().slice(0, 80), hex: /^#[0-9a-f]{6}$/i.test(hex) ? hex : null });
  if (!id) return { error: "That colour is already in the list." };
  return refresh();
}

export async function removeFilamentAction(filamentId: string): Promise<Result> {
  await requireAdmin();
  await deleteFilament(String(filamentId));
  return refresh();
}
