"use client";

import { useTransition } from "react";
import { MessageCircle } from "lucide-react";
import { recordFollowUpAction } from "@/app/admin/actions";
import { buttonClass } from "@/components/ui/button";

/**
 * Opens WhatsApp with the next message of the follow-up sequence and counts it
 * as sent (owner, 11 Nov 2026). The lead then waits until the next message is
 * due and comes back to "Next to contact" by itself.
 */
export function FollowUpWhatsApp({ href, sessionId, step, variant = "whatsapp" }: { href: string; sessionId: string; step: number | null; variant?: "whatsapp" | "ghost" }) {
  const [, start] = useTransition();
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={buttonClass(variant, "sm")}
      data-testid="follow-up-whatsapp"
      onClick={() => {
        if (step) start(() => recordFollowUpAction(sessionId));
      }}
    >
      <MessageCircle /> {step ? `WhatsApp · message ${step}` : "WhatsApp"}
    </a>
  );
}
