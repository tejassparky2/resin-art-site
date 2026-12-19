"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { buttonClass } from "@/components/ui/button";

/** Copies a block of text (e.g. the Google Ads script, a shipping address) to the clipboard. */
export function CopyTextButton({
  text,
  label,
  testId,
  variant = "primary",
}: {
  text: string;
  label: string;
  testId?: string;
  variant?: "primary" | "outline";
}) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={buttonClass(variant, "sm")}
      data-testid={testId}
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 3000);
      }}
    >
      {copied ? <Check /> : <Copy />}
      {copied ? "Copied" : label}
    </button>
  );
}
