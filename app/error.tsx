"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-3xl font-extrabold">Something went wrong</h1>
      <p className="max-w-sm text-muted-foreground">Please try again. If it keeps happening, reach out to us and we&apos;ll help.</p>
      <Button onClick={reset}>Try again</Button>
    </div>
  );
}
