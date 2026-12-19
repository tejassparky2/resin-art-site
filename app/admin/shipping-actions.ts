"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin-auth";
import { cleanSentOn, cleanTrackingId, isCourierLink } from "@/lib/couriers";
import { listCouriers, saveCouriers } from "@/lib/data/couriers";
import { addManualHours, addService, deleteHours, deleteService } from "@/lib/data/maintenance";
import { getOrder, updateOrder } from "@/lib/data/orders";
import { SERVICE_KINDS, serviceMoment, SERVICED, type ServiceKind } from "@/lib/maintenance";
import { todayInIndia } from "@/lib/pay-details";
import { PRINTERS, type Printer } from "@/lib/print-queue";
import { cleanShipBy, isToShip } from "@/lib/ship-by";

/** Shipping in an order's card, and Maintenance (Admin → Orders → Filament & maintenance) (owner, 17 Dec 2026). */
type Result = { error?: string };
const refresh = () => {
  for (const p of ["/admin/orders", "/admin/print"]) revalidatePath(p);
};

/** Courier, tracking number and date; an order still to ship becomes Shipped when `ship` is set. */
export async function saveShippingAction(orderId: string, input: { courier: string; trackingId: string; sentOn: string }, ship: boolean): Promise<Result> {
  await requireAdmin();
  const order = await getOrder(String(orderId));
  if (!order) return { error: "Order not found." };
  const courier = String(input?.courier ?? "");
  if (!courier || (courier !== order.courier && !(await listCouriers()).some((c) => c.name === courier))) return { error: "Pick the courier." };
  const typed = String(input?.trackingId ?? "").trim();
  const trackingId = typed ? cleanTrackingId(typed) : null;
  if (typed && !trackingId) return { error: "Check the tracking number: only letters and numbers, at least 4." };
  const sentOn = cleanSentOn(input?.sentOn, todayInIndia());
  if (!sentOn) return { error: "Pick the day it was sent, today or earlier." };
  if (ship && !order.paidAt) return { error: "This order isn't paid yet. Change its status in Orders." };
  await updateOrder(order.id, { courier, trackingId, sentOn, ...(ship && isToShip(order.status) ? { status: "shipped" as const } : {}) });
  refresh();
  return {};
}

/** Add a courier, or change the link of one with the same name. */
export async function saveCourierAction(rawName: string, rawLink: string): Promise<Result> {
  await requireAdmin();
  const name = String(rawName ?? "").trim().slice(0, 40);
  const link = String(rawLink ?? "").trim();
  if (name.length < 2) return { error: "Type the courier's name." };
  if (link && !isCourierLink(link)) return { error: "The link must start with https:// and be a full web address." };
  const list = await listCouriers();
  const same = list.findIndex((c) => c.name.toLowerCase() === name.toLowerCase());
  if (same < 0 && list.length >= 20) return { error: "That's 20 couriers already. Remove one first." };
  await saveCouriers(same < 0 ? [...list, { name, link }] : list.map((c, i) => (i === same ? { name: c.name, link } : c)));
  refresh();
  return {};
}

export async function removeCourierAction(name: string): Promise<Result> {
  await requireAdmin();
  await saveCouriers((await listCouriers()).filter((c) => c.name !== name));
  refresh();
  return {};
}

// ------------------------------------------------- maintenance

const printerOf = (raw: unknown) => ((PRINTERS as readonly unknown[]).includes(raw) ? (raw as Printer) : null);

export async function serviceDoneAction(rawPrinter: string, kind: string, rawDay: string): Promise<Result> {
  await requireAdmin();
  const printer = printerOf(rawPrinter);
  if (!printer || !SERVICED.includes(printer) || !(SERVICE_KINDS as readonly string[]).includes(kind)) return { error: "Unknown maintenance." };
  const today = todayInIndia();
  const day = cleanShipBy(String(rawDay));
  if (!day || day > today) return { error: "Pick the day you did it, today or earlier." };
  await addService(printer, kind as ServiceKind, day, serviceMoment(day, today, new Date()));
  revalidatePath("/admin/filament");
  return {};
}

export async function undoServiceAction(id: string): Promise<Result> {
  await requireAdmin();
  await deleteService(String(id));
  revalidatePath("/admin/filament");
  return {};
}

export async function addHoursAction(rawPrinter: string, rawHours: string, rawWhat: string): Promise<Result> {
  await requireAdmin();
  const printer = printerOf(rawPrinter);
  const hours = Number(String(rawHours ?? "").trim());
  if (!printer) return { error: "Pick the printer." };
  if (!Number.isFinite(hours) || hours <= 0 || hours > 5000) return { error: "Type the hours, e.g. 4.5." };
  await addManualHours(printer, hours, String(rawWhat ?? "").trim().slice(0, 80) || "Added by hand");
  revalidatePath("/admin/filament");
  return {};
}

export async function removeHoursAction(id: string): Promise<Result> {
  await requireAdmin();
  await deleteHours(String(id));
  revalidatePath("/admin/filament");
  return {};
}
