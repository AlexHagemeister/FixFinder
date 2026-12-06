// @vitest-environment node
// The /api/data/* routes (issue #74) against a real local D1 with the migrations-demo/ schema (see test-db.ts).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  DATA_ROUTES,
  type FeedItem,
  LIMITS,
  MAX_PHOTO_BYTES,
  RESOLVED,
  type AddCommentResponse,
  type AddUpdateResponse,
  type CampaignDetail,
  type DataError,
  type FeedResponse,
  type JoinResponse,
  type MyActivity,
  type ProblemDetail,
  type RecordReportResponse,
  type UploadPhotoResponse,
} from "../../src/data/types.ts";
import {
  CHECKED_RECENTLY_HOURS,
  handleDataRequest,
  matchRoute,
  pickStillThere,
  PHOTO_CACHE_CONTROL,
  SETTLED_STAYS_IN_NEAR_YOU_DAYS,
  stillInNearYou,
  type CurrentUser,
  type DataEnv,
} from "./index.ts";
import { posterName } from "./read.ts";
import { emptyTestDb, startTestDb } from "./test-db.ts";

let db: D1Database;
let dispose: () => Promise<void>;

beforeAll(async () => {
  ({ db, dispose } = await startTestDb());
}, 30_000);

afterAll(async () => {
  await dispose?.();
});

const USERS = {
  alice: { id: "u-alice", name: "Alice Walker", email: "alice.walker@example.com" },
  bob: { id: "u-bob", name: "Bob Lee", email: "bob.lee@example.com" },
  carol: { id: "u-carol", name: "Carol Diaz", email: "carol.diaz@example.com" },
};
type UserKey = keyof typeof USERS;

const PHOTO_BYTES = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0, 255]);
const BERKELEY = { latitude: 37.8716, longitude: -122.2727 };

/**
 * Three users; a rabble (shelter: Alice's report, Bob started the rabble), a plain problem (pothole, Carol's, with a
 * seeded update), and a campaign (restrooms, Bob's, with a comment). The pothole is about 0.7 miles from BERKELEY;
 * the shelter is right there.
 */
async function seedFixture() {
  const t = (day: number) => `2026-11-${String(day).padStart(2, "0")}T20:00:00.000Z`;
  const statements = [
    ...Object.values(USERS).map((u) =>
      db
        .prepare('INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 1, ?, ?)')
        .bind(u.id, u.name, u.email, t(1), t(1)),
    ),
    db.prepare("INSERT INTO photos (id, content_type, bytes, uploaded_by, created_at) VALUES ('ph-1', 'image/webp', ?, NULL, ?)").bind(PHOTO_BYTES, t(1)),
    db.prepare("INSERT INTO photos (id, content_type, bytes, uploaded_by, created_at) VALUES ('ph-2', 'image/webp', ?, NULL, ?)").bind(PHOTO_BYTES, t(1)),
    db.prepare(
      `INSERT INTO problems (id, description, location, location_detail, latitude, longitude, photo_id, reported_by, created_at)
       VALUES ('shelter', 'Bus shelter smashed', 'University & Milvia', ?, ?, ?, 'ph-1', 'u-alice', ?)`,
    ).bind(JSON.stringify({ ...BERKELEY, accuracyMeters: null, address: { road: "University Avenue" }, landmarks: [] }), BERKELEY.latitude, BERKELEY.longitude, t(10)),
    db.prepare(
      `INSERT INTO problems (id, description, location, location_detail, latitude, longitude, photo_id, reported_by, created_at)
       VALUES ('pothole', 'Pothole', '2160 Shattuck Ave', NULL, 37.8816, -122.2700, 'ph-2', 'u-carol', ?)`,
    ).bind(t(5)),
    report("r-alice", "shelter", "u-alice", "ph-1", 0, t(10)),
    report("r-bob", "shelter", "u-bob", "ph-2", 0, t(11)),
    report("r-carol", "pothole", "u-carol", "ph-2", 0, t(5)),
    db.prepare("INSERT INTO rabbles (problem_id, started_by, started_at) VALUES ('shelter', 'u-bob', ?)").bind(t(11)),
    db.prepare("INSERT INTO rabble_members (rabble_id, user_id, joined_at) VALUES ('shelter', 'u-bob', ?), ('shelter', 'u-alice', ?)").bind(t(11), t(11)),
    db.prepare("INSERT INTO problem_updates (id, problem_id, kind, text, photo_id, undo_token_hash, created_at) VALUES ('seeded-update', 'pothole', 'still-there', 'Still deep', NULL, NULL, ?)").bind(t(6)),
    db.prepare("INSERT INTO campaigns (id, goal, location, latitude, longitude, photo_id, started_by, started_at) VALUES ('restrooms', 'Public restrooms open', 'Civic Center Park', NULL, NULL, NULL, 'u-bob', ?)").bind(t(8)),
    db.prepare("INSERT INTO campaign_members (campaign_id, user_id, joined_at) VALUES ('restrooms', 'u-bob', ?)").bind(t(8)),
    db.prepare("INSERT INTO campaign_comments (id, campaign_id, user_id, text, created_at) VALUES ('c-1', 'restrooms', 'u-bob', 'Daytime hours would do.', ?)").bind(t(9)),
  ];
  await db.batch(statements);
}

