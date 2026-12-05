// Seeds the demo database (D1 fixfinder-demo, binding DEMO_DB) with fake Berkeley activity, so the app's shared
// screens look the way the samples in src/rabbles/samples.ts and src/screens/samples.ts do (issue #74).
//
//   bun scripts/seed-demo.ts --local            seed the local D1 that `wrangler dev` and `migrations apply --local` use
//   bun scripts/seed-demo.ts --local --reset    empty the demo tables first, then seed
//   bun scripts/seed-demo.ts --remote [--reset] the same against the real database (needs `wrangler login`)
//   --persist-to <dir>                          with --local, the same directory given to wrangler's --persist-to
//
// Apply the migrations first: `bunx wrangler d1 migrations apply fixfinder-demo --local` (or --remote).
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
// The seed data
// ---------------------------------------------------------------------------------------------------------------

/** Fake users. The app shows only "Maya R.", never the full name or email. */
const USERS = [
  { id: "seed-sam", name: "Sam Park" },
  { id: "seed-maya", name: "Maya Rodriguez" },
  { id: "seed-daniel", name: "Daniel Kim" },
  { id: "seed-priya", name: "Priya Shah" },
  { id: "seed-marcus", name: "Marcus Thompson" },
  { id: "seed-aisha", name: "Aisha Bello" },
  { id: "seed-tom", name: "Tom Hughes" },
  { id: "seed-lena", name: "Lena Ortiz" },
] as const;
type UserId = (typeof USERS)[number]["id"];

/** Seed photos: the images in src/ui/parts/, stored once each and shared by every row that uses them. */
const PHOTOS = ["bus-shelter", "graffiti", "pothole", "sidewalk", "street-sign", "street-sign-fixed", "streetlight"] as const;
type PhotoName = (typeof PHOTOS)[number];
const photoId = (name: PhotoName) => `seed-photo-${name}`;

const PUBLIC_WORKS = {
  responsibleParty: "Berkeley Public Works",
  source: { name: "City of Berkeley Public Works", url: "https://berkeleyca.gov/city-services/streets-sidewalks-sewers-and-utilities" },
};
const AC_TRANSIT = { responsibleParty: "AC Transit", source: { name: "AC Transit", url: "https://www.actransit.org/contact-us" } };

function intersection(road: string, latitude: number, longitude: number) {
  return { latitude, longitude, accuracyMeters: null, address: { road, city: "Berkeley", state: "California" }, landmarks: [] as string[] };
}

interface SeedReport {
  id: string;
  by: UserId;
  text: string;
  at: string;
  caseNumber?: string;
  /** Its own photo; omitted means it reused the rabble's. */
  photo?: PhotoName;
}

interface SeedProblem {
  id: string;
  description: string;
  location: string;
  detail: ReturnType<typeof intersection>;
  photo: PhotoName;
  party: typeof PUBLIC_WORKS;
  /** Oldest first. The first is the original report; its author reported the problem. */
  reports: SeedReport[];
  rabble?: { startedBy: UserId; at: string; members: UserId[] };
  updates: { id: string; kind: "still-there" | "gone" | "note" | "fixed"; text: string; at: string; photo?: PhotoName }[];
}

