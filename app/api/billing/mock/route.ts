import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import { billingErrorResponse } from "@/lib/billing/http";
import { completeMockCheckout, mockBillingEnabled, mockPortalAction, readMockCheckoutToken } from "@/lib/billing/mock";
import { mockActionSchema } from "@/lib/billing/schema";

/** Test-mode checkout and portal actions. 404 wherever real billing is configured or mock is off. */
export async function POST(req: NextRequest) {
  if (!mockBillingEnabled()) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const parsed = mockActionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "That request wasn't valid." }, { status: 400 });
  const a = parsed.data;
  try {
    if (a.type === "checkout") {
      const p = readMockCheckoutToken(a.token);
      if (!p || p.userId !== session.userId) return NextResponse.json({ error: "This checkout expired. Start again from Pricing." }, { status: 410 });
      const r = await completeMockCheckout(p, a.card);
      return NextResponse.json({ ok: true, plan: r.last?.plan ?? null });
    }
    const r = await mockPortalAction(session.userId, a);
    return NextResponse.json({ ok: true, plan: r.last?.plan ?? null, events: r.events.map((e) => e.type) });
  } catch (e) {
    return billingErrorResponse(e, `mock ${a.type}`);
  }
}
