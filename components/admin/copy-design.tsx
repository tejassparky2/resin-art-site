"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { Spinner } from "@/components/ui/primitives";

async function toPng(blob: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  canvas.getContext("2d")!.drawImage(bmp, 0, 0);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("png"))), "image/png"));
}

/**
 * The customer's designs, ready to send on WhatsApp (owner, 5 Nov 2026; both
 * preview looks at once since 9 Nov). Phones: the share sheet with every
 * design (pick WhatsApp → the chat). Computers: the first design is copied to
 * the clipboard, paste it into WhatsApp Web. The images are fetched in
 * advance so the tap still counts as the user's own action when sharing.
 */
export function CopyDesignButton({ urls, name }: { urls: string[]; name: string }) {
  const blobs = useRef<Promise<Blob[]> | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "copied" | "shared">("idle");
  const srcs = urls.map((u) => (u.startsWith("/api/files/") ? `${u}?w=1280&jpg=1` : u));
  const key = srcs.join(" ");

  useEffect(() => {
    blobs.current = Promise.all(
      key.split(" ").map((src) =>
        fetch(src).then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.blob();
        }),
      ),
    );
    blobs.current.catch(() => {});
  }, [key]);

  const run = async () => {
    setState("busy");
    try {
      const all = await (blobs.current ?? Promise.all(srcs.map((s) => fetch(s).then((r) => r.blob()))));
      const base = name.replace(/[^\w-]+/g, "-").slice(0, 40) || "design";
      const files = all.map((b, i) => new File([b], `${base}${all.length > 1 ? `-${i + 1}` : ""}.jpg`, { type: "image/jpeg" }));
      if (navigator.canShare?.({ files })) {
        await navigator.share({ files });
        setState("shared");
      } else {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": await toPng(all[0]) })]);
        setState("copied");
      }
    } catch (err) {
      if ((err as Error)?.name === "AbortError") return setState("idle");
      window.open(srcs[0], "_blank", "noopener"); // last resort: long-press / right-click it there
      setState("idle");
    }
    setTimeout(() => setState("idle"), 3000);
  };

  return (
    <button type="button" onClick={run} disabled={state === "busy"} className={buttonClass("outline", "sm")} data-testid="copy-design">
      {state === "busy" ? <Spinner className="size-4" /> : state === "idle" ? <Copy /> : <Check />}
      {state === "copied" ? "Copied — paste in WhatsApp" : state === "shared" ? "Shared" : urls.length > 1 ? `Copy ${urls.length} photos` : "Copy photo"}
    </button>
  );
}
