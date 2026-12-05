// Typed calls to the demo's shared data on the Worker (issue #74), one per route in DATA_ROUTES. The routes, bodies, and
// error codes are the contract in src/data/types.ts; this file only sends and reads them.
//
// Every call resolves, never rejects, to a DataResult:
// - ok: the route answered with its response type.
// - sign-in: the route needs a signed-in user and there is none (401 "sign-in-required"). The screen can ask the user
//   to sign in and send the same request again; every such write is safe to repeat.
// - error: the Worker answered with one of the contract's error codes, like "rate-limited" or "not-found".
// - unavailable: nothing that speaks the contract answered. The network failed, or the server isn't the data Worker
//   (a Worker without the routes answers {"error":"Not found"}, which isn't a contract code). The screens then say
//   FixFinder can't reach its data (src/rabbles/RabbleSession.tsx).

import {
  DATA_ROUTES,
  photoPath,
  type AddCommentRequest,
  type AddCommentResponse,
  type AddUpdateRequest,
  type AddUpdateResponse,
  type CampaignDetail,
  type DataErrorCode,
  type DataRouteName,
  type DeleteAccountResponse,
  type FeedQuery,
  type FeedResponse,
  type JoinRequest,
  type JoinResponse,
  type LeaveRequest,
  type MyActivity,
  type ProblemDetail,
  type RecordReportRequest,
  type RecordReportResponse,
  type StartCampaignRequest,
  type StartRabbleRequest,
  type UndoUpdateRequest,
  type UndoUpdateResponse,
  type UploadPhotoResponse,
} from "./types.ts";

export { photoPath };

export type DataResult<T> =
  | { ok: true; data: T }
  | { ok: false; reason: "sign-in" }
  | { ok: false; reason: "error"; status: number; error: DataErrorCode; message?: string }
  | { ok: false; reason: "unavailable" };

const ERROR_CODES: ReadonlySet<string> = new Set<DataErrorCode>([
  "sign-in-required", "not-a-member", "not-found", "already-exists", "has-report", "photo-too-large", "rate-limited", "too-long",
  "empty", "invalid", "server-error",
]);

/** The route's path with its `:name` parameters filled in. */
export function routePath(route: DataRouteName, params: Record<string, string> = {}): string {
  return DATA_ROUTES[route].path.replace(/:(\w+)/g, (_, name: string) => {
    const value = params[name];
    if (value === undefined) throw new Error(`Missing path parameter "${name}" for ${route}`);
    return encodeURIComponent(value);
  });
}

function isJson(response: Response) {
  return (response.headers.get("Content-Type") ?? "").includes("application/json");
}

interface Send {
  params?: Record<string, string>;
  query?: Record<string, string | number | undefined>;
  /** A JSON body, or raw bytes (a photo) sent with their own type. */
  body?: unknown;
  signal?: AbortSignal;
}

/** Sends one request to a data route and reads its answer. Exported for tests and for replaying a saved request. */
export async function request<T>(route: DataRouteName, { params, query, body, signal }: Send = {}): Promise<DataResult<T>> {
  const { method } = DATA_ROUTES[route];
  let url = routePath(route, params);
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) if (value !== undefined) search.set(key, String(value));
  const queryString = search.toString();
  if (queryString) url += `?${queryString}`;

  const headers: Record<string, string> = { Accept: "application/json" };
  let sent: BodyInit | undefined;
  if (body instanceof Blob) {
    sent = body;
    headers["Content-Type"] = body.type || "application/octet-stream";
  } else if (body !== undefined) {
    sent = JSON.stringify(body);
    headers["Content-Type"] = "application/json";
  }

  let response: Response;
  try {
    response = await fetch(url, { method, headers, body: sent, credentials: "same-origin", signal });
  } catch {
    return { ok: false, reason: "unavailable" };
  }
  // Only a JSON answer can be the data Worker's. Anything else (an HTML page, a photo) is something else answering.
  if (!isJson(response)) return { ok: false, reason: "unavailable" };
  let json: unknown;
  try {
    json = await response.json();
  } catch {
    return { ok: false, reason: "unavailable" };
  }
  if (response.ok) return { ok: true, data: json as T };
  const error = (json as { error?: unknown } | null)?.error;
  if (typeof error !== "string" || !ERROR_CODES.has(error)) return { ok: false, reason: "unavailable" };
  if (error === "sign-in-required") return { ok: false, reason: "sign-in" };
  const message = (json as { message?: unknown }).message;
  return {
    ok: false, reason: "error", status: response.status, error: error as DataErrorCode,
    ...(typeof message === "string" ? { message } : {}),
  };
}

export function getFeed(query: FeedQuery = {}, signal?: AbortSignal) {
  return request<FeedResponse>("feed", { query: { latitude: query.latitude, longitude: query.longitude }, signal });
}

export function getProblem(id: string, signal?: AbortSignal) {
  return request<ProblemDetail>("problem", { params: { id }, signal });
}

export function getCampaign(id: string, signal?: AbortSignal) {
  return request<CampaignDetail>("campaign", { params: { id }, signal });
}

export function getMyActivity(signal?: AbortSignal) {
  return request<MyActivity>("myActivity", { signal });
}

export function startRabble(body: StartRabbleRequest) {
  return request<ProblemDetail>("startRabble", { body });
}

export function join(body: JoinRequest) {
  return request<JoinResponse>("join", { body });
}

export function leave(body: LeaveRequest) {
  return request<JoinResponse>("leave", { body });
}

export function startCampaign(body: StartCampaignRequest) {
  return request<CampaignDetail>("startCampaign", { body });
}

export function addUpdate(problemId: string, body: AddUpdateRequest) {
  return request<AddUpdateResponse>("addUpdate", { params: { id: problemId }, body });
}

export function undoUpdate(updateId: string, body: UndoUpdateRequest) {
  return request<UndoUpdateResponse>("undoUpdate", { params: { id: updateId }, body });
}

export function addComment(campaignId: string, body: AddCommentRequest) {
  return request<AddCommentResponse>("addComment", { params: { id: campaignId }, body });
}

export function recordReport(body: RecordReportRequest) {
  return request<RecordReportResponse>("recordReport", { body });
}

/** Uploads a photo's bytes. Send the shrunk JPEG (src/lookup/shrink-photo.ts); over MAX_PHOTO_BYTES gets "photo-too-large". */
export function uploadPhoto(photo: Blob) {
  return request<UploadPhotoResponse>("uploadPhoto", { body: photo });
}

/**
 * Delete account: deletes the signed-in user and everything they posted, and signs them out (the Worker clears the
 * cookie). Only Settings calls it, and never replays it after sign-in. The Worker deletes all of it or none of it, so a
 * failed answer means nothing was deleted (unless the connection dropped after the Worker finished).
 */
export function deleteAccount() {
  return request<DeleteAccountResponse>("deleteAccount");
}

/** The photo id in a path from photoPath, or undefined when the URL isn't one. */
export function photoIdFromPath(url: string): string | undefined {
  const match = /^\/api\/data\/photos\/([^/?#]+)$/.exec(url);
  return match ? decodeURIComponent(match[1]!) : undefined;
}
