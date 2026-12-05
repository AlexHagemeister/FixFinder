// Reading the demo tables (migrations-demo/0001_demo_data.sql) into the shapes the app gets (src/data/types.ts). The
// write routes reuse these to answer with the saved state.
//
// The demo holds a few dozen problems and campaigns at most, so the feed reads them all and works out distances and
// order here instead of in SQL.

import {
  photoPath,
  type CampaignComment,
  type CampaignDetail,
  type FeedItem,
  type FiledReport,
  type LocationDetailData,
  type ProblemDetail,
  type ProblemUpdate,
  type ProblemUpdateKind,
} from "../../src/data/types.ts";

/** The signed-in user's id, or null signed out. Every "yours" and "joinedByYou" is false for null. */
export type ViewerId = string | null;

/** The name as shown beside a report or comment: first name and last initial, like "Maya R.". */
export function posterName(fullName: string): string {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "Someone";
  if (words.length === 1) return words[0]!;
  const last = [...words[words.length - 1]!][0]!.toUpperCase();
  return `${words[0]} ${last}.`;
}

/** Miles between two positions, along the earth's surface, to two decimal places. */
export function milesBetween(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = radians(b.latitude - a.latitude);
  const dLon = radians(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(dLon / 2) ** 2;
  const miles = 2 * 3958.8 * Math.asin(Math.min(1, Math.sqrt(h)));
  return Math.round(miles * 100) / 100;
}

interface UpdateRow {
  id: string;
  problem_id: string;
  kind: ProblemUpdateKind;
  text: string | null;
  photo_id: string | null;
  created_at: string;
}

function toUpdate(row: UpdateRow): ProblemUpdate {
  return {
    id: row.id,
    problemId: row.problem_id,
    kind: row.kind,
    text: row.text,
    photoUrl: row.photo_id ? photoPath(row.photo_id) : null,
    createdAt: row.created_at,
  };
}

// Newest first. rowid breaks a tie between two updates saved in the same millisecond, newest insert first.
const UPDATE_COLUMNS = "id, problem_id, kind, text, photo_id, created_at";
const NEWEST_FIRST = "ORDER BY created_at DESC, rowid DESC";

export async function readUpdate(db: D1Database, id: string): Promise<ProblemUpdate | null> {
  const row = await db.prepare(`SELECT ${UPDATE_COLUMNS} FROM problem_updates WHERE id = ?`).bind(id).first<UpdateRow>();
  return row ? toUpdate(row) : null;
}

async function updatesFor(db: D1Database, problemId: string): Promise<ProblemUpdate[]> {
  const { results } = await db
    .prepare(`SELECT ${UPDATE_COLUMNS} FROM problem_updates WHERE problem_id = ? ${NEWEST_FIRST}`)
    .bind(problemId)
    .all<UpdateRow>();
  return results.map(toUpdate);
}

/** The newest update on each problem, by problem id. */
async function latestUpdates(db: D1Database): Promise<Map<string, ProblemUpdate>> {
  const { results } = await db.prepare(`SELECT ${UPDATE_COLUMNS} FROM problem_updates ${NEWEST_FIRST}`).all<UpdateRow>();
  const latest = new Map<string, ProblemUpdate>();
  for (const row of results) if (!latest.has(row.problem_id)) latest.set(row.problem_id, toUpdate(row));
  return latest;
}

interface ProblemRow {
  id: string;
  description: string;
  location: string;
  location_detail: string | null;
  latitude: number | null;
  longitude: number | null;
  photo_id: string;
  created_at: string;
  has_rabble: number;
  report_count: number;
  photo_count: number;
  member_count: number;
  joined_by_you: number;
  your_report: number;
}

// ?1 is the viewer's id, or "" signed out, which matches no one.
// Photo count: the problem's own photo (the first report's), plus each other report's photo that is not the rabble's.
const PROBLEM_SELECT = `
  SELECT p.id, p.description, p.location, p.location_detail, p.latitude, p.longitude, p.photo_id, p.created_at,
    (r.problem_id IS NOT NULL) AS has_rabble,
    (SELECT COUNT(*) FROM reports WHERE problem_id = p.id) AS report_count,
    1 + (SELECT COUNT(DISTINCT photo_id) FROM reports
         WHERE problem_id = p.id AND uses_rabble_photo = 0 AND photo_id != p.photo_id) AS photo_count,
    (SELECT COUNT(*) FROM rabble_members WHERE rabble_id = p.id) AS member_count,
    EXISTS (SELECT 1 FROM rabble_members WHERE rabble_id = p.id AND user_id = ?1) AS joined_by_you,
    EXISTS (SELECT 1 FROM reports WHERE problem_id = p.id AND user_id = ?1) AS your_report
  FROM problems p LEFT JOIN rabbles r ON r.problem_id = p.id`;

type ProblemItem = FeedItem & { kind: "Problem" | "Rabble" };
type CampaignItem = FeedItem & { kind: "Campaign" };

function toProblemItem(row: ProblemRow, latestUpdate: ProblemUpdate | null): ProblemItem {
  const rabble = row.has_rabble === 1;
  return {
    kind: rabble ? "Rabble" : "Problem",
    id: row.id,
    title: row.description,
    location: row.location,
    photoUrl: photoPath(row.photo_id),
    photoCount: row.photo_count,
    reportCount: row.report_count,
    joinedCount: rabble ? row.member_count : null,
    joinedByYou: row.joined_by_you === 1,
    yourReport: row.your_report === 1,
    latestUpdate,
    distanceMiles: null,
    createdAt: row.created_at,
  };
}

interface CampaignRow {
  id: string;
  goal: string;
  location: string;
  latitude: number | null;
  longitude: number | null;
  photo_id: string | null;
  started_at: string;
  member_count: number;
  joined_by_you: number;
}

const CAMPAIGN_SELECT = `
  SELECT c.id, c.goal, c.location, c.latitude, c.longitude, c.photo_id, c.started_at,
    (SELECT COUNT(*) FROM campaign_members WHERE campaign_id = c.id) AS member_count,
    EXISTS (SELECT 1 FROM campaign_members WHERE campaign_id = c.id AND user_id = ?1) AS joined_by_you
  FROM campaigns c`;

function toCampaignItem(row: CampaignRow): CampaignItem {
  return {
    kind: "Campaign",
    id: row.id,
    title: row.goal,
    location: row.location,
    photoUrl: row.photo_id ? photoPath(row.photo_id) : null,
    photoCount: row.photo_id ? 1 : 0,
    reportCount: 0,
    joinedCount: row.member_count,
    joinedByYou: row.joined_by_you === 1,
    yourReport: false,
    latestUpdate: null,
    distanceMiles: null,
    createdAt: row.started_at,
  };
}

/** A feed item with the position the Worker orders by. The position never goes to the app. */
export interface PositionedItem {
  item: FeedItem;
  position: { latitude: number; longitude: number } | null;
}

function positioned(item: FeedItem, row: { latitude: number | null; longitude: number | null }): PositionedItem {
  const position = row.latitude !== null && row.longitude !== null ? { latitude: row.latitude, longitude: row.longitude } : null;
  return { item, position };
}

/** Every problem, rabble, and campaign, as feed items, in no particular order. */
export async function allItems(db: D1Database, viewer: ViewerId): Promise<PositionedItem[]> {
  const viewerKey = viewer ?? "";
  const [problems, campaigns, latest] = await Promise.all([
    db.prepare(PROBLEM_SELECT).bind(viewerKey).all<ProblemRow>(),
    db.prepare(CAMPAIGN_SELECT).bind(viewerKey).all<CampaignRow>(),
    latestUpdates(db),
  ]);
  return [
    ...problems.results.map((row) => positioned(toProblemItem(row, latest.get(row.id) ?? null), row)),
    ...campaigns.results.map((row) => positioned(toCampaignItem(row), row)),
  ];
}

interface ReportRow {
  id: string;
  problem_id: string;
  user_id: string;
  poster: string;
  description: string;
  location: string;
  responsible_party: string;
  source_name: string;
  source_url: string;
  case_number: string | null;
  report_text: string;
  photo_id: string;
  uses_rabble_photo: number;
  filed_at: string;
}

const REPORT_SELECT = `
  SELECT r.id, r.problem_id, r.user_id, u.name AS poster, r.description, r.location, r.responsible_party,
    r.source_name, r.source_url, r.case_number, r.report_text, r.photo_id, r.uses_rabble_photo, r.filed_at
  FROM reports r JOIN "user" u ON u.id = r.user_id`;

function toReport(row: ReportRow, viewer: ViewerId): FiledReport {
  return {
    id: row.id,
    problemId: row.problem_id,
    posterName: posterName(row.poster),
    yours: viewer !== null && row.user_id === viewer,
    description: row.description,
    location: row.location,
    responsibleParty: row.responsible_party,
    source: { name: row.source_name, url: row.source_url },
    caseNumber: row.case_number,
    reportText: row.report_text,
    photoUrl: photoPath(row.photo_id),
    usesRabblePhoto: row.uses_rabble_photo === 1,
    filedAt: row.filed_at,
  };
}

/** One saved report, with who saved it, or null. */
export async function readReport(db: D1Database, id: string, viewer: ViewerId): Promise<{ report: FiledReport; userId: string } | null> {
  const row = await db.prepare(`${REPORT_SELECT} WHERE r.id = ?`).bind(id).first<ReportRow>();
  return row ? { report: toReport(row, viewer), userId: row.user_id } : null;
}

/** The user's own reports, newest first. */
export async function reportsBy(db: D1Database, userId: string): Promise<FiledReport[]> {
  const { results } = await db
    .prepare(`${REPORT_SELECT} WHERE r.user_id = ? ORDER BY r.filed_at DESC, r.rowid DESC`)
    .bind(userId)
    .all<ReportRow>();
  return results.map((row) => toReport(row, userId));
}

export async function readProblemDetail(db: D1Database, id: string, viewer: ViewerId): Promise<ProblemDetail | null> {
  const row = await db.prepare(`${PROBLEM_SELECT} WHERE p.id = ?2`).bind(viewer ?? "", id).first<ProblemRow>();
  if (!row) return null;
  const [reports, updates] = await Promise.all([
    db.prepare(`${REPORT_SELECT} WHERE r.problem_id = ? ORDER BY r.filed_at ASC, r.rowid ASC`).bind(id).all<ReportRow>(),
    updatesFor(db, id),
  ]);
  return {
    item: toProblemItem(row, updates[0] ?? null),
    locationDetail: row.location_detail ? (JSON.parse(row.location_detail) as LocationDetailData) : null,
    reports: reports.results.map((report) => toReport(report, viewer)),
    updates,
  };
}

interface CommentRow {
  id: string;
  campaign_id: string;
  user_id: string;
  poster: string;
  text: string;
  created_at: string;
}

const COMMENT_SELECT = `
  SELECT c.id, c.campaign_id, c.user_id, u.name AS poster, c.text, c.created_at
  FROM campaign_comments c JOIN "user" u ON u.id = c.user_id`;

function toComment(row: CommentRow, viewer: ViewerId): CampaignComment {
  return {
    id: row.id,
    campaignId: row.campaign_id,
    posterName: posterName(row.poster),
    yours: viewer !== null && row.user_id === viewer,
    text: row.text,
    createdAt: row.created_at,
  };
}

export async function readComment(db: D1Database, id: string, viewer: ViewerId): Promise<CampaignComment | null> {
  const row = await db.prepare(`${COMMENT_SELECT} WHERE c.id = ?`).bind(id).first<CommentRow>();
  return row ? toComment(row, viewer) : null;
}

/** A campaign's page, with who started it (for telling a replayed start from a taken id), or null. */
export async function readCampaign(db: D1Database, id: string, viewer: ViewerId): Promise<{ detail: CampaignDetail; startedBy: string } | null> {
  const row = await db
    .prepare(`${CAMPAIGN_SELECT.replace("FROM campaigns c", ", c.started_by FROM campaigns c")} WHERE c.id = ?2`)
    .bind(viewer ?? "", id)
    .first<CampaignRow & { started_by: string }>();
  if (!row) return null;
  const { results } = await db
    .prepare(`${COMMENT_SELECT} WHERE c.campaign_id = ? ORDER BY c.created_at DESC, c.rowid DESC`)
    .bind(id)
    .all<CommentRow>();
  return {
    detail: { item: toCampaignItem(row), comments: results.map((comment) => toComment(comment, viewer)) },
    startedBy: row.started_by,
  };
}

/** When the user last did something on each item: filed a report on it, or joined or started it. Keyed "Kind:id". */
export async function activityTimes(db: D1Database, userId: string): Promise<Map<string, string>> {
  const [reports, rabbles, campaigns] = await Promise.all([
    db.prepare("SELECT problem_id AS id, MAX(filed_at) AS at FROM reports WHERE user_id = ? GROUP BY problem_id").bind(userId).all<{ id: string; at: string }>(),
    db.prepare("SELECT rabble_id AS id, joined_at AS at FROM rabble_members WHERE user_id = ?").bind(userId).all<{ id: string; at: string }>(),
    db.prepare("SELECT campaign_id AS id, joined_at AS at FROM campaign_members WHERE user_id = ?").bind(userId).all<{ id: string; at: string }>(),
  ]);
  const times = new Map<string, string>();
  const note = (key: string, at: string) => {
    const known = times.get(key);
    if (!known || at > known) times.set(key, at);
  };
  // A problem and its rabble share an id, so reports and rabble joins land on the same key.
  for (const row of reports.results) note(`problem:${row.id}`, row.at);
  for (const row of rabbles.results) note(`problem:${row.id}`, row.at);
  for (const row of campaigns.results) note(`campaign:${row.id}`, row.at);
  return times;
}