function report(id: string, problemId: string, userId: string, photoId: string, usesRabblePhoto: number, filedAt: string) {
  return db
    .prepare(
      `INSERT INTO reports (id, problem_id, user_id, description, location, responsible_party, source_name, source_url,
         case_number, report_text, photo_id, uses_rabble_photo, filed_at)
       VALUES (?, ?, ?, 'Bus shelter smashed', 'University & Milvia', 'AC Transit', 'AC Transit', 'https://www.actransit.org', NULL, 'Glass everywhere.', ?, ?, ?)`,
    )
    .bind(id, problemId, userId, photoId, usesRabblePhoto, filedAt);
}

beforeEach(async () => {
  await emptyTestDb(db);
  await seedFixture();
  limiterAllows = true;
  limiterKeys.length = 0;
});

let limiterAllows = true;
const limiterKeys: string[] = [];
function env(): DataEnv {
  return {
    DEMO_DB: db,
    DATA_UPDATES_LIMITER: {
      limit: async ({ key }: { key: string }) => {
        limiterKeys.push(key);
        return { success: limiterAllows };
      },
    } as RateLimit,
  };
}

const as = (who: UserKey | null): CurrentUser => async () => (who ? { id: USERS[who].id, name: USERS[who].name } : null);

async function call(method: string, path: string, options: { as?: UserKey | null; body?: unknown; raw?: BodyInit; headers?: Record<string, string> } = {}) {
  const headers: Record<string, string> = { ...options.headers };
  let body: BodyInit | undefined = options.raw;
  if (options.body !== undefined) {
    body = JSON.stringify(options.body);
    headers["Content-Type"] = "application/json";
  }
  const request = new Request(`https://fixfinder.test${path}`, { method, headers, body });
  return handleDataRequest(request, env(), as(options.as ?? null));
}

async function ok<T>(response: Response, status = 200): Promise<T> {
  const text = await response.text();
  expect(response.status, text).toBe(status);
  return JSON.parse(text) as T;
}

async function fails(response: Response, status: number, code: DataError["error"]) {
  expect(response.status).toBe(status);
  expect(((await response.json()) as DataError).error).toBe(code);
}

const newReport = (overrides: Record<string, unknown> = {}) => ({
  id: "report-new",
  description: "Broken streetlight",
  location: "Telegraph & Dwight",
  locationDetail: { latitude: 37.865, longitude: -122.2584, accuracyMeters: 12, address: { road: "Telegraph Avenue" }, landmarks: ["Cafe"] },
  responsibleParty: "Berkeley Public Works",
  source: { name: "City of Berkeley", url: "https://berkeleyca.gov" },
  reportText: "The streetlight is out.",
  photoId: "ph-1",
  usesRabblePhoto: false,
  ...overrides,
});

describe("routing", () => {
  it("matches every route in DATA_ROUTES, and nothing else", () => {
    for (const [name, route] of Object.entries(DATA_ROUTES)) {
      expect(matchRoute(route.method, route.path.replace(/:(\w+)/g, "x-$1"))?.name).toBe(name);
    }
    expect(matchRoute("DELETE", "/api/data/feed")).toBeNull();
    expect(matchRoute("GET", "/api/data/problems/")).toBeNull();
  });

  it("answers an unknown route with 404 not-found", async () => {
    await fails(await call("GET", "/api/data/nope"), 404, "not-found");
    await fails(await call("PUT", "/api/data/feed"), 404, "not-found");
  });

  it.each(Object.entries(DATA_ROUTES).filter(([, route]) => route.signIn))("answers %s signed out with 401 sign-in-required", async (_name, route) => {
    const response = await call(route.method, route.path.replace(/:(\w+)/g, "shelter"), { body: route.method === "POST" ? {} : undefined });
    await fails(response, 401, "sign-in-required");
  });

  it("answers a body that is not JSON with 400 invalid", async () => {
    await fails(await call("POST", "/api/data/joins", { as: "carol", raw: "{nope", headers: { "Content-Type": "application/json" } }), 400, "invalid");
  });
});

describe("names", () => {
  it("shows a first name and last initial", () => {
    expect(posterName("Maya Rodriguez")).toBe("Maya R.");
    expect(posterName("  Ana  María de la Cruz ")).toBe("Ana C.");
    expect(posterName("Cher")).toBe("Cher");
    expect(posterName("")).toBe("Someone");
  });

  it("never sends another person's email or full name in any response that names them", async () => {
    await call("POST", "/api/data/joins", { as: "carol", body: { kind: "Campaign", id: "restrooms" } });
    const bodies = await Promise.all([
      call("GET", "/api/data/feed").then((r) => r.text()),
      call("GET", "/api/data/problems/shelter", { as: "carol" }).then((r) => r.text()),
      call("GET", "/api/data/campaigns/restrooms", { as: "carol" }).then((r) => r.text()),
      call("GET", "/api/data/me", { as: "carol" }).then((r) => r.text()),
    ]);
    const all = bodies.join("\n");
    for (const user of [USERS.alice, USERS.bob]) {
      expect(all).not.toContain(user.email);
      expect(all).not.toContain(user.name);
    }
    expect(all).not.toContain(USERS.carol.email);
    expect(all).toContain('"posterName":"Alice W."');
    expect(all).toContain('"posterName":"Bob L."');
  });
});

