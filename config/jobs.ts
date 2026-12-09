/**
 * Scheduled jobs (BUILD_PROMPT 11.3). Cron expressions are UTC. Wire them to Supabase Cron (pg_cron + pg_net)
 * or Vercel Cron calling `/api/jobs/<name>` with `Authorization: Bearer $CRON_SECRET`. See docs/JOBS.md.
 */
export const jobSchedule = {
  ingest: { cron: "*/3 * * * *", what: "Fetch news, classify, cluster into events and stories, notify" },
  movers: { cron: "*/5 13-21 * * 1-5", what: "Movers snapshots during US market hours" },
  alerts: { cron: "*/5 13-21 * * 1-5", what: "Check price alerts" },
  impacts: { cron: "15 * * * *", what: "Compute matured reaction windows for the last 30 days" },
  briefing: { cron: "*/15 * * * *", what: "Build today's Daily Briefing and deliver it at each user's time" },
  predictions: { cron: "30 21 * * 1-5", what: "Resolve predictions after the close" },
  stats: { cron: "0 6 * * *", what: "Streaks, levels, accuracy and leaderboards" },
  backfill: { cron: "0 7 * * 0", what: "Historical events (needs a real market-data provider)" },
} as const;

export type JobName = keyof typeof jobSchedule;
export const jobNames = Object.keys(jobSchedule) as JobName[];

export const jobLimits = {
  /** Impacts: recompute events from the last N days. */
  impactLookbackDays: 30,
  /** Price-alert cooldown so one alert doesn't fire every five minutes. */
  alertCooldownHours: 24,
  /** A run still "running" after this long is considered dead. */
  staleRunMinutes: 30,
} as const;
