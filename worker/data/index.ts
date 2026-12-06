// The demo's shared data (issue #74): every /api/data/* route in DATA_ROUTES (src/data/types.ts), served from the
// DEMO_DB tables in migrations-demo/. worker/index.ts sends /api/data/* requests here.
//
// Sign-in lives elsewhere (worker/auth/), so the caller passes in `currentUser`, which says who sent a request.
// Routes marked signIn answer 401 "sign-in-required" when it gives null. Problem updates need no sign-in, so they
// guard themselves: a per-minute limit for each address (DATA_UPDATES_LIMITER), length caps, and an undo token that
// only the device that added an update ever sees.

import {
  DATA_ROUTES,
  LIMITS,
  MAX_PHOTO_BYTES,
  photoPath,
  type AddCommentResponse,
  type AddUpdateResponse,
  type CampaignDetail,
  type DataRouteName,
  type DeleteAccountResponse,
  type FeedItem,
  type FeedResponse,
  type JoinResponse,
  type LocationDetailData,
  type MyActivity,
  type ProblemDetail,
  type ProblemUpdateKind,
  type RecordReportResponse,
  type UndoUpdateResponse,
  type UploadPhotoResponse,
} from "../../src/data/types.ts";
import {
  DataRequestError,
  errorResponse,
  isLatitude,
  isLongitude,
  optionalPosition,
  optionalText,
  readJsonObject,
  requiredId,
  requiredText,
} from "./http.ts";
import { deleteAccountStatements } from "./delete-account.ts";
import {
  activityTimes,
  allItems,
  milesBetween,
  readCampaign,
  readComment,
  readProblemDetail,
  readReport,
  readUpdate,
  reportsBy,
  type PositionedItem,
} from "./read.ts";

export interface DataEnv {
  /** The demo's database (wrangler.jsonc), apart from the model-call record. */
  DEMO_DB: D1Database;
  /** Cloudflare's rate limiter for adding problem updates, keyed by the sender's address. */
  DATA_UPDATES_LIMITER: RateLimit;
}

/** The signed-in user, or null. Supplied by the sign-in part (worker/auth/). */
export type CurrentUser = (request: Request) => Promise<{ id: string; name: string } | null>;

/**
 * The Set-Cookie values that sign the browser out, named the way Better Auth names its cookies on this host. Supplied
 * by the sign-in part (worker/auth/), like CurrentUser. Delete account sends them.
 */
export type SignOutCookies = (request: Request) => Promise<string[]>;

/** The photo types the Worker stores and serves. The app sends a JPEG; the seed photos are WebP. */
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

/** Photos never change once stored, so a browser can keep one for a year. */
export const PHOTO_CACHE_CONTROL = "public, max-age=31536000, immutable";

const UPDATE_KINDS: ProblemUpdateKind[] = ["still-there", "gone", "note", "fixed"];

/**
 * How long a settled problem or rabble stays in Near you, counted from the problem update that settled it. Long enough
 * to show that reporting works; after that it leaves Near you (My activity and its own page keep it).
 */
export const SETTLED_STAYS_IN_NEAR_YOU_DAYS = 7;

/**
 * How long Is this still there? leaves a problem alone after its newest problem update, when the viewer's position is
 * known. Without the skip, the nearest problem would be asked about again on every visit (issue #104).
 */
export const CHECKED_RECENTLY_HOURS = 24;

interface RouteContext {
  request: Request;
  env: DataEnv;
  params: Record<string, string>;
  /** Null only on routes without signIn. */
  user: { id: string; name: string } | null;
  signOutCookies: SignOutCookies;
}

type Handler = (context: RouteContext) => Promise<Response>;

