"use client";

export function PrintButton({ label = "Print card" }: { label?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="rounded-full bg-[#111214] px-5 py-2 text-sm font-semibold text-[#f4efe6] print:hidden">
      {label}
    </button>
  );
}
