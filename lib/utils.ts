import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatInr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

/** Digits only, 10-14 long (Indian mobile or with country code). */
export function normalizePhone(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const digits = input.replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 14 ? digits : null;
}

/** wa.me destination: bare 10-digit Indian numbers get the 91 prefix. */
export function waDestination(digits: string): string {
  const d = digits.replace(/\D/g, "");
  return d.length === 10 ? `91${d}` : d;
}

export function waLink(digits: string, text?: string): string {
  const base = `https://wa.me/${waDestination(digits)}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

/**
 * A team WhatsApp link saved in an old chat, pointed at the shop's current
 * number (it may have changed since). No current number = no link.
 */
export function currentTeamLink(saved: string | null | undefined, teamDigits: string | undefined): string | null {
  if (!saved || !teamDigits) return null;
  return saved.replace(/^https:\/\/wa\.me\/\d+/, `https://wa.me/${waDestination(teamDigits)}`);
}

export function formatPhone(digits: string): string {
  const d = waDestination(digits);
  if (d.length === 12 && d.startsWith("91")) return `+91 ${d.slice(2, 7)} ${d.slice(7)}`;
  return `+${d}`;
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function relativeTime(date: Date, now = Date.now()): string {
  const mins = Math.round((now - date.getTime()) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

const IST = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});
export const formatIst = (d: Date) => `${IST.format(d)} IST`;

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

/** Customer-facing order number: 7 → "#00007". */
export function orderNo(n: number | null | undefined): string {
  return n ? `#${String(n).padStart(5, "0")}` : "";
}

/**
 * A size label with inches next to each cm figure: "Small · 13 cm" → "Small · 13 cm (5.1 in)".
 * Buyers and competitors in India often size figurines in inches (owner, 2 Dec 2026:
 * "add cm and inches both"). Display only: stored labels, feeds and order data keep the catalog label.
 */
export function withInches(label: string): string {
  if (/\d\s*(?:in\b|inch|")/i.test(label)) return label;
  // "(13 cm)" becomes "(13 cm / 5.1 in)", not "(13 cm (5.1 in))"; a bare "13 cm" becomes "13 cm (5.1 in)".
  return label
    .replace(/\((\d+(?:\.\d+)?)\s*cm\)/gi, (m, n: string) => `(${m.slice(1, -1)} / ${(parseFloat(n) / 2.54).toFixed(1)} in)`)
    .replace(/(\d+(?:\.\d+)?)\s*cm\b(?! \/ )/gi, (m, n: string) => `${m} (${(parseFloat(n) / 2.54).toFixed(1)} in)`);
}
