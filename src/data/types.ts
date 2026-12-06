// The contract between the app and the Worker for the demo's shared data (issue #74): every /api/data/* route, with
// its request and response types. The app (src/data/client.ts) and the Worker (worker/data/) both import this file.
// The tables behind it are in migrations-demo/0001_demo_data.sql.
//
// Plain TypeScript with no imports, so the Worker's typecheck never pulls in browser code. Where a type repeats one
// from the app (the kinds in src/ui/FeedCard.tsx, LocationDetail in src/location/location-detail.ts), it uses the
// same names and strings, so values pass between them without conversion.
//
// Words follow GLOSSARY.md: location (not place), description (not category), report text (not sent). Times are
// ISO 8601 UTC strings; the app formats them for the screen. Responses carry facts, not composed lines: the app
// writes "Sent to Berkeley Public Works · Nov 30" from responsibleParty and filedAt.

// ---------------------------------------------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------------------------------------------

/**
 * Every /api/data/* route. `signIn: true` means a signed-out request gets 401 with code "sign-in-required"; the app
 * then asks the user to sign in and replays the request when they come back, so every such write is safe to repeat.
 * Path parameters are written `:name`.
 */
export const DATA_ROUTES = {
  /** Near you, and the problem Is this still there? asks about. Query: FeedQuery. Returns FeedResponse. */
  feed: { method: "GET", path: "/api/data/feed", signIn: false },
  /**
   * One problem or rabble, by its problem id: a rabble shares its problem's id, so this one route serves /problem/:id
   * and /rabble/:id, and an old link to a problem still opens after it becomes a rabble. Returns ProblemDetail.
   */
  problem: { method: "GET", path: "/api/data/problems/:id", signIn: false },
  /** One campaign. Returns CampaignDetail. */
  campaign: { method: "GET", path: "/api/data/campaigns/:id", signIn: false },
  /** The signed-in user's reports, and the problems, rabbles, and campaigns they reported, joined, or started. Returns MyActivity. */
  myActivity: { method: "GET", path: "/api/data/me", signIn: true },
  /** Start a rabble on a problem. Body: StartRabbleRequest. Returns ProblemDetail. Starting one that exists joins it.
   * The problem's reporter can't start one on it: 409 "has-report". */
  startRabble: { method: "POST", path: "/api/data/rabbles", signIn: true },
  /** Join a rabble or campaign. Body: JoinRequest. Returns JoinResponse. Joining twice changes nothing. */
  join: { method: "POST", path: "/api/data/joins", signIn: true },
  /**
   * Leave a rabble or campaign: removes only the caller's own join. Body: LeaveRequest. Returns JoinResponse. Leaving
   * twice, or leaving one never joined, changes nothing. A rabble the caller filed a report in can't be left: 409
   * "has-report", since that report is part of the rabble. A campaign's starter can leave; the campaign stays.
   */
  leave: { method: "POST", path: "/api/data/leaves", signIn: true },
  /** Start a campaign; the starter is its first member. Body: StartCampaignRequest. Returns CampaignDetail. */
  startCampaign: { method: "POST", path: "/api/data/campaigns", signIn: true },
  /** Add a problem update. No sign-in and no author; rate-limited. Body: AddUpdateRequest. Returns AddUpdateResponse. */
  addUpdate: { method: "POST", path: "/api/data/problems/:id/updates", signIn: false },
  /** Undo a problem update with the token its add returned. Body: UndoUpdateRequest. Returns UndoUpdateResponse. */
  undoUpdate: { method: "POST", path: "/api/data/updates/:id/undo", signIn: false },
  /** Add a campaign comment. Members only. Body: AddCommentRequest. Returns AddCommentResponse. */
  addComment: { method: "POST", path: "/api/data/campaigns/:id/comments", signIn: true },
  /**
   * Save a report the user confirmed sending (Sent). With problemId, it is filed on that rabble; without, it is the
   * first report on a new problem. Body: RecordReportRequest. Returns RecordReportResponse. Saving the same id again
   * returns the saved report.
   */
  recordReport: { method: "POST", path: "/api/data/reports", signIn: true },
  /**
   * Upload a photo. The body is the image bytes, with its type as Content-Type (the app sends its shrunk JPEG). At most
   * MAX_PHOTO_BYTES; more gets 413 with code "photo-too-large". Returns UploadPhotoResponse.
   */
  uploadPhoto: { method: "POST", path: "/api/data/photos", signIn: true },
  /** A photo's bytes, with its Content-Type. Use photoPath(id) to build it. Not JSON. */
  photo: { method: "GET", path: "/api/data/photos/:id", signIn: false },
  /**
   * Delete account: deletes the signed-in user and everything they posted, all of it or none of it, and signs them
   * out. A rabble whose first report was theirs keeps going on the next report; a problem left with no reports goes.
   * Problem updates carry no author, so they stay. Returns DeleteAccountResponse. Unlike the other signIn routes, the
   * app never replays it after sign-in: signed out, it fails like any other error.
   */
  deleteAccount: { method: "DELETE", path: "/api/data/account", signIn: true },
} as const satisfies Record<string, { method: "GET" | "POST" | "DELETE"; path: `/api/data/${string}`; signIn: boolean }>;

