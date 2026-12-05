// @vitest-environment node
// Delete account (issue #83): DELETE /api/data/account against a real local D1 with the migrations-demo/ schema (see
// test-db.ts). Signing in again with the same Google account after deleting is tested in worker/auth/auth.test.ts.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { DataError, DeleteAccountResponse, MyActivity, ProblemDetail } from "../../src/data/types.ts";
import { handleDataRequest, type DataEnv } from "./index.ts";
import { DEMO_TABLES, emptyTestDb, startTestDb } from "./test-db.ts";

let db: D1Database;
let dispose: () => Promise<void>;

beforeAll(async () => {
  ({ db, dispose } = await startTestDb());
}, 30_000);

afterAll(async () => {
  await dispose?.();
});

const USERS = {
  alice: { id: "u-alice", name: "Alice Walker" },
  bob: { id: "u-bob", name: "Bob Lee" },
  carol: { id: "u-carol", name: "Carol Diaz" },
  dave: { id: "u-dave", name: "Dave Kim" },
};
type UserKey = keyof typeof USERS;

const BYTES = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4]);
const t = (day: number) => `2026-11-${String(day).padStart(2, "0")}T20:00:00.000Z`;

/**
 * Alice is the one who deletes. Her photos are ph-a-*. Everyone else's data is there to stay.
 * - shelter: a rabble Alice started on her own first report (ph-a-shelter). Bob filed next with his own photo
 *   (ph-b-shelter); Carol filed after, reusing the rabble's photo, which was Alice's. Members Alice, Bob, Carol. An update.
 * - bench: Alice's first report (ph-a-bench); Bob's report reused that photo, and there is no other.
 * - pothole: only Alice's report (ph-a-pothole), in a rabble Dave started, with Dave joined and an update.
 * - graffiti: Carol's problem, with a later report from Alice (ph-a-graffiti) and Alice joined. A seed photo.
 * - restrooms: a campaign Alice started with her photo (ph-a-restrooms); Bob joined and commented, so did she.
 * - fountain: Carol's campaign; Alice joined and commented, so did Carol.
 * - ph-a-orphan: an upload of Alice's that nothing shows.
 * - Alice and Bob each have a session and a Google account link.
 */