describe("GET feed", () => {
  it("lists problems, rabbles, and campaigns newest first, with counts", async () => {
    const feed = await ok<FeedResponse>(await call("GET", "/api/data/feed"));
    expect(feed.items.map((item) => [item.kind, item.id])).toEqual([
      ["Rabble", "shelter"],
      ["Campaign", "restrooms"],
      ["Problem", "pothole"],
    ]);
    const [shelter, restrooms, pothole] = feed.items;
    expect(shelter).toMatchObject({ title: "Bus shelter smashed", photoUrl: "/api/data/photos/ph-1", photoCount: 2, reportCount: 2, joinedCount: 2, joinedByYou: false, yourReport: false, latestUpdate: null, distanceMiles: null });
    expect(restrooms).toMatchObject({ title: "Public restrooms open", photoUrl: null, photoCount: 0, reportCount: 0, joinedCount: 1 });
    expect(pothole).toMatchObject({ joinedCount: null, reportCount: 1, photoCount: 1, latestUpdate: { id: "seeded-update", kind: "still-there", text: "Still deep" } });
  });

  it("does not count a report that reused the rabble's photo, or the first report's photo twice", async () => {
    await db.prepare("UPDATE reports SET uses_rabble_photo = 1, photo_id = 'ph-1' WHERE id = 'r-bob'").run();
    const feed = await ok<FeedResponse>(await call("GET", "/api/data/feed"));
    expect(feed.items.find((item) => item.id === "shelter")!.photoCount).toBe(1);
  });

  it("fills in joinedByYou and yourReport for the signed-in user", async () => {
    const feed = await ok<FeedResponse>(await call("GET", "/api/data/feed", { as: "alice" }));
    expect(feed.items.find((item) => item.id === "shelter")).toMatchObject({ joinedByYou: true, yourReport: true });
    expect(feed.items.find((item) => item.id === "restrooms")).toMatchObject({ joinedByYou: false, yourReport: false });
  });

  it("orders nearest first with a position, items with no position last", async () => {
    const feed = await ok<FeedResponse>(await call("GET", `/api/data/feed?latitude=${BERKELEY.latitude}&longitude=${BERKELEY.longitude}`));
    expect(feed.items.map((item) => item.id)).toEqual(["shelter", "pothole", "restrooms"]);
    expect(feed.items[0]!.distanceMiles).toBe(0);
    expect(feed.items[1]!.distanceMiles).toBeCloseTo(0.7, 1);
    expect(feed.items[2]!.distanceMiles).toBeNull();
  });

  it.each(["latitude=37.8", "longitude=-122.2", "latitude=abc&longitude=-122.2", "latitude=91&longitude=0"])("refuses a half or bad position (%s) with 400 invalid", async (query) => {
    await fails(await call("GET", `/api/data/feed?${query}`), 400, "invalid");
  });

  it("asks Is this still there? about a problem the viewer did not report and nobody has called resolved", async () => {
    // Without a position: the one checked on longest ago. The shelter (Nov 11) has no update; the pothole was checked Nov 6.
    expect((await ok<FeedResponse>(await call("GET", "/api/data/feed"))).stillThere?.id).toBe("pothole");
    // Carol reported the pothole, so she gets the shelter.
    expect((await ok<FeedResponse>(await call("GET", "/api/data/feed", { as: "carol" }))).stillThere?.id).toBe("shelter");
    // With a position, the nearest.
    const near = await ok<FeedResponse>(await call("GET", `/api/data/feed?latitude=${BERKELEY.latitude}&longitude=${BERKELEY.longitude}`));
    expect(near.stillThere?.id).toBe("shelter");
    // Settled problems drop out even while still in Near you (settled a day ago, inside the window); with none left, null.
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    // Written as the database holds it: a Resolved update is stored as 'fixed' (RESOLVED), as rows saved before #121 are.
    await db.prepare("INSERT INTO problem_updates (id, problem_id, kind, created_at) VALUES ('f1', 'pothole', 'fixed', ?), ('f2', 'shelter', 'fixed', ?)").bind(yesterday, yesterday).run();
    const settled = await ok<FeedResponse>(await call("GET", "/api/data/feed"));
    expect(settled.items.map((item) => item.id)).toEqual(expect.arrayContaining(["pothole", "shelter"]));
    expect(settled.stillThere).toBeNull();
  });
});

describe("Near you drops settled problems after SETTLED_STAYS_IN_NEAR_YOU_DAYS", () => {
  const DAY = 24 * 60 * 60 * 1000;
  const daysAgo = (days: number) => new Date(Date.now() - days * DAY).toISOString();
  const addUpdate = (id: string, problemId: string, kind: string, createdAt: string) =>
    db.prepare("INSERT INTO problem_updates (id, problem_id, kind, created_at) VALUES (?, ?, ?, ?)").bind(id, problemId, kind, createdAt).run();
  const feedIds = async (as: UserKey | null = null) => (await ok<FeedResponse>(await call("GET", "/api/data/feed", { as }))).items.map((item) => item.id);

  it("keeps a problem resolved within the window, with its Resolved update for the Resolved chip", async () => {
    await addUpdate("f1", "pothole", RESOLVED, daysAgo(6));
    const feed = await ok<FeedResponse>(await call("GET", "/api/data/feed"));
    expect(feed.items.find((item) => item.id === "pothole")?.latestUpdate?.kind).toBe(RESOLVED);
  });

  it("drops a problem or rabble resolved longer ago than the window", async () => {
    await addUpdate("f1", "pothole", RESOLVED, daysAgo(8));
    await addUpdate("f2", "shelter", RESOLVED, daysAgo(8));
    expect(await feedIds()).toEqual(["restrooms"]);
  });

  it("brings it back when a later update says it's still there", async () => {
    await addUpdate("f1", "pothole", RESOLVED, daysAgo(8));
    await addUpdate("s1", "pothole", "still-there", daysAgo(1));
    expect(await feedIds()).toContain("pothole");
  });

  it("keeps it in My activity after it leaves Near you", async () => {
    await addUpdate("f1", "pothole", RESOLVED, daysAgo(8));
    expect(await feedIds("carol")).not.toContain("pothole");
    const me = await ok<MyActivity>(await call("GET", "/api/data/me", { as: "carol" }));
    expect(me.items.map((item) => item.id)).toContain("pothole");
  });

  it("counts the window from the update that settled it, up to and including the last moment", () => {
    const settledAt = Date.parse("2026-11-20T12:00:00.000Z");
    const item = (kind: string | null) => ({ latestUpdate: kind ? { kind, createdAt: new Date(settledAt).toISOString() } : null }) as FeedItem;
    const window = SETTLED_STAYS_IN_NEAR_YOU_DAYS * 24 * 60 * 60 * 1000;
    expect(stillInNearYou(item(RESOLVED), settledAt + window)).toBe(true);
    expect(stillInNearYou(item(RESOLVED), settledAt + window + 1)).toBe(false);
    expect(stillInNearYou(item("note"), settledAt + window + 1)).toBe(true);
    expect(stillInNearYou(item(null), settledAt + window + 1)).toBe(true);
  });
});

