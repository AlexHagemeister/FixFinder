// The local-only test session (issue #74): signs the browser in as a seeded user with a real Better Auth session, so
// agents can check signed-in screens without Google. Open it in the app's own tab:
//
//   http://localhost:5173/api/auth/test-session                       signs in as seed-sam, then opens /
//   http://localhost:5173/api/auth/test-session?user=seed-maya&redirect=/my-reports
//
// It must never work on a preview or the live site, so it fails closed: every check below has to pass, and anything
// missing or unexpected answers a plain 404, as if the route didn't exist.
//   1. The FIXFINDER_TEST_SESSION var holds TEST_SESSION_VAR_VALUE. Only `bun run dev:worker` sets it (wrangler dev
//      --var); wrangler.jsonc and the deployed Worker never have it.
//   2. The request was sent to localhost or 127.0.0.1, by both its Host header and its URL.
//   3. It isn't running on Cloudflare: Cloudflare's edge adds a cf-ray header to every request and sets
//      cf-connecting-ip to the sender's public address. `wrangler dev` adds no cf-ray and gives a loopback address.
//   4. It isn't a cross-site browser request, so a link on another site can't sign the developer's browser in.
// It signs in only as an existing user whose id starts with "seed-" (scripts/seed-demo.ts), and never creates one.

import { makeSignature } from "better-auth/crypto";
import { isLoopbackHostname, requestHostname } from "./hosts.ts";
import type { Auth, AuthEnv } from "./index.ts";

export const TEST_SESSION_PATH = "/api/auth/test-session";
export const TEST_SESSION_VAR_VALUE = "local-only";
export const DEFAULT_TEST_USER = "seed-sam";

export interface TestSessionEnv {
  /** Set only by scripts/dev-worker.ts. Opens the test session when it equals TEST_SESSION_VAR_VALUE. */
  FIXFINDER_TEST_SESSION?: string;
}

const LOOPBACK_ADDRESSES = new Set(["127.0.0.1", "::1"]);

/** Why the test session is refused for this request, or null when every check passes. */
export function testSessionRefusal(request: Request, env: TestSessionEnv): string | null {
  if (env.FIXFINDER_TEST_SESSION !== TEST_SESSION_VAR_VALUE) return "the test session var is not set";

  let urlHostname: string;
  try {
    urlHostname = new URL(request.url).hostname.toLowerCase();
  } catch {
    return "the request URL does not parse";
  }
  if (!request.headers.has("host")) return "the request has no Host header";
  if (!isLoopbackHostname(requestHostname(request)) || !isLoopbackHostname(urlHostname)) {
    return "the request was not sent to localhost";
  }

  if (request.headers.has("cf-ray")) return "the request came through Cloudflare's edge";
  if (!LOOPBACK_ADDRESSES.has(request.headers.get("cf-connecting-ip") ?? "")) {
    return "the request did not come from this machine";
  }

  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite !== null && fetchSite !== "none" && fetchSite !== "same-origin") return "the request came from another site";

  return null;
}

/** Only a path on this site, so the redirect can't send the browser elsewhere. */
function safeRedirect(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/";
  return value;
}

/**
 * GET /api/auth/test-session[?user=seed-...][&redirect=/path]. Opens a session for the seeded user, sets the same
 * cookie a Google sign-in sets, and redirects. 404 when the gate is closed.
 */
export async function handleTestSession(
  request: Request,
  env: AuthEnv,
  createAuth: (request: Request, env: AuthEnv) => Auth,
): Promise<Response> {
  const refusal = testSessionRefusal(request, env);
  if (refusal) return Response.json({ error: "Not found" }, { status: 404 });
  if (request.method !== "GET") return Response.json({ error: "Use GET." }, { status: 405 });

  const url = new URL(request.url);
  const userId = url.searchParams.get("user") ?? DEFAULT_TEST_USER;
  if (!userId.startsWith("seed-")) {
    return Response.json({ error: "The test session signs in only as a seeded user (an id starting seed-)." }, { status: 400 });
  }

  const ctx = await createAuth(request, env).$context;
  const user = await ctx.internalAdapter.findUserById(userId);
  if (!user) {
    return Response.json(
      { error: `No user ${userId}. Seed the local database: bun scripts/seed-demo.ts --local` },
      { status: 404 },
    );
  }
  const session = await ctx.internalAdapter.createSession(user.id);

  // The cookie Better Auth sets on a real sign-in: the token, a dot, and its HMAC signature, URI-encoded. The name and
  // attributes come from Better Auth, since the name changes with the Secure prefix.
  const { name, attributes } = ctx.authCookies.sessionToken;
  const signed = `${session.token}.${await makeSignature(session.token, ctx.secret)}`;
  const cookie = [
    `${name}=${encodeURIComponent(signed)}`,
    `Path=${attributes.path ?? "/"}`,
    `Max-Age=${ctx.sessionConfig.expiresIn}`,
    "HttpOnly",
    `SameSite=${attributes.sameSite ?? "Lax"}`,
    ...(attributes.secure ? ["Secure"] : []),
  ].join("; ");

  return new Response(null, {
    status: 302,
    headers: { location: safeRedirect(url.searchParams.get("redirect")), "set-cookie": cookie, "cache-control": "no-store" },
  });
}
