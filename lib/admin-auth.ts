import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

/**
 * Single-owner admin login. ADMIN_PASSWORD enables /admin; the session is a
 * signed, httpOnly cookie (HMAC-SHA256 over the issue time) valid 30 days.
 * Changing ADMIN_PASSWORD (or ADMIN_SESSION_SECRET) logs everyone out.
 */
export const ADMIN_COOKIE = "yi3d_admin";
const MAX_AGE_S = 60 * 60 * 24 * 30;

export function adminEnabled(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD);
}

function secret(): string {
  return process.env.ADMIN_SESSION_SECRET || `yi3d:${process.env.ADMIN_PASSWORD ?? ""}`;
}

function sign(value: string): string {
  return createHmac("sha256", secret()).update(value).digest("hex");
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Key for POST /api/ad-spend/sync: Claude reads each day's spend in the
 * owner's Chrome (Google Ads, Meta Ads Manager) and sends it here (owner,
 * 5 Nov 2026). AD_SPEND_SYNC_KEY on the server (set by the installer; the
 * owner's laptop keeps the same key outside git). Without it, a key derived
 * from the session secret (used by the tests).
 */
export function adSpendSyncKey(): string | null {
  const set = process.env.AD_SPEND_SYNC_KEY?.trim();
  if (set) return set.length >= 32 ? set : null;
  if (!adminEnabled()) return null;
  return sign("ad-spend-sync").slice(0, 48);
}

export function checkAdSpendSyncKey(input: string): boolean {
  const key = adSpendSyncKey();
  return Boolean(key) && safeEqual(input, key!);
}

/**
 * Key for /api/admin/print-queue, used by the figurines session on the owner's
 * PC. PRINT_QUEUE_KEY on the server, else one derived from the session secret.
 */
export function printQueueKey(): string | null {
  const set = process.env.PRINT_QUEUE_KEY?.trim();
  if (set) return set.length >= 32 ? set : null;
  return adminEnabled() ? sign("print-queue").slice(0, 48) : null;
}

/**
 * Key that the owner's Print alarm app sends back with his taps (Stop, Later, Printing again, Done)
 * for one print, `<job>/<piece>`. It comes inside the alarm link on /admin/print and only works for
 * that print's pauses and finish. Null when admin is off.
 */
export function printAlarmKey(print: string): string | null {
  return adminEnabled() ? sign(`print-alarm:${print}`).slice(0, 40) : null;
}

export function checkPrintAlarmKey(print: string, input: string): boolean {
  const key = printAlarmKey(print);
  return Boolean(key) && safeEqual(input, key!);
}

/**
 * Read-only key for GET /api/print-live (what is printing now, with the printer's own times), for the
 * owner's Print alarm app. It comes inside the alarm links on /admin/print. Null when admin is off.
 */
export function printLiveKey(): string | null {
  return adminEnabled() ? sign("print-live").slice(0, 40) : null;
}

export function checkPrintLiveKey(input: string): boolean {
  const key = printLiveKey();
  return Boolean(key) && safeEqual(input, key!);
}

/** Secret in the URL the U1 itself posts its print events to (/api/printer-hook/<key>, Moonraker [notifier]). */
export function printerHookKey(): string | null {
  return adminEnabled() ? sign("printer-hook").slice(0, 40) : null;
}

export function checkPrinterHookKey(input: string): boolean {
  const key = printerHookKey();
  return Boolean(key) && safeEqual(input, key!);
}

export function checkPrintQueueKey(input: string): boolean {
  const key = printQueueKey();
  return Boolean(key) && safeEqual(input, key!);
}

export function checkPassword(input: string): boolean {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return false;
  // Compare HMACs so the comparison is constant-time regardless of length.
  return safeEqual(sign(`pw:${input}`), sign(`pw:${expected}`));
}

export function makeSessionToken(now = Date.now()): string {
  const issued = String(now);
  return `${issued}.${sign(`admin:${issued}`)}`;
}

export function verifySessionToken(token: string | undefined, now = Date.now()): boolean {
  if (!token || !adminEnabled()) return false;
  const [issued, mac] = token.split(".");
  if (!issued || !mac || !/^\d+$/.test(issued)) return false;
  if (now - Number(issued) > MAX_AGE_S * 1000 || Number(issued) > now + 60_000) return false;
  return safeEqual(mac, sign(`admin:${issued}`));
}

export async function isAdmin(): Promise<boolean> {
  return verifySessionToken((await cookies()).get(ADMIN_COOKIE)?.value);
}

/** Guard for admin pages and server actions. */
export async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) redirect("/admin/login");
}

/**
 * "Don't count this device" (owner, 7 Dec 2026: "Don't include my devices or
 * you checking in analytics"). A browser that signs in to Admin, or opens the
 * private link from Admin → Analytics (/staff-device?k=…), gets this cookie
 * for 400 days (the longest browsers keep one); its visits are never counted.
 * Set by the server, so iPhone Safari keeps it past 7 days, and it outlives the
 * 30-day admin login. Changing ADMIN_PASSWORD / ADMIN_SESSION_SECRET changes
 * the token, so devices would need the link again.
 */
export const STAFF_COOKIE = "y3d_staff";
const STAFF_MAX_AGE_S = 60 * 60 * 24 * 400;

export function staffDeviceToken(): string | null {
  if (!adminEnabled()) return null;
  return sign("staff-device").slice(0, 32);
}

export function isStaffDeviceToken(value: string | null | undefined): boolean {
  const t = staffDeviceToken();
  return Boolean(t && value && safeEqual(value, t));
}

export async function markStaffDevice(): Promise<void> {
  const t = staffDeviceToken();
  if (!t) return;
  (await cookies()).set(STAFF_COOKIE, t, {
    httpOnly: false, // the page reads it too, so GA4 / Meta / Google Ads skip this device
    secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "true",
    sameSite: "lax",
    path: "/",
    maxAge: STAFF_MAX_AGE_S,
  });
}

/** This browser is the shop's own: signed in to Admin, or marked with the staff link. */
export async function isStaffDevice(): Promise<boolean> {
  if (isStaffDeviceToken((await cookies()).get(STAFF_COOKIE)?.value)) return true;
  return isAdmin().catch(() => false);
}

export async function startAdminSession(): Promise<void> {
  await markStaffDevice();
  (await cookies()).set(ADMIN_COOKIE, makeSessionToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "true",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_S,
  });
}

export async function endAdminSession(): Promise<void> {
  (await cookies()).delete(ADMIN_COOKIE);
}