describe("Is this still there? skips a problem checked in the last CHECKED_RECENTLY_HOURS (with a position)", () => {
  const HOUR = 60 * 60 * 1000;
  const nearFeed = async () =>
    ok<FeedResponse>(await call("GET", `/api/data/feed?latitude=${BERKELEY.latitude}&longitude=${BERKELEY.longitude}`));

  it("moves on to the next nearest once the nearest has a fresh problem update", async () => {
    expect((await nearFeed()).stillThere?.id).toBe("shelter");
    const justNow = new Date(Date.now() - HOUR).toISOString();
    await db.prepare("INSERT INTO problem_updates (id, problem_id, kind, created_at) VALUES ('s1', 'shelter', 'still-there', ?)").bind(justNow).run();
    expect((await nearFeed()).stillThere?.id).toBe("pothole");
  });

  it("hides the section when every problem left was checked recently", async () => {
    const justNow = new Date(Date.now() - HOUR).toISOString();
    await db.prepare("INSERT INTO problem_updates (id, problem_id, kind, created_at) VALUES ('s1', 'shelter', 'note', ?), ('s2', 'pothole', 'still-there', ?)").bind(justNow, justNow).run();
    expect((await nearFeed()).stillThere).toBeNull();
  });

  const at = Date.parse("2026-11-20T12:00:00.000Z");
  const item = (id: string, distanceMiles: number | null, checkedAt: number | null) => ({
    id, kind: "Problem", yourReport: false, distanceMiles, createdAt: "2026-11-01T12:00:00.000Z",
    latestUpdate: checkedAt === null ? null : { kind: "note", createdAt: new Date(checkedAt).toISOString() },
  }) as FeedItem;
  const window = CHECKED_RECENTLY_HOURS * HOUR;

  it("can ask about it again once the window has passed, up to and including the last moment", () => {
    const items = [item("near", 0.1, at), item("far", 2, null)];
    expect(pickStillThere(items, at + window)?.id).toBe("far");
    expect(pickStillThere(items, at + window + 1)?.id).toBe("near");
  });

  it("leaves the pick without a position as it was: the one checked longest ago", () => {
    const items = [item("old", null, at - 10 * HOUR), item("fresh", null, at - HOUR)];
    expect(pickStillThere(items, at)?.id).toBe("old");
    expect(pickStillThere([item("fresh", null, at - HOUR)], at)?.id).toBe("fresh");
  });
});

describe("GET problem and campaign", () => {
  it("returns a rabble's page: reports oldest first, updates newest first, its location detail", async () => {
    const detail = await ok<ProblemDetail>(await call("GET", "/api/data/problems/shelter", { as: "bob" }));
    expect(detail.item).toMatchObject({ kind: "Rabble", id: "shelter", joinedByYou: true });
    expect(detail.locationDetail).toMatchObject({ latitude: BERKELEY.latitude, address: { road: "University Avenue" } });
    expect(detail.reports.map((r) => [r.id, r.posterName, r.yours])).toEqual([
      ["r-alice", "Alice W.", false],
      ["r-bob", "Bob L.", true],
    ]);
    expect(detail.reports[0]).toMatchObject({ responsibleParty: "AC Transit", source: { name: "AC Transit", url: "https://www.actransit.org" }, caseNumber: null, photoUrl: "/api/data/photos/ph-1", usesRabblePhoto: false });
    expect(detail.updates).toEqual([]);
  });

  it("returns a plain problem with its updates and no location detail", async () => {
    const detail = await ok<ProblemDetail>(await call("GET", "/api/data/problems/pothole"));
    expect(detail.item.kind).toBe("Problem");
    expect(detail.locationDetail).toBeNull();
    expect(detail.updates.map((u) => u.id)).toEqual(["seeded-update"]);
  });

  it("returns a campaign with its comments, newest first", async () => {
    await call("POST", "/api/data/campaigns/restrooms/comments", { as: "bob", body: { text: "Second" } });
    const detail = await ok<CampaignDetail>(await call("GET", "/api/data/campaigns/restrooms", { as: "bob" }));
    expect(detail.item).toMatchObject({ kind: "Campaign", joinedByYou: true, joinedCount: 1 });
    expect(detail.comments.map((c) => [c.text, c.posterName, c.yours])).toEqual([
      ["Second", "Bob L.", true],
      ["Daytime hours would do.", "Bob L.", true],
    ]);
  });

  it("answers an unknown id with 404 not-found", async () => {
    await fails(await call("GET", "/api/data/problems/nope"), 404, "not-found");
    await fails(await call("GET", "/api/data/campaigns/nope"), 404, "not-found");
  });
});

