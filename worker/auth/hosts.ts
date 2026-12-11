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

/** Previews whose own callback is registered with Google (DEVELOPING.md § Keys and secrets), from before the relay. */
const REGISTERED_PREVIEWS = ["issue-74-shared-demo-data", "issue-78-report-status-tracker"];

/**
 * Whether Google accepts this host's own callback, so sign-in here skips the relay in index.ts: localhost and the
 * registered previews. Everywhere else, Google answers at the live site.
 */
export function signsInDirectly(hostname: string): boolean {
  return isLoopbackHostname(hostname) || REGISTERED_PREVIEWS.some((name) => hostname === `${name}-${LIVE_HOST}`);
}

const LIVE_HOST = "fixfinder.alexhagemeister.workers.dev";
/** The live site, where Google sends every sign-in from the live site and previews (the relay in index.ts). */
export const LIVE_ORIGIN = `https://${LIVE_HOST}`;

/**
 * The hosts sign-in answers on, as Better Auth patterns: live, every branch preview, and any localhost port. Google
 * accepts only a few callbacks, so previews sign in through the live site's (the relay in index.ts).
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
