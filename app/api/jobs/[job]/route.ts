import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { jobNames, type JobName } from "@/config/jobs";
import { hasDatabase } from "@/lib/db";
import { runNamedJob } from "@/lib/jobs";

/**
 * Scheduled jobs (BUILD_PROMPT 11.3). Called by Supabase Cron or Vercel Cron with
 * `Authorization: Bearer $CRON_SECRET` (Vercel Cron sends a GET with that header). Without CRON_SECRET the
 * endpoint is closed, except in development.
 */
export const maxDuration = 300;

const params = z.object({ job: z.enum(jobNames as [JobName, ...JobName[]]) });

function authorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return process.env.NODE_ENV !== "production";
  const got = req.headers.get("authorization") ?? "";
  const want = `Bearer ${secret}`;
  return got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

async function handle(req: NextRequest, ctx: RouteContext<"/api/jobs/[job]">) {
  if (!authorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = params.safeParse(await ctx.params);
  if (!parsed.success) return NextResponse.json({ error: "Unknown job" }, { status: 404 });
  if (!hasDatabase()) return NextResponse.json({ error: "Jobs need DATABASE_URL." }, { status: 503 });
  const result = await runNamedJob(parsed.data.job);
  return NextResponse.json(result, { status: result.status === "failed" ? 500 : 200, headers: { "Cache-Control": "no-store" } });
}

export const GET = handle;
export const POST = handle;
