// Seeds the demo database (D1 fixfinder-demo, binding DEMO_DB) with fake Berkeley activity (issue #74), from the data in
// scripts/seed-data.ts. The app shows only what is in the database, so this is what the demo shows.
//
//   bun scripts/seed-demo.ts --local            seed the local D1 that `wrangler dev` and `migrations apply --local` use
//   bun scripts/seed-demo.ts --local --reset    empty the demo tables first, then seed
//   bun scripts/seed-demo.ts --remote [--reset] the same against the real database (needs `wrangler login`)
//   --persist-to <dir>                          with --local, the same directory given to wrangler's --persist-to
//
// Apply the migrations first: `bunx wrangler d1 migrations apply fixfinder-demo --local` (or --remote).
//
// Dates are counted back from the day the script runs (daysAgo in seed-data.ts), so the demo looks fresh whenever it is
// seeded. Rows already in the database keep the dates they were seeded with: run --reset to move them forward.
//
// Safe to run twice: every row has a fixed id and goes in with ON CONFLICT DO NOTHING, so a second run adds nothing
// and never overwrites what people have added since. --reset empties only the demo tables in migrations-demo/
// (problems, reports, rabbles, campaigns, joins, updates, comments, photos) and deletes only the seeded users
// (ids starting "seed-"). Real users and their sign-in sessions stay. The model-call database is never opened.
//
// Photos: a D1 SQL statement is at most 100 KB, and pothole.webp alone is 81 KB (162 KB as hex), so the photo bytes
// cannot go inline in SQL text, which rules out `wrangler d1 execute --file`. Instead this script gets a real DEMO_DB
// binding from wrangler's getPlatformProxy and binds each photo's bytes as a parameter of a prepared statement, the
// way the Worker itself stores an upload. Locally the binding is the same on-disk D1 wrangler uses. For --remote it
// writes a small temporary config whose DEMO_DB binding is marked `remote: true`, which makes getPlatformProxy proxy
// the binding to the real database. The same code runs either way.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { getPlatformProxy, unstable_readConfig } from "wrangler";
import { CAMPAIGNS, PHOTOS, PROBLEMS, USERS, photoId } from "./seed-data.ts";

// ---------------------------------------------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------------------------------------------

const args = process.argv.slice(2);
const local = args.includes("--local");
const remote = args.includes("--remote");
const reset = args.includes("--reset");
const persistIndex = args.indexOf("--persist-to");
const persistTo = persistIndex >= 0 ? args[persistIndex + 1] : undefined;
const known = new Set(["--local", "--remote", "--reset", "--persist-to", persistTo]);
const unknown = args.filter((arg) => !known.has(arg));

if (local === remote || unknown.length > 0 || (persistIndex >= 0 && !persistTo) || (persistTo && remote)) {
  console.error("Usage: bun scripts/seed-demo.ts (--local [--persist-to <dir>] | --remote) [--reset]");
  if (unknown.length > 0) console.error(`Unknown: ${unknown.join(" ")}`);
  process.exit(1);
}

const ROOT = path.resolve(import.meta.dirname, "..");
const PARTS = path.join(ROOT, "src/ui/parts");

// ---------------------------------------------------------------------------------------------------------------
// Writing it
// ---------------------------------------------------------------------------------------------------------------

/** The part of the D1 binding this script uses. The scripts' tsconfig has no Workers types. */
interface Statement {
  bind(...values: unknown[]): Statement;
}
interface Database {
  prepare(sql: string): Statement;
  batch(statements: Statement[]): Promise<unknown[]>;
}

/** Children before parents, so deleting in this order never trips a foreign key. */
const DEMO_TABLES = [
  "campaign_comments",
  "campaign_members",
  "campaigns",
  "problem_updates",
  "rabble_members",
  "rabbles",
  "reports",
  "problems",
  "photos",
];

async function demoBinding() {
  const config = unstable_readConfig({ config: path.join(ROOT, "wrangler.jsonc") }, { hideWarnings: true });
  const binding = config.d1_databases.find((database) => database.binding === "DEMO_DB");
  if (!binding?.database_id || binding.database_name !== "fixfinder-demo") {
    throw new Error("wrangler.jsonc has no DEMO_DB binding for fixfinder-demo.");
  }
  if (local) {
    const proxy = await getPlatformProxy<{ DEMO_DB: Database }>({
      configPath: path.join(ROOT, "wrangler.jsonc"),
      // wrangler's --persist-to <dir> keeps its state in <dir>/v3; the default is .wrangler/state/v3.
      persist: { path: path.resolve(persistTo ?? path.join(ROOT, ".wrangler/state"), "v3") },
      remoteBindings: false,
    });
    return { db: proxy.env.DEMO_DB, dispose: proxy.dispose, where: "the local fixfinder-demo" };
  }
  // A config holding only the demo database, marked remote, so nothing else (not the model-call database) is bound.
  const remoteConfig = path.join(ROOT, ".wrangler/tmp/seed-demo-remote.json");
  await mkdir(path.dirname(remoteConfig), { recursive: true });
  await writeFile(
    remoteConfig,
    JSON.stringify({
      name: "fixfinder-seed-demo",
      compatibility_date: config.compatibility_date,
      d1_databases: [{ binding: "DEMO_DB", database_name: binding.database_name, database_id: binding.database_id, remote: true }],
    }),
  );
  const proxy = await getPlatformProxy<{ DEMO_DB: Database }>({ configPath: remoteConfig, persist: false, remoteBindings: true });
  return { db: proxy.env.DEMO_DB, dispose: proxy.dispose, where: "the real fixfinder-demo on Cloudflare" };
}