export type DataRouteName = keyof typeof DATA_ROUTES;

/** The path that serves a photo, for an <img src>. */
export function photoPath(photoId: string): string {
  return `/api/data/photos/${encodeURIComponent(photoId)}`;
}

// ---------------------------------------------------------------------------------------------------------------
// Limits
// ---------------------------------------------------------------------------------------------------------------

/**
 * The largest photo the Worker stores. D1 allows at most 2,000,000 bytes in one BLOB or row, so this stays well under.
 * The shrunk JPEG (1024 px long side) is far smaller; a photo the browser could not shrink can be 3 to 5 MB and is
 * refused with "photo-too-large".
 */
export const MAX_PHOTO_BYTES = 1_500_000;

/** Longest text the Worker accepts, in characters, after trimming. Longer gets 400 with code "too-long". */
export const LIMITS = {
  /** A problem update's text. */
  updateText: 500,
  /** A campaign comment. */
  commentText: 1000,
  /** A campaign's goal. */
  campaignGoal: 120,
  /** A location, on a campaign or a report. */
  location: 200,
  /** A report's description. The app's own cap is MAX_DESCRIPTION_CHARS (60) in src/flow/flow-context.ts. */
  description: 120,
  /** A report's report text. */
  reportText: 5000,
} as const;

// ---------------------------------------------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------------------------------------------

/**
 * Why a request failed. Status codes: sign-in-required 401; not-a-member 403; not-found 404; already-exists 409 (an id
 * taken by someone else); has-report 409 (leaving a rabble the user filed a report in, or starting one on a problem they reported); photo-too-large 413; rate-limited 429; too-long, empty, and invalid 400; server-error 500 (the Worker's own
 * failure, such as a database batch that didn't go through).
 */
export type DataErrorCode =
  | "sign-in-required"
  | "not-a-member"
  | "not-found"
  | "already-exists"
  | "has-report"
  | "photo-too-large"
  | "rate-limited"
  | "too-long"
  | "empty"
  | "invalid"
  | "server-error";

/** The JSON body of every failed /api/data/* request. `message` is for logs and developers, not the screen. */
export interface DataError {
  error: DataErrorCode;
  message?: string;
}

// ---------------------------------------------------------------------------------------------------------------
// Shared shapes
// ---------------------------------------------------------------------------------------------------------------

/** The same strings as FeedKind in src/ui/FeedCard.tsx. */
export type ItemKind = "Problem" | "Rabble" | "Campaign";

/**
 * The stored value of a Resolved problem update (GLOSSARY.md, Problem update). Updates saved before the word changed
 * to Resolved say "fixed" in the database, so the value stays and this is the one place it is spelled out.
 */
export const RESOLVED = "fixed";