/** Serves one /api/data/* request. Anything that matches no route gets 404 "not-found". */
export async function handleDataRequest(
  request: Request,
  env: DataEnv,
  currentUser: CurrentUser,
  signOutCookies: SignOutCookies = async () => [],
): Promise<Response> {
  const match = matchRoute(request.method, new URL(request.url).pathname);
  if (!match) return errorResponse("not-found", "No such /api/data route.");

  const route = DATA_ROUTES[match.name];
  const user = await currentUser(request);
  if (route.signIn && !user) return errorResponse("sign-in-required");

  try {
    return await HANDLERS[match.name]({ request, env, params: match.params, user, signOutCookies });
  } catch (error) {
    if (error instanceof DataRequestError) return errorResponse(error.code, error.message);
    throw error;
  }
}

/** Which route a method and path name, with its `:name` parameters decoded. */
export function matchRoute(method: string, pathname: string): { name: DataRouteName; params: Record<string, string> } | null {
  const segments = pathname.split("/");
  for (const name of Object.keys(DATA_ROUTES) as DataRouteName[]) {
    const route = DATA_ROUTES[name];
    if (route.method !== method) continue;
    const pattern = route.path.split("/");
    if (pattern.length !== segments.length) continue;
    const params: Record<string, string> = {};
    const matches = pattern.every((part, index) => {
      const segment = segments[index]!;
      if (!part.startsWith(":")) return part === segment;
      if (!segment) return false;
      try {
        params[part.slice(1)] = decodeURIComponent(segment);
      } catch {
        return false;
      }
      return true;
    });
    if (matches) return { name, params };
  }
  return null;
}

const json = <T>(body: T, status = 200) => Response.json(body, { status });

function signedIn(user: RouteContext["user"]): { id: string; name: string } {
  // handleDataRequest has already answered 401 for a signIn route with no user.
  if (!user) throw new DataRequestError("sign-in-required");
  return user;
}

// ---------------------------------------------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------------------------------------------

/** The viewer's position from the feed's query string: both or neither, as numbers. */
function feedPosition(url: URL): { latitude: number; longitude: number } | null {
  const lat = url.searchParams.get("latitude");
  const lon = url.searchParams.get("longitude");
  if (lat === null && lon === null) return null;
  const number = (value: string | null) => (value === null || value.trim() === "" ? undefined : Number(value));
  return optionalPosition(number(lat) ?? NaN, number(lon) ?? NaN);
}

const feed: Handler = async ({ request, env, user }) => {
  const position = feedPosition(new URL(request.url));
  const positionedItems = await allItems(env.DEMO_DB, user?.id ?? null);
  for (const entry of positionedItems) {
    entry.item.distanceMiles = position && entry.position ? milesBetween(position, entry.position) : null;
  }
  const now = Date.now();
  const items = sortForFeed(positionedItems.filter((entry) => stillInNearYou(entry.item, now)), position !== null);
  return json<FeedResponse>({ items, stillThere: pickStillThere(items, now) });
};

/** Nearest first with a position (items with no position last, newest first among them); newest first without. */
function sortForFeed(positionedItems: PositionedItem[], byDistance: boolean): FeedItem[] {
  const newestFirst = (a: FeedItem, b: FeedItem) => b.createdAt.localeCompare(a.createdAt);
  return positionedItems
    .map((entry) => entry.item)
    .sort((a, b) => {
      if (byDistance) {
        if (a.distanceMiles !== null && b.distanceMiles !== null && a.distanceMiles !== b.distanceMiles) {
          return a.distanceMiles - b.distanceMiles;
        }
        if (a.distanceMiles === null && b.distanceMiles !== null) return 1;
        if (a.distanceMiles !== null && b.distanceMiles === null) return -1;
      }
      return newestFirst(a, b);
    });
}

/**
 * Settled: the newest problem update says the problem is fixed or gone, so there is nothing left to check on or do.
 * A later update of any other kind (still there, a note) unsettles it, as it takes away the Fixed chip.
 */
export function isSettled(item: FeedItem): boolean {
  return item.latestUpdate?.kind === "fixed" || item.latestUpdate?.kind === "gone";
}

