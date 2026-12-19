"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type FileUIPart, type UIMessage } from "ai";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { StickToBottom, useStickToBottomContext } from "use-stick-to-bottom";
import { ArrowDown, FlaskConical, Home, Images, MessageCircle, MessagesSquare, PanelLeft, Plus, X } from "lucide-react";
import { LogoMark, Logo } from "@/components/logo";
import { TrackEvent, track, reportAdsLead } from "@/components/site/analytics";
import { STUDIO_LEAD_VALUE_INR } from "@/lib/google-ads-tag";
import type { DeliveryAddress } from "@/lib/address";
import { ContactDialog } from "@/components/studio/contact-dialog";
import { Composer } from "@/components/studio/composer";
import { TeamComposer } from "@/components/studio/team-composer";
import { Welcome, type ShowcaseCard, type StudioProduct, type WelcomeFacts } from "@/components/studio/welcome";
import {
  DesignCard,
  ErrorCard,
  HandoffCard,
  OrderCard,
  OrderPlacedCard,
  PreviewOptions,
  QuickReplies,
  TeamImage,
  UploadedThumb,
  WorkingCard,
  type PlaceOrderChoice,
} from "@/components/studio/cards";
import { buttonClass } from "@/components/ui/button";
import { downscaleImageWithin } from "@/lib/downscale";
import { previewEventId, studioLeadEventId } from "@/lib/meta-ids";
import { takePendingPhoto } from "@/lib/pending-photo";
import { teamMeta, teamModeActive } from "@/lib/team-chat";
import { cn, currentTeamLink, formatInr, waLink, withInches } from "@/lib/utils";
import { isStoredImage } from "@/lib/img";
import { deriveOrderSummary, deriveWorkspace, IMAGE_TOOLS, type OrderSummary } from "@/lib/workspace";
import { startLineFor } from "@/lib/start-line";

const UPLOAD_FAILED = "Your photo didn't upload. Please try again, or send it to us on WhatsApp.";
const UNSUPPORTED_PHOTO =
  "We couldn't open this photo's format. Please take a screenshot of the photo and upload the screenshot, or send the photo to us on WhatsApp.";

export type SessionLink = { id: string; title: string };

const WORKING_LABEL: Record<string, string> = {
  "tool-createFigurinePreviews": "Sculpting two looks for you… about 1–2 minutes",
  "tool-createSemiRealisticFullBody": "Sculpting your full-length semi-realistic figurine… about 1–2 minutes",
  "tool-quickEdit": "Applying your change… a few seconds",
  "tool-restyleImage": "Reworking the whole design… about a minute",
  "tool-makePrintReady": "Making it print-ready… about a minute",
};
const IMAGE_PARTS = new Set<string>(IMAGE_TOOLS.map((t) => `tool-${t}`));

const isNetworkError = (err?: Error) =>
  Boolean(err && /load failed|failed to fetch|network|connection|socket|aborted/i.test(err.message));

function friendlyError(err?: Error): string {
  if (!err) return "";
  try {
    const parsed = JSON.parse(err.message) as { error?: string };
    if (parsed.error) return parsed.error;
  } catch {
    // not JSON
  }
  return err.message || "Something went wrong. Please try again.";
}

type LoosePart = {
  type: string;
  state?: string;
  toolCallId?: string;
  text?: string;
  url?: string;
  mediaType?: string;
  input?: Record<string, unknown>;
  output?: Record<string, unknown> | string;
  errorText?: string;
};

