import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { auth as authConfig } from "@/config/auth";
import type { Claims } from "@/lib/db";

/**
 * Sessions are HS256 JWTs in an httpOnly cookie, with the same claims Supabase Auth issues
 * (sub, email, role "authenticated", aud "authenticated"), so RLS policies read them the same way.
 */

const DEV_SECRET = "shockwire-dev-secret-not-for-production-use-0000";

function secret(): Uint8Array {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) {
    if (process.env.NODE_ENV === "production" && !process.env.E2E) {
      throw new Error("AUTH_SECRET must be set to at least 32 characters in production.");
    }
    return new TextEncoder().encode(DEV_SECRET);
  }
  return new TextEncoder().encode(s);
}

export interface Session {
  userId: string;
  email: string;
}

export async function createSessionToken(s: Session): Promise<string> {
  return new SignJWT({ email: s.email, role: "authenticated" })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(s.userId)
    .setAudience("authenticated")
    .setIssuedAt()
    .setExpirationTime(`${authConfig.sessionDays}d`)
    .sign(secret());
}

export async function verifySessionToken(token: string): Promise<Session | null> {
  try {
    const { payload } = await jwtVerify(token, secret(), { audience: "authenticated", algorithms: ["HS256"] });
    if (typeof payload.sub !== "string" || typeof payload.email !== "string") return null;
    return { userId: payload.sub, email: payload.email };
  } catch {
    return null;
  }
}

export const sessionCookie = {
  name: authConfig.cookieName,
  options: {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production" && !process.env.E2E,
    path: "/",
    maxAge: authConfig.sessionDays * 86_400,
  },
};

/** The signed-in user for this request, or null. Reading cookies makes the caller dynamic. */
export async function getSession(): Promise<Session | null> {
  const token = (await cookies()).get(authConfig.cookieName)?.value;
  return token ? verifySessionToken(token) : null;
}

export function claimsFor(s: Session): Claims {
  return { sub: s.userId, email: s.email, role: "authenticated" };
}
