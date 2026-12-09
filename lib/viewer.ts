import "server-only";
import { createHmac, randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { ads } from "@/config/ads";
import type { Session } from "@/lib/auth/session";

/**
 * A stable key for the current viewer: the account id, or a random id in a first-party cookie for guests.
 * Used for guest usage counts and ad frequency caps only. Callable from route handlers (it may set the cookie).
 */
export async function viewerKey(session: Session | null): Promise<string> {
  if (session) return `u:${session.userId}`;
  const jar = await cookies();
  let id = jar.get(ads.viewerCookie)?.value;
  if (!id || !/^[0-9a-f-]{36}$/.test(id)) {
    id = randomUUID();
    jar.set(ads.viewerCookie, id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && !process.env.E2E, path: "/", maxAge: ads.viewerCookieDays * 86_400 });
  }
  return `a:${id}`;
}

/** Salted hash, so stored ad events can't be joined back to an account or cookie without the secret. */
export function viewerHash(key: string): string {
  const salt = process.env.AUTH_SECRET || "shockwire-dev-secret-not-for-production-use-0000";
  return createHmac("sha256", salt).update(`viewer:${key}`).digest("base64url").slice(0, 22);
}
