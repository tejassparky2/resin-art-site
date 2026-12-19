/**
 * Runs once when the server starts. Background job: Telegram reminders for
 * follow-up messages that are due (lib/follow-up-reminders.ts), and a
 * re-check of every order's source (lib/data/order-source.ts). Set
 * FOLLOW_UP_REMINDERS=off to disable (the end-to-end tests do).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // Re-check every order's source from all clues every 6 hours (lib/data/order-source.ts).
  if (process.env.ORDER_SOURCE_RECHECK !== "off" && process.env.FOLLOW_UP_REMINDERS !== "off") {
    const { startOrderSourceRecheck } = await import("./lib/data/order-source");
    startOrderSourceRecheck();
  }
  // Print pauses and finishes, from the separate print bot (lib/print-alerts.ts). Does nothing until that bot is set up.
  const { startPrintAlerts } = await import("./lib/print-alerts");
  startPrintAlerts();
  // The U1 bridge: reads the printer (GET only) through the owner's PC and updates the print queue. Off without U1_URL.
  if (process.env.FOLLOW_UP_REMINDERS !== "off") {
    const { startPrinterBridge } = await import("./lib/printer-bridge");
    startPrinterBridge();
  }
  if (process.env.FOLLOW_UP_REMINDERS === "off") return;
  const { startFollowUpReminders } = await import("./lib/follow-up-reminders");
  startFollowUpReminders();
}