/** Near you keeps everything except a problem or rabble settled more than SETTLED_STAYS_IN_NEAR_YOU_DAYS ago. */
export function stillInNearYou(item: FeedItem, now: number): boolean {
  if (!isSettled(item)) return true;
  const settledAt = Date.parse(item.latestUpdate!.createdAt);
  return now - settledAt <= SETTLED_STAYS_IN_NEAR_YOU_DAYS * 24 * 60 * 60 * 1000;
}

/** Whether the newest problem update is from the last CHECKED_RECENTLY_HOURS, up to and including the last moment. */
export function checkedRecently(item: FeedItem, now: number): boolean {
  if (!item.latestUpdate) return false;
  return now - Date.parse(item.latestUpdate.createdAt) <= CHECKED_RECENTLY_HOURS * 60 * 60 * 1000;
}

/**
 * The problem or rabble Home's Is this still there? asks about: one the viewer did not report that is not settled. With
 * a position, the nearest such problem not checked recently (CHECKED_RECENTLY_HOURS); without, the one nobody has
 * checked on for longest. Null when there is none.
 */
export function pickStillThere(items: FeedItem[], now: number): FeedItem | null {
  const candidates = items.filter(
    (item) => item.kind !== "Campaign" && !item.yourReport && !isSettled(item),
  );
  const lastChecked = (item: FeedItem) => item.latestUpdate?.createdAt ?? item.createdAt;
  if (candidates.some((item) => item.distanceMiles !== null)) {
    const due = candidates.filter((item) => item.distanceMiles !== null && !checkedRecently(item, now));
    if (due.length === 0) return null;
    return due.reduce((best, item) => (item.distanceMiles! < best.distanceMiles! ? item : best));
  }
  if (candidates.length === 0) return null;
  return candidates.reduce((best, item) => (lastChecked(item) < lastChecked(best) ? item : best));
}

async function problemOr404(db: D1Database, id: string, viewer: string | null): Promise<ProblemDetail> {
  const detail = await readProblemDetail(db, id, viewer);
  if (!detail) throw new DataRequestError("not-found", "No problem with that id.");
  return detail;
}

async function campaignOr404(db: D1Database, id: string, viewer: string | null): Promise<CampaignDetail> {
  const campaign = await readCampaign(db, id, viewer);
  if (!campaign) throw new DataRequestError("not-found", "No campaign with that id.");
  return campaign.detail;
}

const problem: Handler = async ({ env, params, user }) => json<ProblemDetail>(await problemOr404(env.DEMO_DB, params.id!, user?.id ?? null));

const campaign: Handler = async ({ env, params, user }) => json<CampaignDetail>(await campaignOr404(env.DEMO_DB, params.id!, user?.id ?? null));

const myActivity: Handler = async ({ env, user }) => {
  const me = signedIn(user);
  const [reports, positionedItems, times] = await Promise.all([
    reportsBy(env.DEMO_DB, me.id),
    allItems(env.DEMO_DB, me.id),
    activityTimes(env.DEMO_DB, me.id),
  ]);
  const activityAt = (item: FeedItem) => times.get(`${item.kind === "Campaign" ? "campaign" : "problem"}:${item.id}`);
  const items = positionedItems
    .map((entry) => entry.item)
    .filter((item) => item.yourReport || item.joinedByYou)
    .sort((a, b) => (activityAt(b) ?? b.createdAt).localeCompare(activityAt(a) ?? a.createdAt));
  return json<MyActivity>({ user: { id: me.id, name: me.name }, reports, items });
};

// ---------------------------------------------------------------------------------------------------------------
// Rabbles, campaigns, joins
// ---------------------------------------------------------------------------------------------------------------