async function seedFixture() {
  const photo = (id: string, by: string | null) =>
    db.prepare("INSERT INTO photos (id, content_type, bytes, uploaded_by, created_at) VALUES (?, 'image/jpeg', ?, ?, ?)").bind(id, BYTES, by, t(1));
  const problem = (id: string, photoId: string, by: string, day: number) =>
    db.prepare(
      `INSERT INTO problems (id, description, location, location_detail, latitude, longitude, photo_id, reported_by, created_at)
       VALUES (?, ?, ?, '{"place":"exact"}', 37.86499, -122.25836, ?, ?, ?)`,
    ).bind(id, `Written by ${by}`, `Where ${by} stood`, photoId, by, t(day));
  const report = (id: string, problemId: string, by: string, photoId: string, reused: number, day: number) =>
    db.prepare(
      `INSERT INTO reports (id, problem_id, user_id, description, location, responsible_party, source_name, source_url,
         case_number, report_text, photo_id, uses_rabble_photo, filed_at)
       VALUES (?, ?, ?, ?, ?, 'Berkeley Public Works', 'City of Berkeley',
         'https://berkeleyca.gov', NULL, 'It is broken.', ?, ?, ?)`,
    ).bind(id, problemId, by, `Written by ${by}`, `Where ${by} stood`, photoId, reused, t(day));
  const member = (table: "rabble_members" | "campaign_members", groupId: string, by: string, day: number) =>
    db.prepare(`INSERT INTO ${table} VALUES (?, ?, ?)`).bind(groupId, by, t(day));
  const update = (id: string, problemId: string, day: number) =>
    db.prepare("INSERT INTO problem_updates (id, problem_id, kind, text, photo_id, undo_token_hash, created_at) VALUES (?, ?, 'still-there', NULL, NULL, NULL, ?)").bind(id, problemId, t(day));
  const comment = (id: string, campaignId: string, by: string, day: number) =>
    db.prepare("INSERT INTO campaign_comments (id, campaign_id, user_id, text, created_at) VALUES (?, ?, ?, 'Yes please.', ?)").bind(id, campaignId, by, t(day));
  const auth = (user: string) => [
    db.prepare('INSERT INTO "session" (id, "expiresAt", token, "createdAt", "updatedAt", "userId") VALUES (?, ?, ?, ?, ?, ?)')
      .bind(`s-${user}`, "2027-01-30T00:00:00.000Z", `token-${user}`, t(1), t(1), user),
    db.prepare('INSERT INTO "account" (id, "accountId", "providerId", "userId", "createdAt", "updatedAt") VALUES (?, ?, \'google\', ?, ?, ?)')
      .bind(`a-${user}`, `google-${user}`, user, t(1), t(1)),
  ];

  await db.batch([
    ...Object.values(USERS).map((u) =>
      db.prepare('INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 1, ?, ?)')
        .bind(u.id, u.name, `${u.id}@example.com`, t(1), t(1))),
    ...auth("u-alice"),
    ...auth("u-bob"),
    photo("ph-a-shelter", "u-alice"), photo("ph-a-bench", "u-alice"), photo("ph-a-pothole", "u-alice"),
    photo("ph-a-graffiti", "u-alice"), photo("ph-a-restrooms", "u-alice"), photo("ph-a-orphan", "u-alice"),
    photo("ph-b-shelter", "u-bob"), photo("ph-c-graffiti", "u-carol"), photo("ph-seed", null),

    problem("shelter", "ph-a-shelter", "u-alice", 10),
    report("r-a-shelter", "shelter", "u-alice", "ph-a-shelter", 0, 10),
    report("r-b-shelter", "shelter", "u-bob", "ph-b-shelter", 0, 11),
    report("r-c-shelter", "shelter", "u-carol", "ph-a-shelter", 1, 12),
    db.prepare("INSERT INTO rabbles VALUES ('shelter', 'u-alice', ?)").bind(t(10)),
    member("rabble_members", "shelter", "u-alice", 10), member("rabble_members", "shelter", "u-bob", 11),
    member("rabble_members", "shelter", "u-carol", 12),
    update("up-shelter", "shelter", 13),

    problem("bench", "ph-a-bench", "u-alice", 14),
    report("r-a-bench", "bench", "u-alice", "ph-a-bench", 0, 14),
    report("r-b-bench", "bench", "u-bob", "ph-a-bench", 1, 15),

    problem("pothole", "ph-a-pothole", "u-alice", 5),
    report("r-a-pothole", "pothole", "u-alice", "ph-a-pothole", 0, 5),
    db.prepare("INSERT INTO rabbles VALUES ('pothole', 'u-dave', ?)").bind(t(6)),
    member("rabble_members", "pothole", "u-dave", 6), member("rabble_members", "pothole", "u-alice", 6),
    update("up-pothole", "pothole", 7),

    problem("graffiti", "ph-c-graffiti", "u-carol", 3),
    report("r-c-graffiti", "graffiti", "u-carol", "ph-c-graffiti", 0, 3),
    report("r-a-graffiti", "graffiti", "u-alice", "ph-a-graffiti", 0, 4),
    db.prepare("INSERT INTO rabbles VALUES ('graffiti', 'u-carol', ?)").bind(t(4)),
    member("rabble_members", "graffiti", "u-carol", 4), member("rabble_members", "graffiti", "u-alice", 4),
    update("up-graffiti", "graffiti", 8),

    db.prepare("INSERT INTO campaigns VALUES ('restrooms', 'Public restrooms open', 'Civic Center Park', NULL, NULL, 'ph-a-restrooms', 'u-alice', ?)").bind(t(8)),
    member("campaign_members", "restrooms", "u-alice", 8), member("campaign_members", "restrooms", "u-bob", 9),
    comment("c-a-restrooms", "restrooms", "u-alice", 9), comment("c-b-restrooms", "restrooms", "u-bob", 9),

    db.prepare("INSERT INTO campaigns VALUES ('fountain', 'A fountain', 'Live Oak Park', NULL, NULL, 'ph-seed', 'u-carol', ?)").bind(t(2)),
    member("campaign_members", "fountain", "u-carol", 2), member("campaign_members", "fountain", "u-alice", 3),
    comment("c-c-fountain", "fountain", "u-carol", 3), comment("c-a-fountain", "fountain", "u-alice", 4),
  ]);
}

beforeEach(async () => {
  await emptyTestDb(db);
  await seedFixture();
});

const env = (): DataEnv => ({ DEMO_DB: db, DATA_UPDATES_LIMITER: { limit: async () => ({ success: true }) } as RateLimit });

const SIGN_OUT_COOKIES = ["better-auth.session_token=; Path=/; Max-Age=0", "better-auth.session_data=; Path=/; Max-Age=0"];

async function call(method: string, path: string, who: UserKey | null) {
  const request = new Request(`https://fixfinder.test${path}`, { method });
  const user = who ? USERS[who] : null;
  return handleDataRequest(request, env(), async () => user, async () => SIGN_OUT_COOKIES);
}

const deleteAs = (who: UserKey | null) => call("DELETE", "/api/data/account", who);

async function ids(sql: string): Promise<string[]> {
  const { results } = await db.prepare(sql).all<{ id: string }>();
  return results.map((row) => row.id).sort();
}

