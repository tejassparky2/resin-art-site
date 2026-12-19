"use client";

import { useActionState, useState } from "react";
import { disconnectPrintBotAction, findPrintChatAction, savePrintBotTokenAction, testPrintBotAction } from "@/app/admin/print-actions";
import { ConfirmAction, Feedback, SubmitButton } from "@/components/admin/forms";
import { buttonClass } from "@/components/ui/button";
import { Badge, Input, Label } from "@/components/ui/primitives";

/** Set up the print bot: its own token and chat, never the orders bot's. The token is never sent back to the browser. */
export function PrintBotSetup({ username, connected }: { username: string; connected: boolean }) {
  const [token, saveToken] = useActionState(savePrintBotTokenAction, undefined);
  const [chat, findChat] = useActionState(findPrintChatAction, undefined);
  const [test, sendTest] = useActionState(testPrintBotAction, undefined);
  const [open, setOpen] = useState(false);
  return (
    <section id="telegram" className="scroll-mt-40 space-y-3 rounded-2xl border border-border bg-surface p-4" data-testid="print-bot">
      <h2 className="flex flex-wrap items-center gap-2 text-xl font-extrabold">
        Print messages on Telegram <Badge tone={connected ? "mint" : "sun"}>{connected ? "On" : "Not set up"}</Badge>
      </h2>
      <p className="text-sm text-muted-foreground">
        A separate bot, only for prints: when a print should be paused, with the colours to change, and when a print should be finished. Your orders bot stays as it is.
      </p>
      {connected && (
        <div className="flex flex-wrap items-center gap-3">
          <form action={sendTest} className="flex flex-wrap items-center gap-3">
            <SubmitButton size="sm" variant="outline">Send a test print message</SubmitButton>
            <Feedback state={test} />
          </form>
          <ConfirmAction action={disconnectPrintBotAction} confirm="Turn off print messages?" className="text-destructive">Turn off print messages</ConfirmAction>
          <button type="button" onClick={() => setOpen(!open)} className="cursor-pointer text-sm underline underline-offset-4">Change bot</button>
        </div>
      )}
      {(!connected || open) && (
        <ol className="list-decimal space-y-4 pl-5 text-sm">
          <li className="space-y-2">
            <p>
              In Telegram open <a href="https://t.me/BotFather" target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-4">@BotFather</a>, send <span className="font-mono">/newbot</span>, and make a <b>new</b> bot, e.g. “Yours3D Prints”. Paste the token it sends you here:
            </p>
            <form action={saveToken} className="space-y-2">
              <Label htmlFor="print-bot-token">Print bot token</Label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input id="print-bot-token" name="token" type="password" autoComplete="off" spellCheck={false} placeholder={username ? `Connected to @${username}` : "123456789:AAE…"} />
                <SubmitButton size="sm" className="sm:h-11">Save print bot</SubmitButton>
              </div>
              <Feedback state={token} />
            </form>
          </li>
          <li className="space-y-2">
            <p>Open your new bot, press <b>Start</b>, then come back and tap Connect.</p>
            {username && (
              <form action={findChat} className="flex flex-wrap items-center gap-3">
                <a href={`https://t.me/${username}`} target="_blank" rel="noopener noreferrer" className={buttonClass("outline", "sm")}>Open @{username}</a>
                <SubmitButton size="sm">Connect</SubmitButton>
                <Feedback state={chat} />
              </form>
            )}
          </li>
        </ol>
      )}
    </section>
  );
}