const startRabble: Handler = async ({ request, env, user }) => {
  const me = signedIn(user);
  const body = await readJsonObject(request);
  const problemId = requiredId(body, "problemId");
  const db = env.DEMO_DB;
  const found = await db.prepare("SELECT reported_by FROM problems WHERE id = ?").bind(problemId).first<{ reported_by: string }>();
  if (!found) throw new DataRequestError("not-found", "No problem with that id.");
  const now = new Date().toISOString();
  // Starting a rabble that exists joins it. The starter and the original reporter are its first members.
  await db.batch([
    db.prepare("INSERT INTO rabbles (problem_id, started_by, started_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING").bind(problemId, me.id, now),
    db.prepare("INSERT INTO rabble_members (rabble_id, user_id, joined_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING").bind(problemId, me.id, now),
    db
      .prepare(
        `INSERT INTO rabble_members (rabble_id, user_id, joined_at)
         SELECT problem_id, ?, ? FROM rabbles WHERE problem_id = ? AND started_at = ? ON CONFLICT DO NOTHING`,
      )
      .bind(found.reported_by, now, problemId, now),
  ]);
  return json<ProblemDetail>(await problemOr404(db, problemId, me.id));
};

const join: Handler = async ({ request, env, user }) => {
  const me = signedIn(user);
  const body = await readJsonObject(request);
  const id = requiredId(body, "id");
  const db = env.DEMO_DB;
  const now = new Date().toISOString();
  if (body.kind === "Rabble") {
    const exists = await db.prepare("SELECT 1 AS one FROM rabbles WHERE problem_id = ?").bind(id).first();
    if (!exists) throw new DataRequestError("not-found", "No rabble with that id. Start one first.");
    const [, count] = await db.batch<{ n: number }>([
      db.prepare("INSERT INTO rabble_members (rabble_id, user_id, joined_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING").bind(id, me.id, now),
      db.prepare("SELECT COUNT(*) AS n FROM rabble_members WHERE rabble_id = ?").bind(id),
    ]);
    return json<JoinResponse>({ joinedCount: count!.results[0]!.n });
  }
  if (body.kind === "Campaign") {
    const exists = await db.prepare("SELECT 1 AS one FROM campaigns WHERE id = ?").bind(id).first();
    if (!exists) throw new DataRequestError("not-found", "No campaign with that id.");
    const [, count] = await db.batch<{ n: number }>([
      db.prepare("INSERT INTO campaign_members (campaign_id, user_id, joined_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING").bind(id, me.id, now),
      db.prepare("SELECT COUNT(*) AS n FROM campaign_members WHERE campaign_id = ?").bind(id),
    ]);
    return json<JoinResponse>({ joinedCount: count!.results[0]!.n });
  }
  throw new DataRequestError("invalid", 'kind must be "Rabble" or "Campaign".');
};

