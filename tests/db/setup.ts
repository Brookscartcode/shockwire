import { execSync } from "node:child_process";

/** Rebuilds the test database from the migrations and seed before the DB suite runs. */
export default function setup() {
  const url = process.env.DATABASE_URL_TEST;
  if (!url) {
    console.warn("DATABASE_URL_TEST is not set: skipping database tests.");
    return;
  }
  execSync("npx tsx scripts/db/run.mts reset", { env: { ...process.env, DATABASE_URL: url }, stdio: "inherit" });
}
