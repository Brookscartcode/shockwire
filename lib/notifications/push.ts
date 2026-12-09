import "server-only";
import { sendNotification, setVapidDetails } from "web-push";

/**
 * Web Push with VAPID (BUILD_PROMPT 8, 11.1). Generate keys once with `pnpm dlx web-push generate-vapid-keys`
 * and set VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT (mailto: or https: URL). Without them, push
 * is skipped and notifications stay in the app. On iOS, Web Push needs the PWA on the Home Screen.
 */

let configured: boolean | null = null;

export function pushConfigured(): boolean {
  if (configured !== null) return configured;
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  configured = Boolean(pub && priv && subject);
  if (configured) setVapidDetails(subject!, pub!, priv!);
  return configured;
}

export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export type PushOutcome = "sent" | "gone" | "failed" | "skipped";

export async function sendPush(target: PushTarget, payload: { title: string; body: string; url: string | null; tag: string }): Promise<PushOutcome> {
  if (!pushConfigured()) return "skipped";
  try {
    await sendNotification({ endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } }, JSON.stringify(payload), { TTL: 6 * 3600, urgency: "normal" });
    return "sent";
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return "gone";
    console.warn("[push] failed", status ?? (e instanceof Error ? e.message : e));
    return "failed";
  }
}
