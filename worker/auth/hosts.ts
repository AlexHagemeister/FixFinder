// Which host a request was sent to, for sign-in's cookie settings and the test session's localhost check.

/** The hostname the request was sent to, from its Host header (or its URL when it has none), lowercased. */
export function requestHostname(request: Request): string {
  const host = request.headers.get("host") ?? new URL(request.url).host;
  try {
    return new URL(`http://${host}`).hostname.toLowerCase();
  } catch {
    return "";
  }
}

export function isLoopbackHostname(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1";
}

const LIVE_HOST = "fixfinder.alexhagemeister.workers.dev";

/**
 * The hosts sign-in answers on, as Better Auth patterns: live, every branch preview, and any localhost port. Google
 * accepts only the live host, the issue-74 preview, and localhost:5173 as callbacks, so sign-in on other previews
 * fails at Google.
 */
export const ALLOWED_HOSTS = [LIVE_HOST, `*-${LIVE_HOST}`, "localhost:*"];

/**
 * The same list as ALLOWED_HOSTS, checked here first so a request to any other host gets a plain 404 instead of
 * Better Auth's error. Better Auth still checks its own list.
 */
export function isAllowedHost(request: Request): boolean {
  const host = (request.headers.get("host") ?? new URL(request.url).host).toLowerCase();
  if (host === LIVE_HOST) return true;
  if (host.endsWith(`-${LIVE_HOST}`) && /^[a-z0-9-]+$/.test(host.slice(0, -LIVE_HOST.length - 1))) return true;
  return /^localhost:\d+$/.test(host);
}