export function Studio({
  id,
  freshUrl = false,
  sharePreviewOnWhatsApp = false,
  initialMessages,
  initialActive,
  sessions,
  initialWhatsapp,
  initialName,
  initialAddress,
  brandName,
  teamWhatsapp,
  starters,
  chosenProduct,
  showcase,
  welcomeFacts,
  arrivesLabel,
  readOnly,
  teamReply,
  orderProducts,
  orderProductId,
  demo,
  aiReady,
  origin,
}: {
  id: string;
  /** True when rendered directly on /studio (no HTTP 307 redirect): upgrade URL to /s/<id> in-place. */
  freshUrl?: boolean;
  sharePreviewOnWhatsApp?: boolean;
  initialMessages: UIMessage[];
  initialActive: boolean;
  sessions: SessionLink[];
  initialWhatsapp?: string;
  initialName?: string;
  /** Delivery address saved on this chat by an earlier order card. */
  initialAddress?: DeliveryAddress | null;
  brandName: string;
  teamWhatsapp?: string;
  starters: string[];
  chosenProduct?: StudioProduct;
  /** Solo / couple cards on the first screen. */
  showcase?: ShowcaseCard[];
  /** Price, delivery and a real photo → design → print for the first screen. */
  welcomeFacts?: WelcomeFacts;
  /** Exact arrival window ("Order today → arrives ...") shown next to previews & order card. */
  arrivesLabel?: string | null;
  readOnly: boolean;
  /** Admin viewing a customer's chat: show the team reply box. */
  teamReply?: boolean;
  /** Admin only: products the team can send an order card for, and the one this chat is about. */
  orderProducts?: { id: string; name: string }[];
  orderProductId?: string;
  demo: boolean;
  aiReady: boolean;
  origin: string;
}) {
  const router = useRouter();
  const [whatsapp, setWhatsapp] = useState(initialWhatsapp ?? "");
  const [customerName, setCustomerName] = useState(initialName ?? "");
  const [address, setAddress] = useState<DeliveryAddress | null>(initialAddress ?? null);
  const [uploading, setUploading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [sessionLinks, setSessionLinks] = useState<SessionLink[]>(sessions);
  const contactWaiter = useRef<((ok: boolean) => void) | null>(null);
  const lastChunkAt = useRef(0);

  useEffect(() => {
    setSessionLinks(sessions);
  }, [sessions]);

  // Zero-redirect /studio: upgrade the browser URL to /s/<id> in place, preserving ad & product query params.
  useEffect(() => {
    if (!freshUrl || typeof window === "undefined") return;
    if (window.location.pathname === `/s/${id}`) return;
    const qs = new URLSearchParams(window.location.search).toString();
    window.history.replaceState(null, "", `/s/${id}${qs ? `?${qs}` : ""}`);
  }, [freshUrl, id]);

  const refreshSidebar = useCallback(() => {
    // Calling router.refresh() on a zero-redirect /studio page would re-run app/studio/page.tsx
    // and mint a brand-new UUID, wiping the live chat. Instead update the sidebar list in place;
    // any browser reload already hits /s/<id> directly.
    if (!freshUrl) {
      router.refresh();
      return;
    }
    setSessionLinks((prev) => (prev.some((s) => s.id === id) ? prev : [{ id, title: "Current design" }, ...prev]));
  }, [freshUrl, id, router]);

  const transport = useMemo(
    () =>
      new DefaultChatTransport<UIMessage>({
        api: "/api/chat",
        // The server owns history; send only the newest message.
        prepareSendMessagesRequest: ({ id: chatId, messages }) => ({
          body: { id: chatId, message: messages.at(-1) },
        }),
      }),
    [],
  );

  const { messages, sendMessage, addToolOutput, status, error, setMessages, clearError, stop } = useChat({
    id,
    messages: initialMessages,
    transport,
    onData: () => {
      lastChunkAt.current = Date.now();
    },
    onFinish: refreshSidebar,
  });

  const busy = status === "submitted" || status === "streaming";

  // Team chat (owner, 4 Nov 2026): the team can write into an open chat at
  // any time, so an open chat checks for new messages — every 8 s while a
  // person is expected to answer (or an admin is watching), else every 15 s.
  const teamActive = teamModeActive(messages);
  const waitingForPerson = teamActive || messages.some((m) => m.parts.some((p) => p.type === "tool-requestHuman"));
  const pollTeam = !busy && (readOnly ? Boolean(teamReply) : messages.length > 0);
  const pollEvery = readOnly ? 5_000 : waitingForPerson ? 8_000 : 15_000;
  const shownCount = useRef(messages.length);
  useEffect(() => {
    shownCount.current = messages.length;
  }, [messages.length]);
  useEffect(() => {
    if (!pollTeam) return;
    const timer = setInterval(async () => {
      if (document.hidden) return;
      try {
        const res = await fetch(`/api/chat/${id}/messages?have=${shownCount.current}`, { cache: "no-store" });
        const data = (await res.json()) as { messages?: UIMessage[]; active?: boolean };
        // Customers only ever gain messages this way (never lose one still being saved).
        const changed = data.messages && (readOnly ? data.messages.length !== shownCount.current : data.messages.length > shownCount.current);
        if (!data.active && data.messages && changed) setMessages(data.messages);
      } catch {
        // offline for a moment: try again on the next tick
      }
    }, pollEvery);
    return () => clearInterval(timer);
  }, [pollTeam, pollEvery, id, readOnly, setMessages]);
  const recovering = useRecovery({
    id,
    busy,
    status,
    error,
    messages,
    initialActive,
    lastChunkAtRef: lastChunkAt,
    stop,
    setMessages,
    clearError,
    onRecovered: refreshSidebar,
  });
  const locked = busy || recovering || readOnly || !aiReady;

  const summary = useMemo(() => deriveOrderSummary(messages), [messages]);
  const shareUrl = useMemo(() => {
    if (!sharePreviewOnWhatsApp || readOnly) return null;
    const workspace = deriveWorkspace(messages);
    const uploads = new Set(workspace.filter((item) => item.kind === "uploaded").map((item) => item.url));
    const previews = workspace.filter((item) => item.kind === "generated" && !uploads.has(item.url));
    const image = previews.find((item) => item.url === summary.designUrl)?.url ?? previews.at(-1)?.url;
    if (!image || (!isStoredImage(image) && !(demo && /^\/demo\/figurine-[a-z-]+\.svg$/.test(image)))) return null;
    const studio = new URL("/studio", origin);
    studio.search = new URLSearchParams({
      utm_source: "whatsapp",
      utm_medium: "social",
      utm_campaign: "preview_share",
    }).toString();
    const imageUrl = new URL(image, origin);
    const text = `Here’s my free 3D miniature preview from ${brandName}: ${imageUrl}\nMake your own free preview: ${studio}`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }, [brandName, demo, messages, origin, readOnly, sharePreviewOnWhatsApp, summary.designUrl]);

  // One send at a time: taps can outpace React state updates on mobile.
  // When the current action started (0 = idle). A stuck action frees the studio after 2 minutes,
  // so one hung upload can't make every later tap do nothing (customer report, 3 Dec 2026).
  const sending = useRef(0);
  // The in-flight chat request. sendMessage() resolves only when the whole
  // reply has streamed (1–2 minutes for previews), so we don't await it —
  // the composer clears right away — but no new send starts until it ends.
  const inflight = useRef<Promise<void> | null>(null);
  const dispatch = useCallback((request: Promise<void>) => {
    const tracked: Promise<void> = request
      .catch(() => {}) // errors surface through useChat's `error`
      .finally(() => {
        if (inflight.current === tracked) inflight.current = null;
      });
    inflight.current = tracked;
  }, []);
  const guarded = useCallback(
    async (fn: () => Promise<void>) => {
      if ((sending.current && Date.now() - sending.current < 120_000) || locked || inflight.current) return false;
      sending.current = Date.now();
      setLocalError(null);
      try {
        await fn();
        return true;
      } catch (err) {
        setLocalError(err instanceof Error ? err.message : "Something went wrong.");
        return false;
      } finally {
        sending.current = 0;
      }
    },
    [locked],
  );

  const saveContact = useCallback(
    async (phone: string, name: string, delivery?: DeliveryAddress) => {
      const res = await fetch(`/api/chat/${id}/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(delivery ? { whatsapp: phone, name, address: delivery } : { whatsapp: phone, name }),
      });
      const data = (await res.json()) as { whatsapp?: string; error?: string };
      if (!res.ok || !data.whatsapp) throw new Error(data.error ?? "Could not save your number.");
      // Google Ads learns from this (GA4 key event "studio_lead"), once per design chat.
      try {
        const key = `y3d_lead_${id}`;
        if (!localStorage.getItem(key)) {
          localStorage.setItem(key, "1");
          track("studio_lead", { lead_source: "studio", value: STUDIO_LEAD_VALUE_INR, currency: "INR" }, { metaEventId: studioLeadEventId(id) });
          reportAdsLead({ chatId: id, whatsapp: data.whatsapp });
        }
      } catch {
        track("studio_lead", { lead_source: "studio", value: STUDIO_LEAD_VALUE_INR, currency: "INR" }, { metaEventId: studioLeadEventId(id) });
        reportAdsLead({ chatId: id, whatsapp: data.whatsapp });
      }
      setWhatsapp(data.whatsapp);
      if (name) setCustomerName(name);
      if (delivery) setAddress(delivery);
    },
    [id],
  );

  const ensureContact = useCallback((): Promise<boolean> => {
    if (whatsapp) return Promise.resolve(true);
    // Funnel step: how many visitors see the number box, and how many close it (sales plan, 11 Nov 2026).
    track("studio_gate_shown");
    setContactOpen(true);
    return new Promise((resolve) => {
      contactWaiter.current = resolve;
    });
  }, [whatsapp]);

  const upload = async (file: File): Promise<FileUIPart> => {
    const { blob, mediaType } = await downscaleImageWithin(file);
    // HEIC the browser couldn't open (Chrome on Android): the server can't read it either, so say what to do now.
    if (blob === file && (/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name))) throw new Error(UNSUPPORTED_PHOTO);
    const fd = new FormData();
    fd.append("file", new File([blob], file.name || "photo.jpg", { type: mediaType }));
    fd.append("sessionId", id);
    // Never wait forever: a dropped connection or a blocked request becomes a clear message.
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 90_000);
    let res: Response;
    try {
      res = await fetch("/api/upload", { method: "POST", body: fd, signal: ctrl.signal });
    } catch {
      throw new Error(UPLOAD_FAILED);
    } finally {
      clearTimeout(timer);
    }
    const data = (await res.json().catch(() => ({}))) as { url?: string; mediaType?: string; error?: string };
    if (!res.ok || !data.url) throw new Error(data.error ?? UPLOAD_FAILED);
    return { type: "file", mediaType: data.mediaType ?? mediaType, url: data.url, filename: file.name };
  };

  // Pure price/delivery/info questions before uploading shouldn't hit a phone-number wall
  // (20.9% of visitors cancelled at the gate when just checking price/info). Photo uploads
  // and design starts still capture WhatsApp first so the team can follow up.
  const isFreeInfoQuestion = (text: string, files: File[]) =>
    files.length === 0 &&
    /^(what does it cost|tell me more|how much|price|cost|delivery|shipping|how long)/i.test(text.trim());

  const send = (text: string, files: File[] = []) =>
    guarded(async () => {
      if (!isFreeInfoQuestion(text, files) && !(await ensureContact())) {
        throw new Error(files.length > 0 ? "Add your WhatsApp number to upload a photo." : "Add your WhatsApp number to start chatting.");
      }
      if (files.length > 0) {
        setUploading(true);
        // Funnel steps after the WhatsApp box, so a stuck or failed upload shows in Analytics.
        track("studio_upload_start", { photos: files.length });
        try {
          const parts = await Promise.all(files.map(upload)).catch((err: unknown) => {
            track("studio_upload_error", { reason: (err instanceof Error ? err.message : "unknown").slice(0, 80) });
            throw err;
          });
          dispatch(sendMessage(text ? { text, files: parts } : { files: parts }));
        } finally {
          setUploading(false);
        }
        return;
      }
      dispatch(sendMessage({ text }));
    });

  const answer = (toolCallId: string, option: string) =>
    guarded(async () => {
      await addToolOutput({ tool: "askCustomer", toolCallId, output: option });
      dispatch(sendMessage());
    });

  const placeOrder = (productId: string, productName: string) => (c: PlaceOrderChoice) =>
    void guarded(async () => {
      // The address is saved on this chat, never written into the message (the AI doesn't see it).
      await saveContact(c.whatsapp, c.name, c.address);
      const base = c.baseText ? `, base text "${c.baseText}"` : ", no base text";
      const name = c.name ? `, name "${c.name}"` : "";
      dispatch(sendMessage({
        text: `Place my order: ${productName} — ${c.sizeLabel}${base}${name}, WhatsApp ${c.whatsapp}. [product:${productId} size:${c.sizeId}]`,
      }));
    });

  // A photo chosen on a product page ("Upload your photo") starts the design by itself:
  // the WhatsApp number is asked first (send → ensureContact), then it uploads.
  const pendingChecked = useRef(false);
  useEffect(() => {
    if (pendingChecked.current) return;
    pendingChecked.current = true;
    if (readOnly || !aiReady || messages.length > 0) return;
    const file = takePendingPhoto();
    if (file) setTimeout(() => void send(chosenProduct ? `I'd like a ${chosenProduct.name.toLowerCase()}.` : "", [file]), 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the studio opens
  }, []);

  const errorText = localError ?? (error && !isNetworkError(error) ? friendlyError(error) : null);

  return (
    <div className="flex h-dvh min-h-0 overflow-hidden bg-background">
      <ContactDialog
        open={contactOpen}
        brandName={brandName}
        onSave={async (phone, name) => {
          await saveContact(phone, name);
          setContactOpen(false);
          contactWaiter.current?.(true);
          contactWaiter.current = null;
        }}
        onCancel={() => {
          track("studio_gate_cancel");
          setContactOpen(false);
          contactWaiter.current?.(false);
          contactWaiter.current = null;
        }}
      />

      {/* History sidebar: static on desktop, slide-over on mobile */}
      <aside className="hidden w-68 shrink-0 border-r border-border bg-surface lg:block">
        <Sidebar sessions={sessionLinks} activeId={id} brandName={brandName} />
      </aside>
      <div className={cn("fixed inset-0 z-50 [perspective:1200px] lg:hidden", menuOpen ? "" : "pointer-events-none")} inert={!menuOpen}>
        <div
          aria-hidden="true"
          className={cn("absolute inset-0 bg-foreground/45 transition-opacity duration-300", menuOpen ? "opacity-100" : "opacity-0")}
          onClick={() => setMenuOpen(false)}
        />
        <div
          className={cn(
            "absolute inset-y-0 left-0 w-72 origin-left bg-surface shadow-2xl transition-[transform,opacity,visibility] duration-[420ms] ease-[cubic-bezier(0.2,0.8,0.2,1)]",
            menuOpen ? "visible opacity-100 [transform:none]" : "invisible opacity-0 [transform:translateX(-40%)_rotateY(28deg)]",
          )}
        >
          <Sidebar sessions={sessionLinks} activeId={id} brandName={brandName} onClose={() => setMenuOpen(false)} />
        </div>
      </div>

      <div className="relative flex min-w-0 flex-1 flex-col">
        <div aria-hidden="true" className="y3d-bed-soft pointer-events-none absolute inset-x-0 bottom-0 h-72 opacity-70" />
        <header className="flex h-15 shrink-0 items-center justify-between gap-3 border-b border-border bg-surface px-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <button type="button" aria-label="Open menu" onClick={() => setMenuOpen(true)} className="rounded-full p-2 hover:bg-muted lg:hidden">
              <PanelLeft className="size-5" />
            </button>
            <Link href="/" className="lg:hidden" aria-label="Home">
              <LogoMark className="size-8" />
            </Link>
            <p className="truncate font-display text-base font-bold">Design studio</p>
            {demo && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-sun-soft px-2.5 py-1 text-xs font-bold text-[#8a5a00]" title="Demo mode: sample previews, no AI calls">
                <FlaskConical className="size-3.5" /> Demo mode
              </span>
            )}
          </div>
          <Link href="/" className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
            <Home className="size-4" /> <span className="hidden sm:inline">Home</span>
          </Link>
        </header>

        <StickToBottom className="relative min-h-0 flex-1 overflow-y-auto" initial={messages.length ? "instant" : false} resize="smooth">
          <StickToBottom.Content className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-3 py-6 sm:px-6">
            {messages.length === 0 && !aiReady && !readOnly && (
              <StudioOffline brandName={brandName} teamWhatsapp={teamWhatsapp} />
            )}
            {messages.length === 0 && aiReady && (
              <Welcome
                brandName={brandName}
                starters={starters}
                product={chosenProduct}
                showcase={showcase}
                facts={welcomeFacts}
                teamWhatsapp={teamWhatsapp}
                uploading={uploading}
                disabled={locked}
                onPhotos={(files) => void send(chosenProduct ? `I'd like a ${chosenProduct.name.toLowerCase()}.` : "", files)}
                onStarter={(t) => void send(t)}
              />
            )}
            {messages.map((m, mi) => (
              <MessageRow key={m.id} message={m} brandName={brandName}>
                {(m.parts as unknown as LoosePart[]).map((p, i) => {
                  const key = `${m.id}-${i}`;
                  const isLast = mi === messages.length - 1;
                  const start = m.role === "assistant" && !teamMeta(m) ? startLineFor(m.parts as unknown as LoosePart[], i) : null;
                  return (
                    <Fragment key={key}>
                    {start && (
                      <Bubble role="assistant">
                        <p data-testid="start-line">{start}</p>
                      </Bubble>
                    )}
                    <PartView
                      part={p}
                      role={teamMeta(m) ? "team" : m.role}
                      interactive={isLast && !locked}
                      whatsapp={whatsapp}
                      teamWhatsapp={teamWhatsapp}
                      designUrl={`${origin}/s/${id}`}
                      arrivesLabel={arrivesLabel}
                      customerName={customerName}
                      address={address}
                      onAnswer={answer}
                      onQuick={(t) => void send(t)}
                      onPlaceOrder={placeOrder}
                      onSaveContact={readOnly ? undefined : (phone) => saveContact(phone, "")}
                    />
                    </Fragment>
                  );
                })}
              </MessageRow>
            ))}
            {shareUrl && !busy && (
              <a
                href={shareUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-preview-share
                className={cn(buttonClass("outline", "sm"), "mx-0 h-auto self-start whitespace-normal px-3 py-2 text-left")}
                onClick={() => track("preview_whatsapp_share_tap", {}, { ga: false })}
              >
                <MessageCircle /> Share your free preview on WhatsApp
              </a>
            )}
            {status === "submitted" && <TypingIndicator />}
            {recovering && !busy && (
              <div className="mx-auto rounded-full bg-primary-soft px-4 py-2 text-sm font-medium text-primary" role="status">
                Still working on your design. Reconnecting…
              </div>
            )}
          </StickToBottom.Content>
          {messages.length > 0 && <ScrollDown />}
        </StickToBottom>

        <div className="mx-auto w-full max-w-3xl shrink-0 px-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:px-6 sm:pb-5">
          <MobileSummary summary={summary} />
          {errorText && (
            <p className="mb-2 rounded-2xl bg-[#fdf1f1] px-4 py-2.5 text-sm text-destructive" role="alert">
              {errorText}
            </p>
          )}
          {teamActive && !readOnly && (
            <p className="mb-2 text-center text-xs font-semibold text-primary" data-testid="team-mode-note">
              💬 You&apos;re chatting with the {brandName} team. They&apos;ll reply right here.
            </p>
          )}
          {readOnly && teamReply ? (
            <TeamComposer id={id} brandName={brandName} teamActive={teamActive} onMessages={setMessages} products={orderProducts} defaultProductId={orderProductId} />
          ) : readOnly ? (
            <div className="flex flex-col items-center gap-3 rounded-3xl border border-border bg-surface p-5 text-center sm:flex-row sm:justify-between sm:text-left">
              <p className="text-sm text-muted-foreground">You&apos;re viewing a shared design. Want one of your own?</p>
              <Link href="/studio" className={buttonClass("primary", "sm")}>
                <Plus /> Start my design
              </Link>
            </div>
          ) : !aiReady ? null : (
            <Composer busy={busy || recovering} uploading={uploading} onSend={send} />
          )}
          <p className="mt-2 text-center text-[11px] text-muted-foreground">
            AI previews are concepts; our team finalizes every design for printing.
          </p>
        </div>
      </div>

      <OrderPanel summary={summary} teamWhatsapp={teamWhatsapp} designUrl={`${origin}/s/${id}`} />
    </div>
  );
}

/** Reconnects after dropped connections (mobile backgrounding, flaky networks). */
function useRecovery({
  id,
  busy,
  status,
  error,
  messages,
  initialActive,
  lastChunkAtRef,
  stop,
  setMessages,
  clearError,
  onRecovered,
}: {
  id: string;
  busy: boolean;
  status: string;
  error: Error | undefined;
  messages: UIMessage[];
  initialActive: boolean;
  lastChunkAtRef: React.RefObject<number>;
  stop: () => Promise<void>;
  setMessages: (m: UIMessage[]) => void;
  clearError: () => void;
  onRecovered: () => void;
}): boolean {
  const [recovering, setRecovering] = useState(initialActive);
  const state = useRef({ busy, status, error, messages, recovering });
  const fns = useRef({ stop, setMessages, clearError, onRecovered });
  useEffect(() => {
    state.current = { busy, status, error, messages, recovering };
    fns.current = { stop, setMessages, clearError, onRecovered };
  });

  // Streamed updates mean the connection is alive.
  useEffect(() => {
    if (busy) lastChunkAtRef.current = Date.now();
  }, [busy, messages, lastChunkAtRef]);

  useEffect(() => {
    let polling = false;
    const tick = async () => {
      if (document.visibilityState !== "visible" || polling) return;
      const s = state.current;
      if (s.busy) {
        // The server heartbeats every 10s; 35s of silence = dead socket.
        if (Date.now() - lastChunkAtRef.current > 35_000) {
          await fns.current.stop();
          setRecovering(true);
        }
        return;
      }
      const lostConnection = s.status === "error" && isNetworkError(s.error);
      if (!s.recovering && !lostConnection) return;
      polling = true;
      try {
        const res = await fetch(`/api/chat/${id}/messages`, { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { messages: UIMessage[]; active: boolean };
        if (data.active) {
          setRecovering(true);
          return;
        }
        if (data.messages.length >= state.current.messages.length) fns.current.setMessages(data.messages);
        fns.current.clearError();
        setRecovering(false);
        fns.current.onRecovered();
      } catch {
        // offline — next tick retries
      } finally {
        polling = false;
      }
    };
    const interval = setInterval(tick, 4000);
    const onVisible = () => void tick();
    document.addEventListener("visibilitychange", onVisible);
    void tick();
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [id, lastChunkAtRef]);

  return recovering;
}

/**
 * Shown instead of the upload screen when no AI key is configured on the
 * server, so customers get a clear next step instead of a dead button.
 */
function StudioOffline({ brandName, teamWhatsapp }: { brandName: string; teamWhatsapp?: string }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-5 py-12 text-center" data-testid="studio-offline">
      <span className="flex size-16 items-center justify-center rounded-3xl bg-sun-soft text-3xl" aria-hidden="true">
        🛠️
      </span>
      <div className="space-y-2">
        <h1 className="text-2xl font-extrabold">Our design studio is getting ready</h1>
        <p className="text-muted-foreground">
          {teamWhatsapp
            ? `The AI previews are switched off for a moment. Send your photo to the ${brandName} team on WhatsApp and we'll design your figurine with you.`
            : "The AI previews are switched off for a moment. Please check back soon."}
        </p>
      </div>
      {teamWhatsapp && (
        <a
          href={waLink(teamWhatsapp, "Hi! I'd like a custom 3D figurine. Here's my photo:")}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClass("whatsapp", "lg")}
        >
          <MessageCircle /> Send my photo on WhatsApp
        </a>
      )}
      <Link href="/#products" className="text-sm font-semibold text-primary underline underline-offset-4">
        Browse products & prices
      </Link>
    </div>
  );
}

function MessageRow({ message, brandName, children }: { message: UIMessage; brandName: string; children: React.ReactNode }) {
  const isUser = message.role === "user";
  const team = teamMeta(message);
  return (
    <div className={cn("flex gap-2.5", isUser ? "justify-end" : "justify-start")} data-role={team ? "team" : message.role}>
      {!isUser && <LogoMark className="mt-1 size-8 shrink-0 rounded-xl" />}
      <div className={cn("flex min-w-0 flex-col gap-2.5", isUser ? "items-end" : "items-start")}>
        {team && <span className="-mb-1.5 px-1 text-xs font-bold text-primary">{team.by || `${brandName} team`} · a real person</span>}
        {children}
      </div>
    </div>
  );
}

function Bubble({ role, children }: { role: string; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "y3d-rise prose-chat max-w-[min(34rem,calc(100vw-5rem))] rounded-3xl px-4 py-2.5 text-[15px] leading-relaxed break-words",
        role === "user"
          ? "rounded-br-lg bg-primary text-primary-foreground [&_a]:text-white"
          : role === "team"
            ? "rounded-tl-lg border-2 border-primary/40 bg-primary-soft shadow-[var(--shadow-soft)]"
            : "rounded-tl-lg border border-border bg-surface shadow-[var(--shadow-soft)]",
      )}
    >
      {children}
    </div>
  );
}

function Markdown({ text }: { text: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        a: ({ href, children }) => (
          <a href={href} target="_blank" rel="noopener noreferrer">
            {children}
          </a>
        ),
        img: () => null,
      }}
    >
      {text}
    </ReactMarkdown>
  );
}