/** Every row of every table the route can touch, to compare before and after. */
async function everything(): Promise<Record<string, unknown[]>> {
  const tables = [...DEMO_TABLES, '"user"', '"session"', '"account"'];
  const dump: Record<string, unknown[]> = {};
  for (const table of tables) {
    const { results } = await db.prepare(`SELECT * FROM ${table} ORDER BY 1, 2`).all();
    dump[table] = results;
  }
  return dump;
}

describe("DELETE /api/data/account", () => {
  it("is only for a signed-in user", async () => {
    const response = await deleteAs(null);
    expect(response.status).toBe(401);
    expect(((await response.json()) as DataError).error).toBe("sign-in-required");
    expect(await ids('SELECT id FROM "user"')).toHaveLength(4);
  });

  it("deletes the user, their sessions and Google account link, and signs them out", async () => {
    const response = await deleteAs("alice");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ deleted: true } satisfies DeleteAccountResponse);
    expect(response.headers.getSetCookie()).toEqual(SIGN_OUT_COOKIES);
    expect(response.headers.get("Cache-Control")).toBe("no-store");

    expect(await ids('SELECT id FROM "user"')).toEqual(["u-bob", "u-carol", "u-dave"]);
    expect(await ids('SELECT id FROM "session"')).toEqual(["s-u-bob"]);
    expect(await ids('SELECT id FROM "account"')).toEqual(["a-u-bob"]);
  });

  it("clears every table of what the user posted", async () => {
    await deleteAs("alice");
    // Their reports, joins, and campaign comments, wherever they were.
    expect(await ids("SELECT id FROM reports WHERE user_id = 'u-alice'")).toEqual([]);
    expect(await ids("SELECT rabble_id AS id FROM rabble_members WHERE user_id = 'u-alice'")).toEqual([]);
    expect(await ids("SELECT campaign_id AS id FROM campaign_members WHERE user_id = 'u-alice'")).toEqual([]);
    expect(await ids("SELECT id FROM campaign_comments WHERE user_id = 'u-alice'")).toEqual([]);
    // The campaign they started, with everyone's joins and comments on it.
    expect(await ids("SELECT id FROM campaigns")).toEqual(["fountain"]);
    expect(await ids("SELECT campaign_id AS id FROM campaign_members WHERE campaign_id = 'restrooms'")).toEqual([]);
    expect(await ids("SELECT id FROM campaign_comments WHERE campaign_id = 'restrooms'")).toEqual([]);
    // Their photos, except bench's, which Bob's report still shows (below).
    expect(await ids("SELECT id FROM photos WHERE id LIKE 'ph-a-%'")).toEqual(["ph-a-bench"]);
    // Nothing points at them any more.
    expect(await ids("SELECT id FROM problems WHERE reported_by = 'u-alice'")).toEqual([]);
    expect(await ids("SELECT problem_id AS id FROM rabbles WHERE started_by = 'u-alice'")).toEqual([]);
  });

  it("passes a rabble whose first report was theirs to the next report: its reporter, photo, description, and location", async () => {
    await deleteAs("alice");
    const shelter = await db.prepare("SELECT reported_by, photo_id FROM problems WHERE id = 'shelter'").first();
    expect(shelter).toEqual({ reported_by: "u-bob", photo_id: "ph-b-shelter" });
    // Nothing Alice wrote or where she stood stays under Bob's name: her phone position and location detail are cleared.
    expect(await db.prepare("SELECT description, location, location_detail, latitude, longitude FROM problems WHERE id = 'shelter'").first())
      .toEqual({ description: "Written by u-bob", location: "Where u-bob stood", location_detail: null, latitude: null, longitude: null });
    // A problem that wasn't Alice's keeps its own.
    expect(await db.prepare("SELECT description, latitude FROM problems WHERE id = 'graffiti'").first())
      .toEqual({ description: "Written by u-carol", latitude: 37.86499 });
    // The rabble keeps going with everyone else's reports, joins, and its update; Alice's started_by passes to Bob.
    expect(await ids("SELECT id FROM reports WHERE problem_id = 'shelter'")).toEqual(["r-b-shelter", "r-c-shelter"]);
    expect(await ids("SELECT user_id AS id FROM rabble_members WHERE rabble_id = 'shelter'")).toEqual(["u-bob", "u-carol"]);
    expect(await db.prepare("SELECT started_by FROM rabbles WHERE problem_id = 'shelter'").first()).toEqual({ started_by: "u-bob" });
    expect(await ids("SELECT id FROM problem_updates WHERE problem_id = 'shelter'")).toEqual(["up-shelter"]);
    // Carol's report chose the rabble's photo, so it now shows the rabble's new one, and Alice's photo is gone.
    expect(await db.prepare("SELECT photo_id FROM reports WHERE id = 'r-c-shelter'").first()).toEqual({ photo_id: "ph-b-shelter" });
    expect(await ids("SELECT id FROM photos WHERE id = 'ph-a-shelter'")).toEqual([]);

    const detail = (await (await call("GET", "/api/data/problems/shelter", "bob")).json()) as ProblemDetail;
    expect(detail.item.kind).toBe("Rabble");
    expect(detail.item.photoUrl).toBe("/api/data/photos/ph-b-shelter");
    expect(detail.reports.map((report) => report.posterName)).toEqual(["Bob L.", "Carol D."]);
  });

  it("keeps the user's photo only where another report reused it and has no photo of its own to show", async () => {
    await deleteAs("alice");
    expect(await db.prepare("SELECT reported_by, photo_id FROM problems WHERE id = 'bench'").first())
      .toEqual({ reported_by: "u-bob", photo_id: "ph-a-bench" });
    expect(await db.prepare("SELECT uploaded_by FROM photos WHERE id = 'ph-a-bench'").first()).toEqual({ uploaded_by: null });
  });

  it("removes a problem and its rabble when it loses its last report, with joins and problem updates", async () => {
    await deleteAs("alice");
    expect(await ids("SELECT id FROM problems")).toEqual(["bench", "graffiti", "shelter"]);
    expect(await ids("SELECT problem_id AS id FROM rabbles")).toEqual(["graffiti", "shelter"]);
    expect(await ids("SELECT user_id AS id FROM rabble_members WHERE rabble_id = 'pothole'")).toEqual([]);
    expect(await ids("SELECT id FROM problem_updates")).toEqual(["up-graffiti", "up-shelter"]);
    expect(await ids("SELECT id FROM photos WHERE id = 'ph-a-pothole'")).toEqual([]);
    expect((await call("GET", "/api/data/problems/pothole", "dave")).status).toBe(404);
  });

  it("leaves other people's data as it was", async () => {
    await deleteAs("alice");
    // Carol's rabble loses only Alice's report and join.
    expect(await db.prepare("SELECT reported_by, photo_id FROM problems WHERE id = 'graffiti'").first())
      .toEqual({ reported_by: "u-carol", photo_id: "ph-c-graffiti" });
    expect(await ids("SELECT id FROM reports WHERE problem_id = 'graffiti'")).toEqual(["r-c-graffiti"]);
    expect(await ids("SELECT user_id AS id FROM rabble_members WHERE rabble_id = 'graffiti'")).toEqual(["u-carol"]);
    // Carol's campaign loses only Alice's join and comment.
    expect(await ids("SELECT user_id AS id FROM campaign_members WHERE campaign_id = 'fountain'")).toEqual(["u-carol"]);
    expect(await ids("SELECT id FROM campaign_comments")).toEqual(["c-c-fountain"]);
    // Everyone else's photos, and the seed photo.
    expect(await ids("SELECT id FROM photos WHERE uploaded_by IS NOT 'u-alice'")).toEqual(["ph-a-bench", "ph-b-shelter", "ph-c-graffiti", "ph-seed"]);
    // Bob's activity still lists his reports.
    const bob = (await (await call("GET", "/api/data/me", "bob")).json()) as MyActivity;
    expect(bob.reports.map((report) => report.id).sort()).toEqual(["r-b-bench", "r-b-shelter"]);
  });

  it("deletes nothing when any statement fails, and answers with FixFinder's own error, keeping the cookies", async () => {
    const before = await everything();
    let response: Response;
    // The user row is deleted last, so failing there shows every statement before it was rolled back too.
    await db.prepare("CREATE TRIGGER fail_user_delete BEFORE DELETE ON \"user\" BEGIN SELECT RAISE(ABORT, 'forced failure'); END").run();
    try {
      response = await deleteAs("alice");
    } finally {
      await db.prepare("DROP TRIGGER fail_user_delete").run();
    }
    expect(response.status).toBe(500);
    expect(((await response.json()) as DataError).error).toBe("server-error");
    expect(response.headers.get("Set-Cookie")).toBeNull();
    expect(await everything()).toEqual(before);
  });

  it("is safe when the user has posted nothing", async () => {
    const response = await deleteAs("dave");
    expect(response.status).toBe(200);
    expect(await ids('SELECT id FROM "user"')).toEqual(["u-alice", "u-bob", "u-carol"]);
    // Dave started the rabble on Alice's pothole. It stays, passed to Alice, rather than going with Dave's user row.
    expect(await ids("SELECT problem_id AS id FROM rabbles")).toEqual(["graffiti", "pothole", "shelter"]);
    expect(await db.prepare("SELECT started_by FROM rabbles WHERE problem_id = 'pothole'").first()).toEqual({ started_by: "u-alice" });
    expect(await ids("SELECT user_id AS id FROM rabble_members WHERE rabble_id = 'pothole'")).toEqual(["u-alice"]);
  });
});
