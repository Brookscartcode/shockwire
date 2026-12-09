import "server-only";
import { referrals } from "@/config/plans";
import { asService } from "@/lib/db";

/**
 * Attach a referral when a new account finishes onboarding. Only accounts younger than the cookie's
 * lifetime count, never self-referrals, and only the first referral sticks.
 */
export async function attachReferral(userId: string, code: string): Promise<boolean> {
  if (!/^[a-z0-9]{6,12}$/.test(code)) return false;
  return asService(async (c) => {
    const r = await c.query(
      `insert into public.referrals (referee_id, referrer_id)
       select me.id, ref.id from public.profiles me, public.profiles ref
       where me.id = $1 and ref.referral_code = $2 and ref.id <> me.id
         and me.created_at > now() - make_interval(days => $3)
         and not exists (select 1 from public.subscriptions s where s.user_id = me.id)
       on conflict (referee_id) do nothing`,
      [userId, code, referrals.cookieDays],
    );
    return Boolean(r.rowCount);
  });
}