// Leaving removes only the caller's own join, never their reports, photos, comments, or problem updates. A rabble the
// caller filed a report in can't be left, since that report is public and part of the rabble. A campaign's starter
// leaves like any member; the campaign and its started_by stay. Leaving one not joined changes nothing, so a replay
// after sign-in is safe.
const leave: Handler = async ({ request, env, user }) => {
  const me = signedIn(user);
  const body = await readJsonObject(request);
  const id = requiredId(body, "id");
  const db = env.DEMO_DB;
  if (body.kind === "Rabble") {
    const exists = await db.prepare("SELECT 1 AS one FROM rabbles WHERE problem_id = ?").bind(id).first();
    if (!exists) throw new DataRequestError("not-found", "No rabble with that id.");
    const reported = await db
      .prepare("SELECT 1 AS one FROM reports WHERE problem_id = ? AND user_id = ? UNION SELECT 1 FROM problems WHERE id = ? AND reported_by = ?")
      .bind(id, me.id, id, me.id)
      .first();
    if (reported) throw new DataRequestError("has-report", "Your report is part of this rabble.");
    // The delete checks for a report again, inside the same batch, so a report filed after the check above still keeps
    // the caller in the rabble.
    const [, count, still] = await db.batch<{ n: number }>([
      db
        .prepare(
          "DELETE FROM rabble_members WHERE rabble_id = ? AND user_id = ? AND NOT EXISTS (SELECT 1 FROM reports WHERE problem_id = ? AND user_id = ?) AND NOT EXISTS (SELECT 1 FROM problems WHERE id = ? AND reported_by = ?)",
        )
        .bind(id, me.id, id, me.id, id, me.id),
      db.prepare("SELECT COUNT(*) AS n FROM rabble_members WHERE rabble_id = ?").bind(id),
      db.prepare("SELECT COUNT(*) AS n FROM rabble_members WHERE rabble_id = ? AND user_id = ?").bind(id, me.id),
    ]);
    if (still!.results[0]!.n > 0) throw new DataRequestError("has-report", "Your report is part of this rabble.");
    return json<JoinResponse>({ joinedCount: count!.results[0]!.n });
  }
  if (body.kind === "Campaign") {
    const exists = await db.prepare("SELECT 1 AS one FROM campaigns WHERE id = ?").bind(id).first();
    if (!exists) throw new DataRequestError("not-found", "No campaign with that id.");
    const [, count] = await db.batch<{ n: number }>([
      db.prepare("DELETE FROM campaign_members WHERE campaign_id = ? AND user_id = ?").bind(id, me.id),
      db.prepare("SELECT COUNT(*) AS n FROM campaign_members WHERE campaign_id = ?").bind(id),
    ]);
    return json<JoinResponse>({ joinedCount: count!.results[0]!.n });
  }
  throw new DataRequestError("invalid", 'kind must be "Rabble" or "Campaign".');
};

async function photoExists(db: D1Database, photoId: string): Promise<boolean> {
  return (await db.prepare("SELECT 1 AS one FROM photos WHERE id = ?").bind(photoId).first()) !== null;
}

