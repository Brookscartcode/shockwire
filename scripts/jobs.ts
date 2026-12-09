/**
 * Run scheduled jobs from the command line: `pnpm jobs ingest`, `pnpm jobs all`, `pnpm jobs list`.
 * Uses DATABASE_URL and provider keys from .env.local, exactly like the /api/jobs endpoint.
 */
import { jobNames, jobSchedule, type JobName } from "@/config/jobs";
import { runNamedJob } from "@/lib/jobs";

async function main() {
  const arg = process.argv[2];
  if (!arg || arg === "list") {
    for (const n of jobNames) console.log(`${n.padEnd(12)} ${jobSchedule[n].cron.padEnd(20)} ${jobSchedule[n].what}`);
    return;
  }
  const names: JobName[] = arg === "all" ? jobNames.filter((n) => n !== "backfill") : [arg as JobName];
  let failed = false;
  for (const n of names) {
    if (!jobNames.includes(n)) throw new Error(`Unknown job "${n}". Try: ${jobNames.join(", ")}`);
    const r = await runNamedJob(n);
    console.log(JSON.stringify(r, null, 2));
    failed ||= r.status === "failed";
  }
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
