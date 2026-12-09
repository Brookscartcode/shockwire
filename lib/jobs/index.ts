import "server-only";
import type { JobName } from "@/config/jobs";
import { runIngest } from "@/lib/ingest/pipeline";
import { runBriefing } from "./briefing";
import { runPredictions, runStats } from "./engagement";
import { runBackfill, runImpacts } from "./impacts";
import { runAlerts, runMovers } from "./market";
import { runJob, type JobResult } from "./runner";

const jobs: Record<JobName, () => Promise<Record<string, unknown>>> = {
  ingest: async () => ({ ...(await runIngest()) }),
  movers: runMovers,
  alerts: runAlerts,
  impacts: runImpacts,
  briefing: runBriefing,
  predictions: runPredictions,
  stats: runStats,
  backfill: runBackfill,
};

export function runNamedJob(name: JobName): Promise<JobResult> {
  return runJob(name, jobs[name]);
}