const startCampaign: Handler = async ({ request, env, user }) => {
  const me = signedIn(user);
  const body = await readJsonObject(request);
  const id = requiredId(body, "id");
  const goal = requiredText(body, "goal", LIMITS.campaignGoal);
  const location = requiredText(body, "location", LIMITS.location);
  const position = optionalPosition(body.latitude, body.longitude);
  const photoId = body.photoId === undefined || body.photoId === null ? null : requiredId(body, "photoId");
  const db = env.DEMO_DB;

  // The app replays a start after sign-in. The same id from the same person is that replay; from anyone else, it is taken.
  const existing = await readCampaign(db, id, me.id);
  if (existing) {
    if (existing.startedBy !== me.id) throw new DataRequestError("already-exists", "That campaign id is taken.");
    return json<CampaignDetail>(existing.detail);
  }
  if (photoId && !(await photoExists(db, photoId))) throw new DataRequestError("invalid", "No photo with that photoId.");

  const now = new Date().toISOString();
  await db.batch([
    db
      .prepare(
        "INSERT INTO campaigns (id, goal, location, latitude, longitude, photo_id, started_by, started_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(id, goal, location, position?.latitude ?? null, position?.longitude ?? null, photoId, me.id, now),
    db.prepare("INSERT INTO campaign_members (campaign_id, user_id, joined_at) VALUES (?, ?, ?)").bind(id, me.id, now),
  ]);
  return json<CampaignDetail>(await campaignOr404(db, id, me.id));
};

// ---------------------------------------------------------------------------------------------------------------
// Problem updates (open to anyone) and campaign comments (members only)
// ---------------------------------------------------------------------------------------------------------------

/** The undo token's SHA-256 as lowercase hex, the form problem_updates.undo_token_hash keeps. */
export async function hashUndoToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** A fresh undo token: 32 random bytes, base64url. */
function newUndoToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Who to count a problem update against: the sender's address, so one person cannot use up everyone's limit. */
export function updateLimitKey(request: Request): string {
  return `updates:${request.headers.get("CF-Connecting-IP") ?? "unknown"}`;
}

const addUpdate: Handler = async ({ request, env, params }) => {
  const db = env.DEMO_DB;
  const problemId = params.id!;
  const body = await readJsonObject(request);
  const kind = body.kind as ProblemUpdateKind;
  if (!UPDATE_KINDS.includes(kind)) throw new DataRequestError("invalid", `kind must be one of ${UPDATE_KINDS.join(", ")}.`);
  // A note says what changed, so it needs words. The other kinds say it all on their own.
  const text = kind === "note" ? requiredText(body, "text", LIMITS.updateText) : optionalText(body, "text", LIMITS.updateText);

  // Counted once the request is well formed, before anything is written.
  const { success } = await env.DATA_UPDATES_LIMITER.limit({ key: updateLimitKey(request) });
  if (!success) throw new DataRequestError("rate-limited", "Too many problem updates. Try again in a minute.");

  const exists = await db.prepare("SELECT 1 AS one FROM problems WHERE id = ?").bind(problemId).first();
  if (!exists) throw new DataRequestError("not-found", "No problem with that id.");

  const id = crypto.randomUUID();
  const undoToken = newUndoToken();
  await db
    .prepare("INSERT INTO problem_updates (id, problem_id, kind, text, photo_id, undo_token_hash, created_at) VALUES (?, ?, ?, ?, NULL, ?, ?)")
    .bind(id, problemId, kind, text, await hashUndoToken(undoToken), new Date().toISOString())
    .run();
  const update = await readUpdate(db, id);
  return json<AddUpdateResponse>({ update: update!, undoToken }, 201);
};

const undoUpdate: Handler = async ({ request, env, params }) => {
  const body = await readJsonObject(request);
  const token = body.undoToken;
  if (typeof token !== "string" || !token) throw new DataRequestError("invalid", "undoToken is required.");
  // Matching the hash in the WHERE clause means a seeded update (no hash) can never be undone, and a wrong token
  // looks the same as a missing update.
  const result = await env.DEMO_DB
    .prepare("DELETE FROM problem_updates WHERE id = ? AND undo_token_hash = ?")
    .bind(params.id!, await hashUndoToken(token))
    .run();
  if (result.meta.changes === 0) throw new DataRequestError("not-found", "No update with that id and undo token.");
  return json<UndoUpdateResponse>({ undone: true });
};

const addComment: Handler = async ({ request, env, params, user }) => {
  const me = signedIn(user);
  const db = env.DEMO_DB;
  const campaignId = params.id!;
  const body = await readJsonObject(request);
  const text = requiredText(body, "text", LIMITS.commentText);
  const exists = await db.prepare("SELECT 1 AS one FROM campaigns WHERE id = ?").bind(campaignId).first();
  if (!exists) throw new DataRequestError("not-found", "No campaign with that id.");
  const member = await db
    .prepare("SELECT 1 AS one FROM campaign_members WHERE campaign_id = ? AND user_id = ?")
    .bind(campaignId, me.id)
    .first();
  if (!member) throw new DataRequestError("not-a-member", "Join the campaign to comment.");
  const id = crypto.randomUUID();
  await db
    .prepare("INSERT INTO campaign_comments (id, campaign_id, user_id, text, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(id, campaignId, me.id, text, new Date().toISOString())
    .run();
  return json<AddCommentResponse>({ comment: (await readComment(db, id, me.id))! }, 201);
};

// ---------------------------------------------------------------------------------------------------------------
// Reports and photos
// ---------------------------------------------------------------------------------------------------------------

function sourceFrom(body: Record<string, unknown>): { name: string; url: string } {
  const source = body.source;
  if (typeof source !== "object" || source === null || Array.isArray(source)) {
    throw new DataRequestError("invalid", "source must be an object with name and url.");
  }
  const fields = source as Record<string, unknown>;
  return { name: requiredText(fields, "name", LIMITS.location), url: requiredText(fields, "url", 2000) };
}

/** The location detail, checked and reduced to the fields LocationDetailData names. */
function locationDetailFrom(value: unknown): LocationDetailData {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new DataRequestError("invalid", "locationDetail must be an object.");
  }
  const detail = value as Record<string, unknown>;
  if (!isLatitude(detail.latitude) || !isLongitude(detail.longitude)) {
    throw new DataRequestError("invalid", "locationDetail needs latitude and longitude as numbers.");
  }
  const accuracy = detail.accuracyMeters;
  if (accuracy !== null && accuracy !== undefined && (typeof accuracy !== "number" || !Number.isFinite(accuracy))) {
    throw new DataRequestError("invalid", "locationDetail.accuracyMeters must be a number or null.");
  }
  let address: Record<string, string> | null = null;
  if (detail.address !== null && detail.address !== undefined) {
    if (typeof detail.address !== "object" || Array.isArray(detail.address)) {
      throw new DataRequestError("invalid", "locationDetail.address must be an object of strings or null.");
    }
    address = {};
    for (const [key, part] of Object.entries(detail.address as Record<string, unknown>)) {
      if (typeof part !== "string") throw new DataRequestError("invalid", "locationDetail.address must be an object of strings.");
      address[key] = part;
    }
  }
  const landmarks = detail.landmarks ?? [];
  if (!Array.isArray(landmarks) || !landmarks.every((landmark) => typeof landmark === "string")) {
    throw new DataRequestError("invalid", "locationDetail.landmarks must be a list of strings.");
  }
  const reduced: LocationDetailData = {
    latitude: detail.latitude,
    longitude: detail.longitude,
    accuracyMeters: (accuracy as number | null | undefined) ?? null,
    address,
    landmarks: landmarks as string[],
  };
  if (JSON.stringify(reduced).length > 10_000) throw new DataRequestError("too-long", "locationDetail is too big.");
  return reduced;
}

const recordReport: Handler = async ({ request, env, user }) => {
  const me = signedIn(user);
  const db = env.DEMO_DB;
  const body = await readJsonObject(request);
  const id = requiredId(body, "id");

  // Saving the same id again (the replay after sign-in) returns the saved report. Someone else's id is taken.
  const saved = await readReport(db, id, me.id);
  if (saved) {
    if (saved.userId !== me.id) throw new DataRequestError("already-exists", "That report id is taken.");
    return json<RecordReportResponse>({ report: saved.report });
  }

  const problemId = body.problemId === undefined || body.problemId === null ? null : requiredId(body, "problemId");
  const description = requiredText(body, "description", LIMITS.description);
  const location = requiredText(body, "location", LIMITS.location);
  const responsibleParty = requiredText(body, "responsibleParty", LIMITS.location);
  const source = sourceFrom(body);
  const caseNumber = optionalText(body, "caseNumber", 100);
  const reportText = requiredText(body, "reportText", LIMITS.reportText);
  const photoId = requiredId(body, "photoId");
  if (typeof body.usesRabblePhoto !== "boolean") throw new DataRequestError("invalid", "usesRabblePhoto must be true or false.");
  const usesRabblePhoto = body.usesRabblePhoto;
  const locationDetail = body.locationDetail === undefined || body.locationDetail === null ? null : locationDetailFrom(body.locationDetail);

  if (!(await photoExists(db, photoId))) throw new DataRequestError("invalid", "No photo with that photoId.");
  const now = new Date().toISOString();
  const insertReport = (onProblem: string) =>
    db
      .prepare(
        `INSERT INTO reports (id, problem_id, user_id, description, location, responsible_party, source_name, source_url,
           case_number, report_text, photo_id, uses_rabble_photo, filed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(id, onProblem, me.id, description, location, responsibleParty, source.name, source.url, caseNumber, reportText, photoId, usesRabblePhoto ? 1 : 0, now);

  if (problemId) {
    const exists = await db.prepare("SELECT 1 AS one FROM problems WHERE id = ?").bind(problemId).first();
    if (!exists) throw new DataRequestError("not-found", "No problem with that id.");
    await insertReport(problemId).run();
  } else {
    // The first report on a new problem: both rows in one batch, so neither is saved without the other.
    const newProblemId = crypto.randomUUID();
    await db.batch([
      db
        .prepare(
          `INSERT INTO problems (id, description, location, location_detail, latitude, longitude, photo_id, reported_by, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          newProblemId,
          description,
          location,
          locationDetail ? JSON.stringify(locationDetail) : null,
          locationDetail?.latitude ?? null,
          locationDetail?.longitude ?? null,
          photoId,
          me.id,
          now,
        ),
      insertReport(newProblemId),
    ]);
  }
  return json<RecordReportResponse>({ report: (await readReport(db, id, me.id))!.report }, 201);
};

