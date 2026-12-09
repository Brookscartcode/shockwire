import { connection, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { billingStatus } from "@/lib/billing";
import { hasDatabase } from "@/lib/db";

export async function GET() {
  await connection();
  const session = hasDatabase() ? await getSession() : null;
  return NextResponse.json(await billingStatus(session), { headers: { "Cache-Control": "private, no-store" } });
}
