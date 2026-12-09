# Scheduled jobs

Every job is idempotent, logged in `job_runs`, and runs at most one copy at a time. Call them with
`GET` or `POST /api/jobs/<name>` and `Authorization: Bearer $CRON_SECRET`, or locally with `pnpm jobs <name>`
(`pnpm jobs all` runs everything except the backfill; `pnpm jobs list` shows the schedule).

| Job | Schedule (UTC) | What it does |
|---|---|---|
| ingest | every 3 minutes | Fetch news, classify, cluster into events and stories, notify |
| movers | every 5 minutes, 13:00–21:59 Mon–Fri | Movers snapshots |
| alerts | every 5 minutes, 13:00–21:59 Mon–Fri | Price alerts |
| impacts | hourly at :15 | Matured reaction windows for events from the last 30 days |
| briefing | every 15 minutes | Build today's briefing; deliver at each user's local time |
| predictions | 21:30 Mon–Fri | Resolve predictions after the close; XP for correct calls |
| stats | 06:00 daily | Vote XP, accuracy, streaks, levels, leaderboard snapshots |
| backfill | Sundays 07:00 | Historical events (needs real market data) |

The source of truth is `config/jobs.ts`.

## Supabase Cron

With `pg_cron` and `pg_net` enabled, one schedule per job (store the secret in Vault rather than inline):

```sql
select cron.schedule('shockwire-ingest', '*/3 * * * *', $$
  select net.http_post(
    url := 'https://YOUR_SITE/api/jobs/ingest',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret'))
  );
$$);
```

## Vercel Cron

Vercel Cron sends `GET` with `Authorization: Bearer $CRON_SECRET`, which the endpoint accepts. Check that your
plan allows the 3-minute and 5-minute schedules; otherwise use Supabase Cron for those.

## Failures

A failed run is marked `failed` with the error in `details`, and emailed to `ADMIN_ALERT_EMAIL` when set. A run
still `running` after 30 minutes is considered dead and marked failed by the next run.
