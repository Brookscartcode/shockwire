import "server-only";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getSession } from "@/lib/auth/session";
import { hasDatabase } from "@/lib/db";
import { viewerIsAdmin } from "@/lib/floor/read";

/** Admin pages 404 for everyone else, so they don't advertise themselves. */
export async function requireAdminPage() {
  await connection();
  if (!hasDatabase()) notFound();
  if (!(await viewerIsAdmin(await getSession()))) notFound();
}