// Ids, titles, locations, dates, posts, and updates follow the samples. Sam Park is the samples' "you": the two
// reports on Home and the streetlight's first report are Sam's, so signing in as seed-sam shows today's My reports.
const PROBLEMS: SeedProblem[] = [
  {
    id: "university-bus-shelter",
    description: "Bus shelter smashed",
    location: "University & Milvia",
    detail: intersection("University Avenue", 37.8718, -122.2709),
    photo: "bus-shelter",
    party: AC_TRANSIT,
    reports: [
      { id: "seed-report-shelter-1", by: "seed-maya", text: "Glass panel of the bus shelter is smashed. Shards all over the bench and sidewalk.", at: "2026-11-30T20:00:00Z", photo: "bus-shelter" },
      { id: "seed-report-shelter-2", by: "seed-daniel", text: "Still broken this morning. Kids were sitting on the bench next to the glass.", at: "2026-12-01T20:00:00Z" },
    ],
    rabble: { startedBy: "seed-daniel", at: "2026-12-01T20:05:00Z", members: ["seed-daniel", "seed-maya", "seed-sam"] },
    updates: [{ id: "seed-update-shelter-1", kind: "still-there", text: "Broken glass is still on the bench.", at: "2026-12-01T20:00:00Z" }],
  },
  {
    id: "telegraph-streetlight",
    description: "Streetlight out",
    location: "Telegraph & Dwight",
    detail: intersection("Telegraph Avenue", 37.86499, -122.25836),
    photo: "streetlight",
    party: PUBLIC_WORKS,
    reports: [
      { id: "seed-report-light-1", by: "seed-sam", text: "Streetlight on the corner of Telegraph and Dwight is out. Whole block is dark at night.", at: "2026-11-12T20:00:00Z", photo: "streetlight" },
      { id: "seed-report-light-2", by: "seed-priya", text: "Light pole outside the cafe hasn't worked all week. Feels unsafe walking home.", at: "2026-11-15T20:00:00Z" },
      { id: "seed-report-light-3", by: "seed-marcus", text: "Streetlight still out. The one across the street flickers too.", at: "2026-11-20T20:00:00Z" },
    ],
    rabble: {
      startedBy: "seed-priya",
      at: "2026-11-15T20:05:00Z",
      members: ["seed-priya", "seed-sam", "seed-marcus", "seed-aisha", "seed-tom", "seed-lena", "seed-maya"],
    },
    updates: [{ id: "seed-update-light-1", kind: "still-there", text: "The streetlight was out again last night.", at: "2026-11-20T20:00:00Z" }],
  },
  {
    id: "shattuck-pothole",
    description: "Pothole",
    location: "2160 Shattuck Ave",
    detail: intersection("Shattuck Avenue", 37.8697, -122.2681),
    photo: "pothole",
    party: PUBLIC_WORKS,
    reports: [
      {
        id: "shattuck-pothole",
        by: "seed-sam",
        text: "There is a deep pothole in the right lane in front of 2160 Shattuck Ave, about two feet across. Cars swerve around it, and it fills with water when it rains.",
        at: "2026-11-12T20:00:00Z",
        caseNumber: "311-482917",
        photo: "pothole",
      },
    ],
    updates: [{ id: "seed-update-pothole-1", kind: "still-there", text: "The pothole still fills with water after rain.", at: "2026-11-16T20:00:00Z" }],
  },
  {
    id: "hearst-street-sign",
    description: "Missing street sign",
    location: "Hearst Ave & Oxford St",
    detail: intersection("Hearst Avenue", 37.8744, -122.2661),
    photo: "street-sign",
    party: PUBLIC_WORKS,
    reports: [
      {
        id: "hearst-street-sign",
        by: "seed-sam",
        text: "The Hearst Ave street sign has fallen off its post on the northeast corner of Oxford St and is lying on the ground. The street is hard to find at night without it.",
        at: "2026-10-28T20:00:00Z",
        caseNumber: "311-479305",
        photo: "street-sign",
      },
    ],
    updates: [{ id: "seed-update-sign-1", kind: "fixed", text: "The street sign is back on its post.", at: "2026-11-06T20:00:00Z", photo: "street-sign-fixed" }],
  },
  {
    id: "shattuck-rose-pothole",
    description: "Pothole in the bike lane",
    location: "Shattuck & Rose",
    detail: intersection("Shattuck Avenue", 37.88187, -122.270116),
    photo: "pothole",
    party: PUBLIC_WORKS,
    reports: [
      { id: "seed-report-rose-1", by: "seed-aisha", text: "Deep pothole in the northbound bike lane on Shattuck just past Rose. Had to swerve into traffic.", at: "2026-11-29T20:00:00Z", photo: "pothole" },
      { id: "seed-report-rose-2", by: "seed-tom", text: "Same pothole, it's wider now. Someone put a cone in it.", at: "2026-12-01T20:00:00Z" },
    ],
    rabble: { startedBy: "seed-tom", at: "2026-12-01T20:05:00Z", members: ["seed-tom", "seed-aisha", "seed-maya", "seed-daniel"] },
    updates: [{ id: "seed-update-rose-1", kind: "still-there", text: "Someone put a cone beside the pothole.", at: "2026-12-01T20:00:00Z" }],
  },
  {
    id: "vine-sidewalk",
    description: "Sidewalk lifted by roots",
    location: "Vine & Walnut",
    detail: intersection("Vine Street", 37.88032, -122.26832),
    photo: "sidewalk",
    party: PUBLIC_WORKS,
    reports: [
      { id: "seed-report-vine-1", by: "seed-lena", text: "A sidewalk slab on Vine near Walnut is pushed up about three inches by a tree root.", at: "2026-11-24T20:00:00Z", photo: "sidewalk" },
      { id: "seed-report-vine-2", by: "seed-priya", text: "Tripped here with a stroller. Hard to see at night.", at: "2026-11-26T20:00:00Z" },
    ],
    rabble: { startedBy: "seed-priya", at: "2026-11-26T20:05:00Z", members: ["seed-priya", "seed-lena"] },
    updates: [{ id: "seed-update-vine-1", kind: "still-there", text: "The raised slab is still hard to see at night.", at: "2026-11-26T20:00:00Z" }],
  },
  {
    id: "milvia-graffiti",
    description: "Graffiti by the bus stop",
    location: "Milvia & Allston",
    detail: intersection("Milvia Street", 37.8693, -122.2709),
    photo: "graffiti",
    party: PUBLIC_WORKS,
    reports: [
      { id: "seed-report-graffiti-1", by: "seed-lena", text: "Spray-painted tags cover the side wall next to the bus stop on Milvia at Allston.", at: "2026-11-12T20:00:00Z", photo: "graffiti" },
    ],
    updates: [
      { id: "seed-update-graffiti-1", kind: "note", text: "Someone washed part of the wall.", at: "2026-11-15T20:00:00Z" },
      { id: "seed-update-graffiti-2", kind: "still-there", text: "The tags are still visible on the wall beside the stop.", at: "2026-11-21T20:00:00Z" },
    ],
  },
];