const uploadPhoto: Handler = async ({ request, env, user }) => {
  const me = signedIn(user);
  const contentType = (request.headers.get("Content-Type") ?? "").split(";")[0]!.trim().toLowerCase();
  if (!PHOTO_TYPES.includes(contentType)) throw new DataRequestError("invalid", "Send a JPEG, PNG, WebP, or GIF photo.");
  const declared = Number(request.headers.get("Content-Length") ?? 0);
  if (declared > MAX_PHOTO_BYTES) throw new DataRequestError("photo-too-large");
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.byteLength === 0) throw new DataRequestError("empty", "Send a photo.");
  if (bytes.byteLength > MAX_PHOTO_BYTES) throw new DataRequestError("photo-too-large");
  const photoId = crypto.randomUUID();
  await env.DEMO_DB
    .prepare("INSERT INTO photos (id, content_type, bytes, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(photoId, contentType, bytes, me.id, new Date().toISOString())
    .run();
  return json<UploadPhotoResponse>({ photoId, url: photoPath(photoId) }, 201);
};

const photo: Handler = async ({ env, params }) => {
  const row = await env.DEMO_DB
    .prepare("SELECT content_type, bytes FROM photos WHERE id = ?")
    .bind(params.id!)
    .first<{ content_type: string; bytes: number[] | ArrayBuffer }>();
  if (!row) throw new DataRequestError("not-found", "No photo with that id.");
  // D1 hands a BLOB back as an array of numbers.
  const bytes = new Uint8Array(row.bytes);
  return new Response(bytes, {
    headers: { "Content-Type": row.content_type, "Content-Length": String(bytes.byteLength), "Cache-Control": PHOTO_CACHE_CONTROL, "X-Content-Type-Options": "nosniff" },
  });
};

