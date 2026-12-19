"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/primitives";

/**
 * Admin pages stay light: "let bill or other things load only when I click
 * for it" (owner, 17 Dec 2026).
 */

/** A closed section whose content (forms, photos, links) is only built once it's opened. It stays after closing, so half-typed text survives. */
export function TapDetails({ summary, summaryClassName, summaryLabel, children, ...rest }: {
  summary: React.ReactNode;
  summaryClassName?: string;
  summaryLabel?: string;
  children: React.ReactNode;
} & Omit<React.ComponentProps<"details">, "children" | "onToggle" | "ref">) {
  const [seen, setSeen] = useState(false);
  const box = useRef<HTMLDetailsElement>(null);
  // Opened before the page was ready: the toggle event is already over.
  useEffect(() => {
    const t = setTimeout(() => box.current?.open && setSeen(true), 0);
    return () => clearTimeout(t);
  }, []);
  return (
    <details {...rest} ref={box} onToggle={(e) => e.currentTarget.open && setSeen(true)}>
      <summary className={summaryClassName} aria-label={summaryLabel}>{summary}</summary>
      {seen && children}
    </details>
  );
}

/** A closed section whose content isn't even downloaded until it's opened: opening adds `param` to the address and the server sends it. */
export function ServerDetails({ summary, summaryClassName, param, first, loaded, children, ...rest }: {
  summary: React.ReactNode;
  summaryClassName?: string;
  param: string;
  /** How many rows to ask for at first. */
  first: number;
  loaded: boolean;
  children: React.ReactNode;
} & Omit<React.ComponentProps<"details">, "children" | "onToggle" | "ref" | "open">) {
  const go = useParam(param);
  return (
    <details {...rest} onToggle={(e) => { if (e.currentTarget.open && !loaded) go.set(first); }}>
      <summary className={summaryClassName}>{summary}</summary>
      {loaded ? children : <p className="flex items-center gap-2 border-t border-border px-5 py-4 text-sm text-muted-foreground"><Spinner className="size-4" /> Loading…</p>}
    </details>
  );
}

/** "Show 20 more": the server sends a longer list. */
export function ShowMore({ param, next, left, step }: { param: string; next: number; left: number; step: number }) {
  const go = useParam(param);
  if (left <= 0) return null;
  return (
    <Button type="button" variant="outline" size="sm" disabled={go.busy} onClick={() => go.set(next)} data-testid={`more-${param}`}>
      {go.busy && <Spinner className="size-4" />} Show {Math.min(step, left)} more <span className="font-normal text-muted-foreground">({left} left)</span>
    </Button>
  );
}

function useParam(param: string) {
  const router = useRouter();
  const [busy, start] = useTransition();
  return {
    busy,
    set: (value: number) => {
      const url = new URL(window.location.href);
      url.searchParams.set(param, String(value));
      start(() => router.replace(`${url.pathname}${url.search}`, { scroll: false }));
    },
  };
}