/** The problem update kinds, in one list for the app, the Worker, and the seed: still there, a note, or Resolved. */
export const PROBLEM_UPDATE_KINDS = ["still-there", "note", RESOLVED] as const;
export type ProblemUpdateKind = (typeof PROBLEM_UPDATE_KINDS)[number];

/** Shaped like LocationDetail in src/location/location-detail.ts: the fuller record of where a problem is. */
export interface LocationDetailData {
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  address: Record<string, string> | null;
  landmarks: string[];
}

/** Where FixFinder found the responsible party (GLOSSARY.md, Source). */
export interface SourceData {
  name: string;
  url: string;
}

/** A problem update. No author: it reads as what was seen plus the date. Newest first wherever there is a list. */
export interface ProblemUpdate {
  id: string;
  problemId: string;
  kind: ProblemUpdateKind;
  /** What was seen, in the person's words. Null when the kind says it all. */
  text: string | null;
  /** A photo taken after the fix, as a path from photoPath. Only seeded updates have one for now. */
  photoUrl: string | null;
  createdAt: string;
}

/** Whether this one problem update says the problem is Resolved (its timeline entry, its green check). */
export function isResolved(update: { kind: ProblemUpdateKind } | null | undefined): boolean {
  return update?.kind === RESOLVED;
}

/**
 * Settled (GLOSSARY.md): the newest problem update says the problem is Resolved, so there is nothing left to check on
 * or do. A later update of any other kind (still there, a note) unsettles it, as it takes away the Resolved chip. Takes
 * the newest update, or none, so the Worker (a feed item's latestUpdate) and the app (the newest of a problem's updates)
 * share this one rule.
 */
export function isSettled(newest: { kind: ProblemUpdateKind } | null | undefined): boolean {
  return isResolved(newest);
}

/** A report someone filed on a problem, with the name of who posted it. */
export interface FiledReport {
  /** The report detail page is /reports/<id>. */
  id: string;
  problemId: string;
  /** The poster's name as shown: first name and last initial, like "Maya R.", formed by the Worker. */
  posterName: string;
  /** True when the signed-in user filed it. */
  yours: boolean;
  description: string;
  location: string;
  responsibleParty: string;
  source: SourceData;
  caseNumber: string | null;
  reportText: string;
  photoUrl: string;
  usesRabblePhoto: boolean;
  filedAt: string;
}

/** A campaign comment, with the name of who posted it. Newest first wherever there is a list. */
export interface CampaignComment {
  id: string;
  campaignId: string;
  /** As in FiledReport.posterName. */
  posterName: string;
  yours: boolean;
  text: string;
  createdAt: string;
}

/** A problem, rabble, or campaign as a feed card shows it, in Near you or My activity. */
export interface FeedItem {
  /** A problem with a rabble is "Rabble"; its id is still the problem's id. */
  kind: ItemKind;
  id: string;
  /** The problem's description, or the campaign's goal. */
  title: string;
  location: string;
  /** The problem's or campaign's photo, as a path from photoPath. Null for a campaign with no photo (the pin). */
  photoUrl: string | null;
  /** Different photos on the problem: its own plus each report's that didn't reuse the rabble's. 0 or 1 for a campaign. */
  photoCount: number;
  /** Reports filed on the problem. 0 for a campaign. */
  reportCount: number;
  /** Members of the rabble or campaign. Null for a problem, which has no members yet. */
  joinedCount: number | null;
  /** True when the signed-in user is a member. Always false signed out. */
  joinedByYou: boolean;
  /** True when the signed-in user filed a report on the problem. Always false signed out and for a campaign. */
  yourReport: boolean;
  /** The newest problem update, for report status and the line on Home's cards. Null for none, and for a campaign. */
  latestUpdate: ProblemUpdate | null;
  /** Miles from the position in FeedQuery. Null without one, or when the item has no coordinates. */
  distanceMiles: number | null;
  /** When the problem was first reported or the campaign started. */
  createdAt: string;
}