// ---------------------------------------------------------------------------------------------------------------
// Delete account
// ---------------------------------------------------------------------------------------------------------------

// One batch, so D1 runs it as one transaction: if any statement fails, nothing is deleted and the route answers 500
// "server-error" (a FixFinder error body, not the platform's generic error page). The cookies stay, since the account
// does too.
// The batch ends the user's sessions, so the old cookie signs no one in even if the browser keeps it; the cookies
// below also clear it from the browser.
const deleteAccount: Handler = async ({ request, env, user, signOutCookies }) => {
  const me = signedIn(user);
  try {
    await env.DEMO_DB.batch(deleteAccountStatements(env.DEMO_DB, me.id));
  } catch (error) {
    console.error("Delete account: the batch failed, nothing was deleted.", error);
    return errorResponse("server-error", "Deleting the account failed. Nothing was deleted.");
  }
  const response = json<DeleteAccountResponse>({ deleted: true });
  response.headers.set("Cache-Control", "no-store");
  for (const cookie of await signOutCookies(request)) response.headers.append("Set-Cookie", cookie);
  return response;
};

const HANDLERS: Record<DataRouteName, Handler> = {
  feed,
  problem,
  campaign,
  myActivity,
  startRabble,
  join,
  leave,
  startCampaign,
  addUpdate,
  undoUpdate,
  addComment,
  recordReport,
  uploadPhoto,
  photo,
  deleteAccount,
};
