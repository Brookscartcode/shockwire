import "server-only";

/**
 * Email delivery through Resend's HTTP API (https://resend.com/docs/api-reference/emails/send-email).
 * Needs RESEND_API_KEY and EMAIL_FROM (a sender on a domain verified in Resend). Without a key, development
 * logs the message and the caller shows any link on screen; production sends nothing.
 */
export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
  /** Resend drops repeats of the same key for 24 hours, so a retried job can't double-send. */
  idempotencyKey?: string;
}

export async function sendEmail(msg: EmailMessage): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (key) {
    const from = process.env.EMAIL_FROM;
    if (!from) {
      console.warn("[email] RESEND_API_KEY is set but EMAIL_FROM is empty; not sending.");
      return false;
    }
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${key}`,
        "content-type": "application/json",
        ...(msg.idempotencyKey ? { "idempotency-key": msg.idempotencyKey.slice(0, 256) } : {}),
      },
      body: JSON.stringify({ from, to: [msg.to], subject: msg.subject, text: msg.text, ...(msg.html ? { html: msg.html } : {}) }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      console.warn(`[email] Resend returned ${res.status}`);
      return false;
    }
    return true;
  }
  if (process.env.NODE_ENV !== "production" || process.env.E2E) {
    console.info(`[email:dev] to=<redacted> subject="${msg.subject}"\n${msg.text}`);
  }
  return false;
}

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

/** Escape text for the simple HTML bodies we send. */
export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
}