/** A problem or rabble's page (/problem/:id, /rabble/:id), and Problem updates. */
export interface ProblemDetail {
  /** "Problem" or "Rabble". */
  item: FeedItem & { kind: "Problem" | "Rabble" };
  /** File your own report starts from it. Null when the first report had none, and File your own report is not offered. */
  locationDetail: LocationDetailData | null;
  /** Every report filed on the problem, oldest first: the first is the original report, whose sent line Report status shows. */
  reports: FiledReport[];
  /** Every problem update, newest first. */
  updates: ProblemUpdate[];
}

/** A campaign's page. */
export interface CampaignDetail {
  item: FeedItem & { kind: "Campaign" };
  /** Every campaign comment, newest first. */
  comments: CampaignComment[];
}

// ---------------------------------------------------------------------------------------------------------------
// Requests and responses, in DATA_ROUTES order
// ---------------------------------------------------------------------------------------------------------------

/**
 * GET feed. Query string, both or neither: the viewer's position, to fill in distanceMiles and order Near you
 * nearest first. Without it, Near you is newest first.
 */
export interface FeedQuery {
  latitude?: number;
  longitude?: number;
}

export interface FeedResponse {
  /**
   * Near you: problems, rabbles, and campaigns, leaving out a problem or rabble settled longer ago than
   * SETTLED_STAYS_IN_NEAR_YOU_DAYS (worker/data/index.ts).
   */
  items: FeedItem[];
  /** The problem or rabble Home's Is this still there? asks about, picked by the Worker. Null when there is none. */
  stillThere: FeedItem | null;
}

/** GET me. Reports newest first, items newest activity first. */
export interface MyActivity {
  user: { id: string; name: string };
  /** The user's own reports, for Home's Your latest reports and Report detail. */
  reports: FiledReport[];
  /** Problems the user reported, and rabbles and campaigns they are in (joined or started, and not left). */
  items: FeedItem[];
}

export interface StartRabbleRequest {
  problemId: string;
}

export interface JoinRequest {
  kind: "Rabble" | "Campaign";
  id: string;
}

/** The same body as JoinRequest. */
export type LeaveRequest = JoinRequest;

/** Returned by join and leave: how many members it has now. */
export interface JoinResponse {
  joinedCount: number;
}

export interface StartCampaignRequest {
  /** Made by the app, so replaying the request after sign-in does not start a second campaign. */
  id: string;
  goal: string;
  location: string;
  /** Where the phone was, when the user tapped Use my location. Both or neither. */
  latitude?: number;
  longitude?: number;
  /** From uploadPhoto. Omitted for no photo. */
  photoId?: string;
}

export interface AddUpdateRequest {
  kind: ProblemUpdateKind;
  text?: string;
}

export interface AddUpdateResponse {
  update: ProblemUpdate;
  /** Proof this device added the update. Keep it to offer Undo; it is never sent again. */
  undoToken: string;
}

export interface UndoUpdateRequest {
  undoToken: string;
}

export interface UndoUpdateResponse {
  undone: true;
}

export interface AddCommentRequest {
  text: string;
}

export interface AddCommentResponse {
  comment: CampaignComment;
}

export interface RecordReportRequest {
  /** Made by the app before sending (crypto.randomUUID()), so saving again after the sign-in round trip is harmless. */
  id: string;
  /** The rabble or problem it was filed on, from File your own report. Omitted for a new problem. */
  problemId?: string;
  description: string;
  location: string;
  /** Needed for a new problem, so others can file their own report on its rabble. */
  locationDetail?: LocationDetailData;
  responsibleParty: string;
  source: SourceData;
  caseNumber?: string;
  reportText: string;
  /** From uploadPhoto. */
  photoId: string;
  usesRabblePhoto: boolean;
}

export interface RecordReportResponse {
  report: FiledReport;
}

export interface DeleteAccountResponse {
  deleted: true;
}

export interface UploadPhotoResponse {
  photoId: string;
  /** photoPath(photoId). */
  url: string;
}
