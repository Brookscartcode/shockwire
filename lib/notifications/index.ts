import "server-only";
import { notifyRules } from "@/config/notifications";
import type { Db } from "@/lib/db";
import { emailConfigured, escapeHtml, sendEmail } from "@/lib/email";
import { canPush, localDate } from "./policy";
import { pushConfigured, sendPush } from "./push";

/**
 * Notifications (BUILD_PROMPT 8): always in the app; also by push when the kind allows it and the user's
 * cap and quiet hours permit; also by email for the briefing and billing. Every row has a dedupe key, so a
 * job that runs twice can't notify twice.
 */

export type NotificationKind = "high_impact" | "watchlist_event" | "story_update" | "price_alert" | "event_alert" | "briefing" | "reply" | "ai_review" | "billing";

export interface NewNotification {
  userId: string;
  kind: NotificationKind;
  title: string;
  body: string;
  url: string | null;
  dedupeKey: string;
  /** Plain-text and HTML email bodies, for kinds that email. */
  email?: { subject: string; text: string; html?: string };
}

export interface DeliveryReport {
  created: number;
  pushed: number;
  emailed: number;
  pushSkipped: number;
}

const siteUrl = () => process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

/** Insert notifications (service role) and deliver the new ones. Returns counts. */
export async function notify(c: Db, items: NewNotification[], nowMs = Date.now()): Promise<DeliveryReport> {
  const report: DeliveryReport = { created: 0, pushed: 0, emailed: 0, pushSkipped: 0 };
  if (!items.length) return report;
  const inserted: (NewNotification & { id: string })[] = [];
  for (const n of items) {
    const r = await c.query<{ id: string }>(
      `insert into public.notifications (user_id, kind, title, body, url, dedupe_key)
       values ($1, $2, $3, $4, $5, $6) on conflict (user_id, dedupe_key) do nothing returning id`,
      [n.userId, n.kind, n.title.slice(0, 140), n.body.slice(0, 500), n.url, n.dedupeKey],
    );
    if (r.rows[0]) inserted.push({ ...n, id: r.rows[0].id });
  }
  report.created = inserted.length;
  if (!inserted.length) return report;

  const userIds = [...new Set(inserted.map((n) => n.userId))];
  const prefs = await c.query(
    `select p.user_id, p.timezone, to_char(p.quiet_start, 'HH24:MI') as quiet_start, to_char(p.quiet_end, 'HH24:MI') as quiet_end,
            p.daily_push_cap, p.push_enabled, p.email_briefing, u.email
       from public.notification_prefs p join auth.users u on u.id = p.user_id
      where p.user_id = any($1::uuid[])`,
    [userIds],
  );
  const prefBy = new Map(prefs.rows.map((r) => [r.user_id as string, r]));
  const doPush = pushConfigured();
  const subs = doPush
    ? (await c.query("select user_id, endpoint, p256dh, auth from public.push_subscriptions where user_id = any($1::uuid[])", [userIds])).rows
    : [];
  const pushedToday = new Map<string, number>();

  for (const n of inserted) {
    const p = prefBy.get(n.userId);
    if (!p) continue;
    if ((notifyRules.pushKinds as readonly string[]).includes(n.kind)) {
      const mine = subs.filter((s) => s.user_id === n.userId);
      if (!doPush || !mine.length) {
        report.pushSkipped++;
      } else {
        if (!pushedToday.has(n.userId)) {
          const day = localDate(nowMs, p.timezone);
          const cnt = await c.query<{ n: number }>(
            `select count(*)::int as n from public.notifications
              where user_id = $1 and push_sent_at is not null and (push_sent_at at time zone $2)::date = $3::date`,
            [n.userId, p.timezone, day],
          );
          pushedToday.set(n.userId, cnt.rows[0].n);
        }
        const gate = canPush(nowMs, { timezone: p.timezone, quietStart: p.quiet_start, quietEnd: p.quiet_end, dailyPushCap: p.daily_push_cap, pushEnabled: p.push_enabled }, pushedToday.get(n.userId)!);
        if (gate.ok) {
          let sent = false;
          for (const s of mine) {
            const outcome = await sendPush(s, { title: n.title, body: n.body, url: n.url, tag: n.dedupeKey });
            if (outcome === "sent") {
              sent = true;
              await c.query("update public.push_subscriptions set last_ok_at = now() where endpoint = $1", [s.endpoint]);
            } else if (outcome === "gone") {
              await c.query("delete from public.push_subscriptions where endpoint = $1", [s.endpoint]);
            }
          }
          if (sent) {
            await c.query("update public.notifications set push_sent_at = now() where id = $1", [n.id]);
            pushedToday.set(n.userId, pushedToday.get(n.userId)! + 1);
            report.pushed++;
          }
        } else {
          report.pushSkipped++;
        }
      }
    }
    const wantsEmail = n.kind === "briefing" ? p.email_briefing : true;
    if (n.email && wantsEmail && p.email && (notifyRules.emailKinds as readonly string[]).includes(n.kind)) {
      const ok = await sendEmail({ to: p.email, subject: n.email.subject, text: n.email.text, html: n.email.html, idempotencyKey: `${n.userId}:${n.dedupeKey}` }).catch(() => false);
      if (ok) {
        await c.query("update public.notifications set email_sent_at = now() where id = $1", [n.id]);
        report.emailed++;
      }
    }
  }
  return report;
}

/** A plain email body with a link back to the app. */
export function simpleEmail(title: string, lines: string[], path: string): { text: string; html: string } {
  const url = `${siteUrl()}${path}`;
  const text = [title, "", ...lines, "", url, "", "Information only, not investment advice. Change emails in Settings, Notifications."].join("\n");
  const html = `<div style="font-family:system-ui,sans-serif;max-width:560px"><h2>${escapeHtml(title)}</h2>${lines.map((l) => `<p>${escapeHtml(l)}</p>`).join("")}<p><a href="${escapeHtml(url)}">Open SHOCKWIRE</a></p><p style="color:#666;font-size:12px">Information only, not investment advice. Change emails in Settings, Notifications.</p></div>`;
  return { text, html };
}

export function channelsConfigured() {
  return { push: pushConfigured(), email: emailConfigured() };
}
