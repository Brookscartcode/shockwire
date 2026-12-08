import { connection } from "next/server";
import { NextResponse } from "next/server";
import { exportAccount } from "@/lib/account";
import { getSession } from "@/lib/auth/session";
import { hasDatabase } from "@/lib/db";

export async function GET() {
  await connection();
  if (!hasDatabase()) return NextResponse.json({ error: "Accounts aren't set up on this server yet." }, { status: 503 });
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sign in to export your data." }, { status: 401 });
  const data = await exportAccount(session);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="shockwire-export.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
