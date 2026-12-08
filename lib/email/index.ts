import "server-only";

/**
 * Email delivery. Resend arrives in Phase 5. Until then, in development the message is logged to the
 * server console and the caller shows the link on screen; in production nothing is sent and sign-in
 * reports that email isn't configured.
 */
export async function sendEmail(msg: { to: string; subject: string; text: string }): Promise<boolean> {
  if (process.env.RESEND_API_KEY) {
    // Phase 5: send through Resend with React Email templates.
    throw new Error("Resend delivery arrives in Phase 5.");
  }
  if (process.env.NODE_ENV !== "production" || process.env.E2E) {
    console.info(`[email:dev] to=<redacted> subject="${msg.subject}"\n${msg.text}`);
  }
  return false;
}

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}
