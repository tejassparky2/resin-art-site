/**
 * Event ids shared by the browser Pixel and the server Conversions API, so Meta
 * counts each event once (client-safe; lib/meta.ts is server-only).
 */
export const previewEventId = (toolCallId: string) => `preview-${toolCallId}`;

/** A studio lead (WhatsApp number given), once per design chat (owner, 5 Nov 2026). */
export const studioLeadEventId = (sessionId: string) => `lead-${sessionId}`;