function PartView({
  part: p,
  role,
  interactive,
  whatsapp,
  teamWhatsapp,
  designUrl,
  arrivesLabel,
  customerName,
  address,
  onAnswer,
  onQuick,
  onPlaceOrder,
  onSaveContact,
}: {
  part: LoosePart;
  role: string;
  interactive: boolean;
  whatsapp: string;
  teamWhatsapp?: string;
  /** Public link to this design session, for "send my preview to WhatsApp". */
  designUrl: string;
  arrivesLabel?: string | null;
  customerName: string;
  address: DeliveryAddress | null;
  onAnswer: (toolCallId: string, option: string) => void;
  onQuick: (text: string) => void;
  onPlaceOrder: (productId: string, productName: string) => (c: PlaceOrderChoice) => void;
  /** Absent on a shared, read-only design. */
  onSaveContact?: (phone: string) => Promise<void>;
}) {
  const out = (typeof p.output === "object" ? p.output : undefined) as Record<string, unknown> | undefined;

  if (p.type === "text") {
    if (!p.text?.trim()) return null;
    // Order requests are shown as a friendly summary, not the raw tag.
    const text = role === "user" ? p.text.replace(/\s*\[product:[^\]]*\]\s*$/, "") : p.text;
    return (
      <Bubble role={role}>
        {role === "user" ? <p className="whitespace-pre-wrap">{text}</p> : <Markdown text={text} />}
      </Bubble>
    );
  }

  if (p.type === "file" && p.mediaType?.startsWith("image/") && p.url) return role === "team" ? <TeamImage url={p.url} /> : <UploadedThumb url={p.url} />;

  if (p.type === "tool-askCustomer") {
    const input = p.input as { question?: string; options?: string[] } | undefined;
    if (!input?.question || (p.state !== "input-available" && p.state !== "output-available")) return null;
    return (
      <Bubble role="assistant">
        <QuickReplies
          question={input.question}
          options={input.options ?? []}
          chosen={typeof p.output === "string" ? p.output : undefined}
          answered={p.state === "output-available"}
          disabled={!interactive}
          onChoose={(o) => p.toolCallId && onAnswer(p.toolCallId, o)}
        />
      </Bubble>
    );
  }

  if (IMAGE_PARTS.has(p.type)) {
    if (p.state === "input-streaming" || p.state === "input-available") {
      return <WorkingCard label={WORKING_LABEL[p.type] ?? "Working…"} />;
    }
    if (p.state === "output-error") return <ErrorCard message="That didn't work. Please try again." />;
    if (p.state !== "output-available" || !out) return null;
    if (out.error) return null; // the assistant explains errors in text
    const urls = out.imageUrls as string[] | undefined;
    if (urls?.length) {
      const labels = out.optionLabels as string[] | undefined;
      return (
        <>
          <TrackEvent
            event="preview_created"
            persist
            dedupeKey={`preview:${p.toolCallId ?? urls[0]}`}
            params={{ previews: urls.length }}
            metaEventId={p.toolCallId ? previewEventId(p.toolCallId) : undefined}
          />
          <PreviewOptions
            urls={urls}
            labels={labels}
            descriptions={out.optionDescriptions as string[] | undefined}
            recommendedIndex={out.recommendedIndex as number | undefined}
            arrivesLabel={arrivesLabel}
            whatsappUrl={teamWhatsapp ? waLink(teamWhatsapp, `Hi! Here are my design previews: ${designUrl}\nCould you help me pick a size or tweak them?`) : undefined}
            disabled={!interactive}
            onChoose={(i) => onQuick(`I'll go with the ${labels?.[i] ?? `option ${i + 1}`} look. Let's continue with that one.`)}
          />
        </>
      );
    }
    if (typeof out.imageUrl === "string") {
      return (
        <DesignCard
          url={out.imageUrl}
          disabled={!interactive}
          whatsappUrl={teamWhatsapp ? waLink(teamWhatsapp, `Hi! Here's my design preview: ${designUrl}\nI'd like to check something before I order.`) : undefined}
          onKeep={() => onQuick("I love this one. Let's order it!")}
          onRevise={() => onQuick("Can we tweak this?")}
        />
      );
    }
    return null;
  }

  if (p.type === "tool-showOrderCard" && p.state === "output-available" && out && !out.error) {
    return (
      <OrderCard
        imageUrl={String(out.imageUrl)}
        productName={String(out.productName)}
        sizes={(out.sizes as { id: string; label: string; priceInr: number | null }[]) ?? []}
        recommendedSizeIds={out.recommendedSizeIds as string[] | undefined}
        defaultSizeId={out.defaultSizeId as string | undefined}
        sizeRule={out.sizeRule as string | undefined}
        arrivesLabel={arrivesLabel}
        initialBaseText={out.baseText as string | undefined}
        initialWhatsapp={whatsapp}
        initialName={customerName}
        initialAddress={address}
        disabled={!interactive}
        onPlaceOrder={onPlaceOrder(String(out.productId), String(out.productName))}
      />
    );
  }

  if (p.type === "tool-placeOrder" && p.state === "output-available" && out?.ok) {
    return (
      <OrderPlacedCard
        imageUrl={out.imageUrl as string}
        productName={out.productName as string}
        sizeLabel={out.sizeLabel as string}
        baseText={out.baseText as string | undefined}
        priceInr={out.priceInr as number | null}
        whatsapp={out.whatsapp as string}
        paymentUrl={out.paymentUrl as string | null}
        orderUrl={out.orderUrl as string}
        orderNumber={typeof out.orderNumber === "string" ? out.orderNumber : undefined}
        teamWhatsappUrl={currentTeamLink(out.teamWhatsappUrl as string | null, teamWhatsapp)}
      />
    );
  }

  if (p.type === "tool-requestHuman" && p.state === "output-available" && out?.ok) {
    return (
      <HandoffCard
        whatsappUrl={currentTeamLink(out.whatsappUrl as string | null, teamWhatsapp)}
        email={out.email as string | null}
        savedWhatsapp={whatsapp}
        onSaveContact={onSaveContact}
      />
    );
  }

  return null;
}

