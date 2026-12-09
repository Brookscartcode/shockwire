import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import { openPortal } from "@/lib/billing";
import { billingErrorResponse, originOf } from "@/lib/billing/http";

/** The customer portal: upgrade, downgrade, cancel, update the card. */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  try {
    return NextResponse.json({ url: await openPortal(session, originOf(req)) });
  } catch (e) {
    return billingErrorResponse(e, "portal");
  }
}