function seedStatements(db: Database): Statement[] {
  const statements: Statement[] = [];
  const add = (sql: string, ...values: unknown[]) => statements.push(db.prepare(sql).bind(...values));
  const SEEDED_AT = "2026-10-01T00:00:00.000Z";

  for (const user of USERS) {
    add(
      `INSERT INTO "user" (id, name, email, emailVerified, image, createdAt, updatedAt) VALUES (?, ?, ?, 0, NULL, ?, ?) ON CONFLICT DO NOTHING`,
      user.id,
      user.name,
      `${user.id}@fixfinder-demo.invalid`,
      SEEDED_AT,
      SEEDED_AT,
    );
  }

  for (const problem of PROBLEMS) {
    const first = problem.reports[0]!;
    add(
      `INSERT INTO problems (id, description, location, location_detail, latitude, longitude, photo_id, reported_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`,
      problem.id,
      problem.description,
      problem.location,
      JSON.stringify(problem.detail),
      problem.detail.latitude,
      problem.detail.longitude,
      photoId(problem.photo),
      first.by,
      first.at,
    );
    for (const report of problem.reports) {
      add(
        `INSERT INTO reports (id, problem_id, user_id, description, location, responsible_party, source_name, source_url,
           case_number, report_text, photo_id, uses_rabble_photo, filed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`,
        report.id,
        problem.id,
        report.by,
        problem.description,
        problem.location,
        problem.party.responsibleParty,
        problem.party.source.name,
        problem.party.source.url,
        null,
        report.text,
        photoId(report.photo ?? problem.photo),
        report.photo ? 0 : 1,
        report.at,
      );
    }
    if (problem.rabble) {
      const { startedBy, at, members } = problem.rabble;
      add("INSERT INTO rabbles (problem_id, started_by, started_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING", problem.id, startedBy, at);
      for (const member of members) {
        add("INSERT INTO rabble_members (rabble_id, user_id, joined_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING", problem.id, member, at);
      }
    }
    for (const update of problem.updates) {
      add(
        `INSERT INTO problem_updates (id, problem_id, kind, text, photo_id, undo_token_hash, created_at)
         VALUES (?, ?, ?, ?, ?, NULL, ?) ON CONFLICT DO NOTHING`,
        update.id,
        problem.id,
        update.kind,
        update.text,
        update.photo ? photoId(update.photo) : null,
        update.at,
      );
    }
  }

  for (const campaign of CAMPAIGNS) {
    add(
      `INSERT INTO campaigns (id, goal, location, latitude, longitude, photo_id, started_by, started_at)
       VALUES (?, ?, ?, ?, ?, NULL, ?, ?) ON CONFLICT DO NOTHING`,
      campaign.id,
      campaign.goal,
      campaign.location,
      campaign.latitude,
      campaign.longitude,
      campaign.startedBy,
      campaign.at,
    );
    for (const member of [{ user: campaign.startedBy, at: campaign.at }, ...campaign.members]) {
      add("INSERT INTO campaign_members (campaign_id, user_id, joined_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING", campaign.id, member.user, member.at);
    }
    for (const comment of campaign.comments) {
      add(
        "INSERT INTO campaign_comments (id, campaign_id, user_id, text, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING",
        comment.id,
        campaign.id,
        comment.by,
        comment.text,
        comment.at,
      );
    }
  }
  return statements;
}

const { db, dispose, where } = await demoBinding();
try {
  try {
    await db.batch([db.prepare("SELECT 1 FROM problems LIMIT 1"), db.prepare('SELECT 1 FROM "user" LIMIT 1')]);
  } catch {
    throw new Error(`The demo tables are missing. Run: bunx wrangler d1 migrations apply fixfinder-demo ${local ? "--local" : "--remote"}`);
  }

  if (reset) {
    await db.batch([
      ...DEMO_TABLES.map((table) => db.prepare(`DELETE FROM ${table}`)),
      db.prepare(`DELETE FROM "user" WHERE id LIKE 'seed-%'`),
    ]);
    console.log(`Emptied the demo tables in ${where}, and removed the seeded users.`);
  }

  // One statement per photo, each photo's bytes bound as a parameter, so no statement nears the 100 KB SQL limit.
  for (const name of PHOTOS) {
    const bytes = new Uint8Array(await readFile(path.join(PARTS, `${name}.webp`)));
    await db.batch([
      db
        .prepare("INSERT INTO photos (id, content_type, bytes, uploaded_by, created_at) VALUES (?, 'image/webp', ?, NULL, ?) ON CONFLICT DO NOTHING")
        .bind(photoId(name), bytes, "2026-10-01T00:00:00.000Z"),
    ]);
  }

  // Everything else in one batch: D1 runs a batch as one transaction, so a failure leaves nothing half-seeded.
  await db.batch(seedStatements(db));
  console.log(
    `Seeded ${where}: ${USERS.length} users, ${PHOTOS.length} photos, ${PROBLEMS.length} problems ` +
      `(${PROBLEMS.filter((p) => p.rabble).length} rabbles), ${CAMPAIGNS.length} campaigns. Rows that were already there were left alone.`,
  );
} finally {
  await dispose();
}