describe("GET me", () => {
  it("returns the user's reports newest first and what they reported, joined, or started, newest activity first", async () => {
    await call("POST", "/api/data/joins", { as: "alice", body: { kind: "Campaign", id: "restrooms" } });
    const me = await ok<MyActivity>(await call("GET", "/api/data/me", { as: "alice" }));
    expect(me.user).toEqual({ id: "u-alice", name: "Alice Walker" });
    expect(me.reports.map((r) => [r.id, r.yours])).toEqual([["r-alice", true]]);
    expect(me.items.map((item) => item.id)).toEqual(["restrooms", "shelter"]);
  });

  it("includes a problem the user reported that has no rabble", async () => {
    const me = await ok<MyActivity>(await call("GET", "/api/data/me", { as: "carol" }));
    expect(me.items.map((item) => [item.kind, item.id])).toEqual([["Problem", "pothole"]]);
  });
});

describe("POST startRabble and join", () => {
  it("starts a rabble with the starter and the original reporter as members", async () => {
    const detail = await ok<ProblemDetail>(await call("POST", "/api/data/rabbles", { as: "alice", body: { problemId: "pothole" } }));
    expect(detail.item).toMatchObject({ kind: "Rabble", id: "pothole", joinedCount: 2, joinedByYou: true });
    const members = await db.prepare("SELECT user_id FROM rabble_members WHERE rabble_id = 'pothole' ORDER BY user_id").all<{ user_id: string }>();
    expect(members.results.map((m) => m.user_id)).toEqual(["u-alice", "u-carol"]);
  });

  it("joins a rabble that already exists, and repeating changes nothing", async () => {
    const first = await ok<ProblemDetail>(await call("POST", "/api/data/rabbles", { as: "carol", body: { problemId: "shelter" } }));
    expect(first.item.joinedCount).toBe(3);
    const again = await ok<ProblemDetail>(await call("POST", "/api/data/rabbles", { as: "carol", body: { problemId: "shelter" } }));
    expect(again.item.joinedCount).toBe(3);
    const rabble = await db.prepare("SELECT started_by FROM rabbles WHERE problem_id = 'shelter'").first<{ started_by: string }>();
    expect(rabble!.started_by).toBe("u-bob");
  });

  it("answers an unknown problem with 404", async () => {
    await fails(await call("POST", "/api/data/rabbles", { as: "carol", body: { problemId: "nope" } }), 404, "not-found");
  });

  it("refuses to let the reporter start a rabble on their own problem, and writes nothing", async () => {
    await fails(await call("POST", "/api/data/rabbles", { as: "carol", body: { problemId: "pothole" } }), 409, "has-report");
    expect(await db.prepare("SELECT 1 AS one FROM rabbles WHERE problem_id = 'pothole'").first()).toBeNull();
    expect(await db.prepare("SELECT 1 AS one FROM rabble_members WHERE rabble_id = 'pothole'").first()).toBeNull();
  });

  it("joins a rabble or campaign once, however many times it is asked", async () => {
    expect(await ok<JoinResponse>(await call("POST", "/api/data/joins", { as: "carol", body: { kind: "Rabble", id: "shelter" } }))).toEqual({ joinedCount: 3 });
    expect(await ok<JoinResponse>(await call("POST", "/api/data/joins", { as: "carol", body: { kind: "Rabble", id: "shelter" } }))).toEqual({ joinedCount: 3 });
    expect(await ok<JoinResponse>(await call("POST", "/api/data/joins", { as: "carol", body: { kind: "Campaign", id: "restrooms" } }))).toEqual({ joinedCount: 2 });
  });

  it("refuses to join a problem with no rabble, an unknown campaign, or a bad kind", async () => {
    await fails(await call("POST", "/api/data/joins", { as: "alice", body: { kind: "Rabble", id: "pothole" } }), 404, "not-found");
    await fails(await call("POST", "/api/data/joins", { as: "alice", body: { kind: "Campaign", id: "nope" } }), 404, "not-found");
    await fails(await call("POST", "/api/data/joins", { as: "alice", body: { kind: "Problem", id: "pothole" } }), 400, "invalid");
  });
});

