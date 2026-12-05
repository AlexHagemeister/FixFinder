// Shared plumbing for the /api/data/* routes: the error body every failed request carries, reading a JSON body, and
// checking the text and numbers in it against LIMITS (src/data/types.ts).

import type { DataError, DataErrorCode } from "../../src/data/types.ts";

const STATUS: Record<DataErrorCode, number> = {
  "sign-in-required": 401,
  "not-a-member": 403,
  "not-found": 404,
  "already-exists": 409,
  "has-report": 409,
  "photo-too-large": 413,
  "rate-limited": 429,
  "too-long": 400,
  empty: 400,
  invalid: 400,
  "server-error": 500,
};

/** Thrown by a route to answer with the contract's error body. The router turns it into the response. */
export class DataRequestError extends Error {
  constructor(
    readonly code: DataErrorCode,
    message?: string,
  ) {
    super(message ?? code);
  }
}

export function errorResponse(code: DataErrorCode, message?: string): Response {
  const body: DataError = message ? { error: code, message } : { error: code };
  return Response.json(body, { status: STATUS[code] });
}

/** The largest JSON body a route reads. The biggest real one is a report: 5,000 characters of report text and a location detail. */
const MAX_JSON_BYTES = 64_000;

/** The request's JSON body as an object, or a 400 "invalid". */
export async function readJsonObject(request: Request): Promise<Record<string, unknown>> {
  const declared = Number(request.headers.get("Content-Length") ?? 0);
  if (declared > MAX_JSON_BYTES) throw new DataRequestError("invalid", "The request body is too big.");
  const text = await request.text();
  if (text.length > MAX_JSON_BYTES) throw new DataRequestError("invalid", "The request body is too big.");
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new DataRequestError("invalid", "The request body is not JSON.");
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new DataRequestError("invalid", "The request body must be a JSON object.");
  }
  return body as Record<string, unknown>;
}

/** Length in characters as a person counts them, so an emoji counts once. */
function characters(text: string): number {
  return [...text].length;
}

/**
 * A required text field, trimmed: "empty" when missing or blank, "too-long" over `max` characters (when given), and
 * "invalid" when it is not a string.
 */
export function requiredText(body: Record<string, unknown>, field: string, max?: number): string {
  const value = body[field];
  if (value === undefined || value === null) throw new DataRequestError("empty", `${field} is required.`);
  if (typeof value !== "string") throw new DataRequestError("invalid", `${field} must be a string.`);
  const trimmed = value.trim();
  if (!trimmed) throw new DataRequestError("empty", `${field} is empty.`);
  if (max !== undefined && characters(trimmed) > max) {
    throw new DataRequestError("too-long", `${field} is longer than ${max} characters.`);
  }
  return trimmed;
}

/** An optional text field, trimmed. Missing or blank gives null. */
export function optionalText(body: Record<string, unknown>, field: string, max?: number): string | null {
  const value = body[field];
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new DataRequestError("invalid", `${field} must be a string.`);
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (max !== undefined && characters(trimmed) > max) {
    throw new DataRequestError("too-long", `${field} is longer than ${max} characters.`);
  }
  return trimmed;
}

/** An id the app made, like a UUID: a short string of letters, digits, dashes, and underscores. */
export function requiredId(body: Record<string, unknown>, field: string): string {
  const value = body[field];
  if (value === undefined || value === null || value === "") throw new DataRequestError("empty", `${field} is required.`);
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(value)) {
    throw new DataRequestError("invalid", `${field} must be an id of letters, digits, dashes, or underscores.`);
  }
  return value;
}

/** Latitude and longitude given together, or neither. Anything else is "invalid". */
export function optionalPosition(latitude: unknown, longitude: unknown): { latitude: number; longitude: number } | null {
  if (latitude === undefined && longitude === undefined) return null;
  if (!isLatitude(latitude) || !isLongitude(longitude)) {
    throw new DataRequestError("invalid", "Give latitude and longitude together, as numbers.");
  }
  return { latitude, longitude };
}

export function isLatitude(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= -90 && value <= 90;
}

export function isLongitude(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= -180 && value <= 180;
}