function TypingIndicator() {
  return (
    <div className="flex items-center gap-2.5" role="status" aria-label="Assistant is typing">
      <LogoMark className="size-8 rounded-xl" />
      <div className="flex gap-1 rounded-3xl rounded-tl-lg border border-border bg-surface px-4 py-3.5">
        {[0, 1, 2].map((i) => (
          <span key={i} className="size-2 animate-bounce rounded-full bg-primary/60" style={{ animationDelay: `${i * 120}ms` }} />
        ))}
      </div>
    </div>
  );
}

function ScrollDown() {
  const { isAtBottom, scrollToBottom } = useStickToBottomContext();
  if (isAtBottom) return null;
  return (
    <button
      type="button"
      aria-label="Scroll to latest"
      onClick={() => void scrollToBottom()}
      className="sticky bottom-4 z-10 ml-auto block rounded-full border border-border bg-surface p-2.5 shadow-[var(--shadow-soft)] hover:bg-muted"
    >
      <ArrowDown className="size-4" />
    </button>
  );
}

function Sidebar({
  sessions,
  activeId,
  brandName,
  onClose,
}: {
  sessions: SessionLink[];
  activeId: string;
  brandName: string;
  onClose?: () => void;
}) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <Link href="/" onClick={onClose}>
          <Logo name={brandName} />
        </Link>
        {onClose && (
          <button type="button" aria-label="Close menu" onClick={onClose} className="rounded-full p-1.5 hover:bg-muted">
            <X className="size-5" />
          </button>
        )}
      </div>
      <div className="space-y-1 px-3">
        <a href="/studio" className={cn(buttonClass("primary", "sm"), "mb-2 w-full")}>
          <Plus /> New design
        </a>
        <Link href="/chats" onClick={onClose} className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
          <MessagesSquare className="size-4" /> My designs
        </Link>
        <Link href="/images" onClick={onClose} className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
          <Images className="size-4" /> My images
        </Link>
      </div>
      <p className="px-6 pt-5 pb-2 text-xs font-bold tracking-wide text-muted-foreground uppercase">Recent</p>
      <nav className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-3 pb-4" aria-label="Recent designs">
        {sessions.length === 0 && <p className="px-3 text-sm text-muted-foreground">No designs yet</p>}
        {sessions.map((s) => (
          <Link
            key={s.id}
            href={`/s/${s.id}`}
            onClick={onClose}
            title={s.title}
            className={cn(
              "block truncate rounded-xl px-3 py-2 text-sm transition",
              s.id === activeId ? "bg-primary-soft font-semibold text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {s.title}
          </Link>
        ))}
      </nav>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className={cn("truncate text-right font-semibold", !value && "font-normal text-muted-foreground/60")}>{value ?? "—"}</span>
    </div>
  );
}

