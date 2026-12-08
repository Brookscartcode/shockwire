import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { auth as authConfig } from "@/config/auth";
import { asService } from "@/lib/db";
import { sendEmail } from "@/lib/email";

/**
 * Auth adapter. The local adapter below implements magic links on plain Postgres (auth.users and
 * auth.magic_links from db/local/supabase-shim.sql). A Supabase adapter implements the same two
 * methods with @supabase/ssr (signInWithOtp / verifyOtp) when NEXT_PUBLIC_SUPABASE_URL is set.
 */
export interface AuthAdapter {
  /** Sends a sign-in link. Returns the link itself only in development, when no email provider is configured. */
  sendMagicLink(email: string, callbackUrl: (token: string) => string): Promise<{ devLink?: string }>;
  /** Exchanges a one-time token for a user, creating the user on first sign-in. */
  verifyMagicLink(token: string): Promise<{ userId: string; email: string; isNew: boolean } | null>;
  /** Deletes the user and, through cascades, everything they own. */
  deleteUser(userId: string): Promise<void>;
}

const hash = (t: string) => createHash("sha256").update(t).digest("hex");

export const localAuth: AuthAdapter = {
  async sendMagicLink(email, callbackUrl) {
    const token = randomBytes(32).toString("base64url");
    await asService((c) =>
      c.query("insert into auth.magic_links (token_hash, email, expires_at) values ($1, $2, now() + make_interval(mins => $3))", [
        hash(token),
        email,
        authConfig.magicLinkMinutes,
      ]),
    );
    const link = callbackUrl(token);
    const delivered = await sendEmail({
      to: email,
      subject: "Your SHOCKWIRE sign-in link",
      text: `Tap to sign in: ${link}\n\nThe link works once and expires in ${authConfig.magicLinkMinutes} minutes. If you didn't ask for it, ignore this email.`,
    });
    return delivered ? {} : { devLink: link };
  },

  async verifyMagicLink(token) {
    return asService(async (c) => {
      const { rows } = await c.query<{ email: string }>(
        "update auth.magic_links set used_at = now() where token_hash = $1 and used_at is null and expires_at > now() returning email",
        [hash(token)],
      );
      const email = rows[0]?.email;
      if (!email) return null;
      const existing = await c.query<{ id: string }>("select id from auth.users where email = $1", [email]);
      if (existing.rows[0]) {
        await c.query("update auth.users set last_sign_in_at = now() where id = $1", [existing.rows[0].id]);
        return { userId: existing.rows[0].id, email, isNew: false };
      }
      const created = await c.query<{ id: string }>(
        "insert into auth.users (email, email_confirmed_at, last_sign_in_at) values ($1, now(), now()) returning id",
        [email],
      );
      return { userId: created.rows[0].id, email, isNew: true };
    });
  },

  async deleteUser(userId) {
    await asService(async (c) => {
      await c.query("insert into public.audit_log (actor_id, action, target_type, target_id) values (null, 'account.deleted', 'user', $1)", [userId]);
      await c.query("delete from auth.magic_links where email = (select email from auth.users where id = $1)", [userId]);
      await c.query("delete from auth.users where id = $1", [userId]);
    });
  },
};

export function authAdapter(): AuthAdapter {
  return localAuth;
}
