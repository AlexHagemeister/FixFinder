// A real, SQLite-backed D1 for the data route tests: wrangler's getPlatformProxy runs the DEMO_DB binding from
// wrangler.jsonc in workerd's local D1, held in memory (persist: false), and never reaches Cloudflare
// (remoteBindings: false). Both migrations-demo/ files are applied to it as they are, so the tests run against the
// real schema, foreign keys and checks included.

import { getPlatformProxy, unstable_splitSqlQuery } from "wrangler";
import demoData from "../../migrations-demo/0001_demo_data.sql?raw";
import betterAuth from "../../migrations-demo/0002_better_auth.sql?raw";

/** The demo tables, children before parents, so deleting in this order never trips a foreign key. */
export const DEMO_TABLES = [
  "campaign_comments",
  "campaign_members",
  "campaigns",
  "problem_updates",
  "rabble_members",
  "rabbles",
  "reports",
  "problems",
  "photos",
] as const;

export async function startTestDb(): Promise<{ db: D1Database; dispose: () => Promise<void> }> {
  const proxy = await getPlatformProxy<{ DEMO_DB: D1Database }>({
    configPath: "wrangler.jsonc",
    persist: false,
    remoteBindings: false,
  });
  const db = proxy.env.DEMO_DB;
  // Better Auth's "user" first, though SQLite would accept the forward references either way.
  const statements = [...unstable_splitSqlQuery(betterAuth), ...unstable_splitSqlQuery(demoData)]
    .map((sql) => sql.trim())
    .filter(Boolean);
  await db.batch(statements.map((sql) => db.prepare(sql)));
  return { db, dispose: () => proxy.dispose() };
}

/** Empties every demo table and the users, for a fresh start in each test. */
export async function emptyTestDb(db: D1Database): Promise<void> {
  await db.batch([...DEMO_TABLES.map((table) => db.prepare(`DELETE FROM ${table}`)), db.prepare('DELETE FROM "user"')]);
}