describe("POST leave", () => {
  const memberIds = async (table: "rabble_members" | "campaign_members", column: "rabble_id" | "campaign_id", id: string) =>
    (await db.prepare(`SELECT user_id FROM ${table} WHERE ${column} = ? ORDER BY user_id`).bind(id).all<{ user_id: string }>()).results.map((m) => m.user_id);

  it("needs sign-in", async () => {
    await fails(await call("POST", "/api/data/leaves", { body: { kind: "Campaign", id: "restrooms" } }), 401, "sign-in-required");
  });

  it("removes only the caller's join from a rabble, and repeating changes nothing", async () => {
    await call("POST", "/api/data/joins", { as: "carol", body: { kind: "Rabble", id: "shelter" } });
    expect(await ok<JoinResponse>(await call("POST", "/api/data/leaves", { as: "carol", body: { kind: "Rabble", id: "shelter" } }))).toEqual({ joinedCount: 2 });
    expect(await ok<JoinResponse>(await call("POST", "/api/data/leaves", { as: "carol", body: { kind: "Rabble", id: "shelter" } }))).toEqual({ joinedCount: 2 });
    expect(await memberIds("rabble_members", "rabble_id", "shelter")).toEqual(["u-alice", "u-bob"]);
    const detail = await ok<ProblemDetail>(await call("GET", "/api/data/problems/shelter", { as: "carol" }));
    expect(detail.item).toMatchObject({ kind: "Rabble", joinedCount: 2, joinedByYou: false });
  });

  it("refuses to let someone leave a rabble they filed a report in, and keeps their join", async () => {
    await fails(await call("POST", "/api/data/leaves", { as: "alice", body: { kind: "Rabble", id: "shelter" } }), 409, "has-report");
    await fails(await call("POST", "/api/data/leaves", { as: "bob", body: { kind: "Rabble", id: "shelter" } }), 409, "has-report");
    expect(await memberIds("rabble_members", "rabble_id", "shelter")).toEqual(["u-alice", "u-bob"]);
  });

  it("lets a campaign's starter leave; the campaign, its starter, and its comments stay", async () => {
    await call("POST", "/api/data/joins", { as: "carol", body: { kind: "Campaign", id: "restrooms" } });
    expect(await ok<JoinResponse>(await call("POST", "/api/data/leaves", { as: "bob", body: { kind: "Campaign", id: "restrooms" } }))).toEqual({ joinedCount: 1 });
    expect(await memberIds("campaign_members", "campaign_id", "restrooms")).toEqual(["u-carol"]);
    const detail = await ok<CampaignDetail>(await call("GET", "/api/data/campaigns/restrooms", { as: "bob" }));
    expect(detail.item).toMatchObject({ kind: "Campaign", joinedCount: 1, joinedByYou: false });
    expect(detail.comments.map((c) => c.id)).toEqual(["c-1"]);
    const campaign = await db.prepare("SELECT started_by FROM campaigns WHERE id = 'restrooms'").first<{ started_by: string }>();
    expect(campaign!.started_by).toBe("u-bob");
  });

  it("takes the item off My activity", async () => {
    await call("POST", "/api/data/joins", { as: "carol", body: { kind: "Campaign", id: "restrooms" } });
    await call("POST", "/api/data/joins", { as: "carol", body: { kind: "Rabble", id: "shelter" } });
    await call("POST", "/api/data/leaves", { as: "carol", body: { kind: "Campaign", id: "restrooms" } });
    await call("POST", "/api/data/leaves", { as: "carol", body: { kind: "Rabble", id: "shelter" } });
    const me = await ok<MyActivity>(await call("GET", "/api/data/me", { as: "carol" }));
    expect(me.items.map((item) => item.id)).toEqual(["pothole"]);
  });

  it("refuses a problem with no rabble, an unknown campaign, or a bad kind", async () => {
    await fails(await call("POST", "/api/data/leaves", { as: "carol", body: { kind: "Rabble", id: "pothole" } }), 404, "not-found");
    await fails(await call("POST", "/api/data/leaves", { as: "carol", body: { kind: "Campaign", id: "nope" } }), 404, "not-found");
    await fails(await call("POST", "/api/data/leaves", { as: "carol", body: { kind: "Problem", id: "pothole" } }), 400, "invalid");
  });
});

describe("POST startCampaign", () => {
  const campaign = { id: "fountain", goal: "A drinking fountain", location: "Oakes Field", latitude: 37.88, longitude: -122.27, photoId: "ph-1" };

  it("starts a campaign with the starter as its first member", async () => {
    const detail = await ok<CampaignDetail>(await call("POST", "/api/data/campaigns", { as: "carol", body: campaign }));
    expect(detail.item).toMatchObject({ kind: "Campaign", id: "fountain", title: "A drinking fountain", location: "Oakes Field", photoUrl: "/api/data/photos/ph-1", photoCount: 1, joinedCount: 1, joinedByYou: true });
    expect(detail.comments).toEqual([]);
  });

  it("treats the same id from the same person as a replay, and from someone else as taken", async () => {
    await call("POST", "/api/data/campaigns", { as: "carol", body: campaign });
    const replay = await ok<CampaignDetail>(await call("POST", "/api/data/campaigns", { as: "carol", body: campaign }));
    expect(replay.item.joinedCount).toBe(1);
    await fails(await call("POST", "/api/data/campaigns", { as: "alice", body: campaign }), 409, "already-exists");
  });

  it("checks the goal, location, position, and photo", async () => {
    await fails(await call("POST", "/api/data/campaigns", { as: "carol", body: { ...campaign, goal: "x".repeat(LIMITS.campaignGoal + 1) } }), 400, "too-long");
    await fails(await call("POST", "/api/data/campaigns", { as: "carol", body: { ...campaign, goal: "   " } }), 400, "empty");
    await fails(await call("POST", "/api/data/campaigns", { as: "carol", body: { ...campaign, location: "x".repeat(LIMITS.location + 1) } }), 400, "too-long");
    await fails(await call("POST", "/api/data/campaigns", { as: "carol", body: { ...campaign, longitude: undefined } }), 400, "invalid");
    await fails(await call("POST", "/api/data/campaigns", { as: "carol", body: { ...campaign, photoId: "nope" } }), 400, "invalid");
    await fails(await call("POST", "/api/data/campaigns", { as: "carol", body: { ...campaign, id: "has spaces" } }), 400, "invalid");
    // Exactly at the cap is fine, and so is no photo or position.
    const detail = await ok<CampaignDetail>(await call("POST", "/api/data/campaigns", { as: "carol", body: { id: "c2", goal: "x".repeat(LIMITS.campaignGoal), location: "Park" } }));
    expect(detail.item.photoUrl).toBeNull();
  });
});

