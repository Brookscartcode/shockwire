import "server-only";
import { jobLimits, type JobName } from "@/config/jobs";
import { asService } from "@/lib/db";
import { sendEmail } from "@/lib/email";

export interface JobResult {
  job: JobName;
  runId: number | null;
  status: "ok" | "failed" | "skipped";
  details: Record<string, unknown>;
  ms: number;
}

/**
 * Runs a job once, logged in job_runs (BUILD_PROMPT 11.3). A unique index allows one running copy per job;
 * a run left "running" past the stale limit is marked failed so the next one can start. Failures are
 * logged and emailed to ADMIN_ALERT_EMAIL when set.
 */
export async function runJob(job: JobName, fn: () => Promise<Record<string, unknown>>): Promise<JobResult> {
  const t0 = Date.now();
  const runId = await asService(async (c) => {
    await c.query(
      `update public.job_runs set status = 'failed', finished_at = now(), details = details || '{"error":"stale run"}'::jsonb
        where job = $1 and status = 'running' and started_at < now() - make_interval(mins => $2)`,
      [job, jobLimits.staleRunMinutes],
    );
    const r = await c.query<{ id: number }>(
      "insert into public.job_runs (job) values ($1) on conflict (job) where status = 'running' do nothing returning id",
      [job],
    );
    return r.rows[0]?.id ?? null;
  });
  if (runId === null) return { job, runId: null, status: "skipped", details: { reason: "already running" }, ms: Date.now() - t0 };

  try {
    const details = await fn();
    await asService((c) => c.query("update public.job_runs set status = 'ok', finished_at = now(), details = $2 where id = $1", [runId, details]));
    return { job, runId, status: "ok", details, ms: Date.now() - t0 };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    console.error(`[job:${job}] failed:`, error);
    await asService((c) => c.query("update public.job_runs set status = 'failed', finished_at = now(), details = $2 where id = $1", [runId, { error }])).catch(() => {});
    const to = process.env.ADMIN_ALERT_EMAIL;
    if (to) await sendEmail({ to, subject: `SHOCKWIRE job failed: ${job}`, text: `Run ${runId} of ${job} failed:\n\n${error}`, idempotencyKey: `job-failed:${runId}` }).catch(() => false);
    return { job, runId, status: "failed", details: { error }, ms: Date.now() - t0 };
  }
}