function OrderPanel({ summary, teamWhatsapp, designUrl }: { summary: OrderSummary; teamWhatsapp?: string; designUrl: string }) {
  return (
    <aside className="hidden w-80 shrink-0 flex-col gap-5 overflow-y-auto border-l border-border bg-surface p-6 xl:flex" aria-label="Your order">
      <h2 className="text-xs font-bold tracking-wide text-muted-foreground uppercase">Your order</h2>
      <div className="flex aspect-square items-center justify-center overflow-hidden rounded-3xl border border-border bg-white">
        {summary.designUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={summary.designUrl} alt="Current design" className="size-full object-contain" />
        ) : (
          <p className="px-6 text-center text-sm text-muted-foreground">Your design will appear here.</p>
        )}
      </div>
      <div className="space-y-2.5">
        <SummaryRow label="Product" value={summary.productName} />
        <SummaryRow label="Size" value={summary.sizeLabel && withInches(summary.sizeLabel)} />
        <SummaryRow label="Base text" value={summary.baseText} />
        <SummaryRow label="Images" value={summary.imageCount ? String(summary.imageCount) : undefined} />
        {summary.orderId && <SummaryRow label="Total" value={summary.priceInr ? formatInr(summary.priceInr) : "Quote"} />}
      </div>
      {summary.orderId && (
        <Link href={`/order/${summary.orderId}`} className={buttonClass("outline", "sm")}>
          View order status
        </Link>
      )}
      {teamWhatsapp && (
        <a
          href={waLink(teamWhatsapp, `Hi! I need help with my design: ${designUrl}`)}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-auto inline-flex items-center gap-2 rounded-2xl bg-mint-soft p-4 text-sm font-semibold text-[#0b7a5b] hover:brightness-95"
        >
          <MessageCircle className="size-5" /> Need a hand? Chat with our team
        </a>
      )}
    </aside>
  );
}

function MobileSummary({ summary }: { summary: OrderSummary }) {
  const chips = [
    summary.productName && { k: "Product", v: summary.productName },
    summary.sizeLabel && { k: "Size", v: withInches(summary.sizeLabel) },
    summary.baseText && { k: "Base", v: summary.baseText },
  ].filter(Boolean) as { k: string; v: string }[];
  if (!chips.length) return null;
  return (
    <div className="mb-2 flex gap-2 overflow-x-auto scrollbar-none xl:hidden" aria-label="Order summary">
      {chips.map((c) => (
        <span key={c.k} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface px-3 py-1.5 text-xs shadow-[var(--shadow-soft)]">
          <span className="text-muted-foreground">{c.k}</span>
          <span className="max-w-40 truncate font-semibold">{c.v}</span>
        </span>
      ))}
    </div>
  );
}