describe("POST addUpdate and undoUpdate", () => {
  it("adds an update with no sign-in and no author, and returns an undo token", async () => {
    const response = await call("POST", "/api/data/problems/shelter/updates", { body: { kind: "still-there", text: "  Glass on the bench  " }, headers: { "CF-Connecting-IP": "203.0.113.7" } });
    const added = await ok<AddUpdateResponse>(response, 201);
    expect(added.update).toMatchObject({ problemId: "shelter", kind: "still-there", text: "Glass on the bench", photoUrl: null });
    expect(added.undoToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(limiterKeys).toEqual(["updates:203.0.113.7"]);
    const stored = await db.prepare("SELECT undo_token_hash FROM problem_updates WHERE id = ?").bind(added.update.id).first<{ undo_token_hash: string }>();
    expect(stored!.undo_token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(stored!.undo_token_hash).not.toContain(added.undoToken);
    const detail = await ok<ProblemDetail>(await call("GET", "/api/data/problems/shelter"));
    expect(detail.updates[0]!.id).toBe(added.update.id);
    expect(detail.item.latestUpdate?.id).toBe(added.update.id);
  });

  it("keeps the kind alone when there is no text, and needs text for a note", async () => {
    const added = await ok<AddUpdateResponse>(await call("POST", "/api/data/problems/shelter/updates", { body: { kind: RESOLVED } }), 201);
    expect(added.update.text).toBeNull();
    await fails(await call("POST", "/api/data/problems/shelter/updates", { body: { kind: "note", text: "  " } }), 400, "empty");
  });

  it("caps the text, checks the kind, and answers an unknown problem with 404", async () => {
    await ok(await call("POST", "/api/data/problems/shelter/updates", { body: { kind: "note", text: "x".repeat(LIMITS.updateText) } }), 201);
    await fails(await call("POST", "/api/data/problems/shelter/updates", { body: { kind: "note", text: "x".repeat(LIMITS.updateText + 1) } }), 400, "too-long");
    await fails(await call("POST", "/api/data/problems/shelter/updates", { body: { kind: "exploded" } }), 400, "invalid");
    // "gone" was a kind once (#121) and nothing accepts it now: a problem settles only when it's Resolved.
    await fails(await call("POST", "/api/data/problems/shelter/updates", { body: { kind: "gone" } }), 400, "invalid");
    await fails(await call("POST", "/api/data/problems/nope/updates", { body: { kind: "still-there" } }), 404, "not-found");
  });

  it("answers 429 rate-limited once the limiter says no, and saves nothing", async () => {
    limiterAllows = false;
    await fails(await call("POST", "/api/data/problems/shelter/updates", { body: { kind: "still-there" } }), 429, "rate-limited");
    const count = await db.prepare("SELECT COUNT(*) AS n FROM problem_updates WHERE problem_id = 'shelter'").first<{ n: number }>();
    expect(count!.n).toBe(0);
  });

  it("undoes an update with its token, once", async () => {
    const added = await ok<AddUpdateResponse>(await call("POST", "/api/data/problems/shelter/updates", { body: { kind: "still-there" } }), 201);
    const path = `/api/data/updates/${added.update.id}/undo`;
    await fails(await call("POST", path, { body: { undoToken: "wrong" } }), 404, "not-found");
    expect(await ok(await call("POST", path, { body: { undoToken: added.undoToken } }))).toEqual({ undone: true });
    await fails(await call("POST", path, { body: { undoToken: added.undoToken } }), 404, "not-found");
    expect((await ok<ProblemDetail>(await call("GET", "/api/data/problems/shelter"))).updates).toEqual([]);
  });

  it("never undoes a seeded update, which has no token", async () => {
    await fails(await call("POST", "/api/data/updates/seeded-update/undo", { body: { undoToken: "" } }), 400, "invalid");
    await fails(await call("POST", "/api/data/updates/seeded-update/undo", { body: { undoToken: "anything" } }), 404, "not-found");
    expect((await ok<ProblemDetail>(await call("GET", "/api/data/problems/pothole"))).updates).toHaveLength(1);
  });
});

describe("POST addComment", () => {
  it("adds a member's comment", async () => {
    const added = await ok<AddCommentResponse>(await call("POST", "/api/data/campaigns/restrooms/comments", { as: "bob", body: { text: "  Open 8 to 8.  " } }), 201);
    expect(added.comment).toMatchObject({ campaignId: "restrooms", posterName: "Bob L.", yours: true, text: "Open 8 to 8." });
  });

  it("refuses a non-member with 403, an unknown campaign with 404, and checks the text", async () => {
    await fails(await call("POST", "/api/data/campaigns/restrooms/comments", { as: "alice", body: { text: "Hi" } }), 403, "not-a-member");
    await fails(await call("POST", "/api/data/campaigns/nope/comments", { as: "bob", body: { text: "Hi" } }), 404, "not-found");
    await fails(await call("POST", "/api/data/campaigns/restrooms/comments", { as: "bob", body: { text: "" } }), 400, "empty");
    await fails(await call("POST", "/api/data/campaigns/restrooms/comments", { as: "bob", body: { text: "x".repeat(LIMITS.commentText + 1) } }), 400, "too-long");
  });
});

describe("POST recordReport", () => {
  it("saves the first report on a new problem, with the problem's location detail", async () => {
    const saved = await ok<RecordReportResponse>(await call("POST", "/api/data/reports", { as: "carol", body: newReport() }), 201);
    expect(saved.report).toMatchObject({ id: "report-new", posterName: "Carol D.", yours: true, description: "Broken streetlight", caseNumber: null, photoUrl: "/api/data/photos/ph-1", usesRabblePhoto: false });
    const detail = await ok<ProblemDetail>(await call("GET", `/api/data/problems/${saved.report.problemId}`));
    expect(detail.item).toMatchObject({ kind: "Problem", title: "Broken streetlight", reportCount: 1, photoCount: 1 });
    expect(detail.locationDetail).toEqual(newReport().locationDetail);
  });

  it("files a report on an existing rabble", async () => {
    const saved = await ok<RecordReportResponse>(
      await call("POST", "/api/data/reports", { as: "carol", body: newReport({ problemId: "shelter", usesRabblePhoto: true, caseNumber: "311-1" }) }),
      201,
    );
    expect(saved.report).toMatchObject({ problemId: "shelter", usesRabblePhoto: true, caseNumber: "311-1" });
    expect((await ok<ProblemDetail>(await call("GET", "/api/data/problems/shelter"))).item.reportCount).toBe(3);
  });

  it("returns the saved report when the same id is saved again, and refuses someone else's id", async () => {
    await call("POST", "/api/data/reports", { as: "carol", body: newReport() });
    const again = await ok<RecordReportResponse>(await call("POST", "/api/data/reports", { as: "carol", body: newReport() }));
    expect(again.report.id).toBe("report-new");
    const problems = await db.prepare("SELECT COUNT(*) AS n FROM problems").first<{ n: number }>();
    expect(problems!.n).toBe(3);
    await fails(await call("POST", "/api/data/reports", { as: "alice", body: newReport() }), 409, "already-exists");
  });

  it("checks every field against LIMITS, and refuses unknown problems and photos", async () => {
    const post = (overrides: Record<string, unknown>) => call("POST", "/api/data/reports", { as: "carol", body: newReport(overrides) });
    await fails(await post({ description: "x".repeat(LIMITS.description + 1) }), 400, "too-long");
    await fails(await post({ location: "x".repeat(LIMITS.location + 1) }), 400, "too-long");
    await fails(await post({ reportText: "x".repeat(LIMITS.reportText + 1) }), 400, "too-long");
    await fails(await post({ reportText: "" }), 400, "empty");
    await fails(await post({ source: "nope" }), 400, "invalid");
    await fails(await post({ usesRabblePhoto: "yes" }), 400, "invalid");
    await fails(await post({ locationDetail: { latitude: "x", longitude: 1 } }), 400, "invalid");
    await fails(await post({ photoId: "nope" }), 400, "invalid");
    await fails(await post({ problemId: "nope" }), 404, "not-found");
    const count = await db.prepare("SELECT COUNT(*) AS n FROM reports").first<{ n: number }>();
    expect(count!.n).toBe(3);
  });
});

describe("photos", () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 0xff, 0xd9]);

  it("uploads a photo and serves the same bytes back with its type and a long cache", async () => {
    const uploaded = await ok<UploadPhotoResponse>(await call("POST", "/api/data/photos", { as: "alice", raw: jpeg, headers: { "Content-Type": "image/jpeg" } }), 201);
    expect(uploaded.url).toBe(`/api/data/photos/${uploaded.photoId}`);
    const served = await call("GET", uploaded.url);
    expect(served.status).toBe(200);
    expect(served.headers.get("Content-Type")).toBe("image/jpeg");
    expect(served.headers.get("Cache-Control")).toBe(PHOTO_CACHE_CONTROL);
    expect(served.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(new Uint8Array(await served.arrayBuffer())).toEqual(jpeg);
    const row = await db.prepare("SELECT uploaded_by FROM photos WHERE id = ?").bind(uploaded.photoId).first<{ uploaded_by: string }>();
    expect(row!.uploaded_by).toBe("u-alice");
  });

  it("serves a seed photo signed out", async () => {
    const served = await call("GET", "/api/data/photos/ph-1");
    expect(served.headers.get("Content-Type")).toBe("image/webp");
    expect(new Uint8Array(await served.arrayBuffer())).toEqual(PHOTO_BYTES);
    await fails(await call("GET", "/api/data/photos/nope"), 404, "not-found");
  });

  it("refuses a photo over MAX_PHOTO_BYTES with 413, by its declared size or its real one", async () => {
    await fails(
      await call("POST", "/api/data/photos", { as: "alice", raw: jpeg, headers: { "Content-Type": "image/jpeg", "Content-Length": String(MAX_PHOTO_BYTES + 1) } }),
      413,
      "photo-too-large",
    );
    await fails(await call("POST", "/api/data/photos", { as: "alice", raw: new Uint8Array(MAX_PHOTO_BYTES + 1), headers: { "Content-Type": "image/jpeg" } }), 413, "photo-too-large");
    // Exactly at the limit is stored.
    await ok(await call("POST", "/api/data/photos", { as: "alice", raw: new Uint8Array(MAX_PHOTO_BYTES), headers: { "Content-Type": "image/jpeg" } }), 201);
  });

  it("refuses a type it does not serve, and an empty body", async () => {
    await fails(await call("POST", "/api/data/photos", { as: "alice", raw: jpeg, headers: { "Content-Type": "image/heic" } }), 400, "invalid");
    await fails(await call("POST", "/api/data/photos", { as: "alice", raw: jpeg, headers: { "Content-Type": "text/html" } }), 400, "invalid");
    await fails(await call("POST", "/api/data/photos", { as: "alice", raw: new Uint8Array(0), headers: { "Content-Type": "image/jpeg" } }), 400, "empty");
  });
});