interface SeedCampaign {
  id: string;
  goal: string;
  location: string;
  latitude: number;
  longitude: number;
  startedBy: UserId;
  at: string;
  /** Besides the starter, with when they joined. */
  members: { user: UserId; at: string }[];
  comments: { id: string; by: UserId; text: string; at: string }[];
}

const CAMPAIGNS: SeedCampaign[] = [
  {
    id: "civic-center-restrooms",
    goal: "Public restrooms open",
    location: "Civic Center Park",
    latitude: 37.8696,
    longitude: -122.2725,
    startedBy: "seed-marcus",
    at: "2026-11-08T20:00:00Z",
    members: [
      { user: "seed-aisha", at: "2026-11-16T19:00:00Z" },
      { user: "seed-maya", at: "2026-11-21T19:00:00Z" },
      { user: "seed-tom", at: "2026-11-28T19:00:00Z" },
      { user: "seed-sam", at: "2026-11-29T19:00:00Z" },
      { user: "seed-priya", at: "2026-11-30T19:00:00Z" },
    ],
    comments: [
      { id: "seed-comment-restrooms-1", by: "seed-marcus", text: "There's nowhere to go during the farmers market. Daytime hours would be enough.", at: "2026-11-08T20:00:00Z" },
      { id: "seed-comment-restrooms-2", by: "seed-aisha", text: "I bring my kids to the playground every week. A changing table would help a lot.", at: "2026-11-16T20:00:00Z" },
      { id: "seed-comment-restrooms-3", by: "seed-maya", text: "People waiting for buses on MLK need this too.", at: "2026-11-21T20:00:00Z" },
      { id: "seed-comment-restrooms-4", by: "seed-tom", text: "Open 8 to 8 and keep them clean, that's all we're asking.", at: "2026-11-28T20:00:00Z" },
    ],
  },
  {
    id: "oakes-water-fountain",
    goal: "A drinking fountain at Oakes Field",
    location: "Oakes Field",
    latitude: 37.8865,
    longitude: -122.2702,
    startedBy: "seed-daniel",
    at: "2026-11-24T20:00:00Z",
    members: [
      { user: "seed-lena", at: "2026-11-25T19:00:00Z" },
      { user: "seed-tom", at: "2026-11-27T19:00:00Z" },
    ],
    comments: [
      { id: "seed-comment-oakes-1", by: "seed-daniel", text: "A water refill station would help people using the field on hot days.", at: "2026-11-24T20:00:00Z" },
    ],
  },
];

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
        report.caseNumber ?? null,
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
