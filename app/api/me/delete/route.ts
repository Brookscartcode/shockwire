import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { authAdapter } from "@/lib/auth/adapter";
import { getSession, sessionCookie } from "@/lib/auth/session";
import { hasDatabase } from "@/lib/db";
import { cancelBillingForDeletion } from "@/lib/billing";

const body = z.object({ confirm: z.literal("DELETE") });

export async function POST(req: NextRequest) {
  if (!hasDatabase()) return NextResponse.json({ error: "Accounts aren't set up on this server yet." }, { status: 503 });
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!body.safeParse(await req.json().catch(() => null)).success) {
    return NextResponse.json({ error: "Type DELETE to confirm." }, { status: 400 });
  }
  try {
    await cancelBillingForDeletion(session.userId);
  } catch (e) {
    console.error("[api/me/delete] billing", (e as Error).message);
    return NextResponse.json({ error: "We couldn't cancel your subscription just now, so nothing was deleted. Try again in a minute." }, { status: 502 });
  }
  await authAdapter().deleteUser(session.userId);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(sessionCookie.name, "", { ...sessionCookie.options, maxAge: 0 });
  return res;
}
