// Sign-in on the Worker (issue #74): Better Auth at /api/auth/*, Google as the only way in, users and sessions in the
// demo database (DEMO_DB). Better Auth's tables are in migrations-demo/0002_better_auth.sql; if this config gains a
// plugin or a user field, that file's header says how to generate the new tables.
//
// Built per request from env: a Worker has no process.env, and its secrets and bindings arrive with each request.
// Modeled on Potato's config (sliding 60-day sessions, Google's account picker, telemetry off).

import { betterAuth } from "better-auth";
import { oAuthProxy } from "better-auth/plugins";
import { ALLOWED_HOSTS, isAllowedHost, isLoopbackHostname, LIVE_ORIGIN, requestHostname, signsInDirectly } from "./hosts.ts";
import { handleTestSession, TEST_SESSION_PATH, type TestSessionEnv } from "./test-session.ts";

export interface AuthEnv extends TestSessionEnv {
  /** The demo's database. Better Auth's user, session, account, and verification tables live here. */
  DEMO_DB: D1Database;
  /** Secrets, set on the live Worker and on previews; locally they come from .dev.vars. */
  BETTER_AUTH_SECRET?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /**
   * The key the live site and previews share to pass a Google sign-in from one to the other (the relay below). Set on
   * both; without it they fall back to BETTER_AUTH_SECRET, which works only if theirs match.
   */
  OAUTH_PROXY_SECRET?: string;
}

export const AUTH_BASE_PATH = "/api/auth";

const DAY = 60 * 60 * 24;
/** A session ends after 60 days without use. */
export const SESSION_EXPIRES_IN = 60 * DAY;
/** Use renews the session at most once a day. */
export const SESSION_UPDATE_AGE = DAY;

export class AuthNotConfiguredError extends Error {}

/**
 * Better Auth for this request. Throws AuthNotConfiguredError when a secret is missing, rather than letting Better
 * Auth fall back to its built-in default secret.
 */
export function createAuth(request: Request, env: AuthEnv) {
  const { BETTER_AUTH_SECRET: secret, GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret } = env;
  if (!secret || !clientId || !clientSecret) {
    throw new AuthNotConfiguredError("BETTER_AUTH_SECRET, GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must all be set");
  }
  const hostname = requestHostname(request);
  const local = isLoopbackHostname(hostname);
  return betterAuth({
    appName: "FixFinder",
    secret,
    baseURL: {
      allowedHosts: ALLOWED_HOSTS,
      // Set the protocol rather than leave it on "auto". With "auto", Better Auth picks secure cookies by NODE_ENV,
      // which a Worker doesn't have, so the live site would get cookies without Secure. Only localhost is plain http.
      protocol: local ? "http" : "https",
    },
    basePath: AUTH_BASE_PATH,
    // The D1 binding itself: Better Auth detects it and uses its Kysely D1 dialect, with batch() for atomic writes.
    database: env.DEMO_DB,
    socialProviders: {
      google: {
        clientId,
        clientSecret,
        // Always show Google's account picker, so a shared demo phone doesn't silently reuse the last account.
        prompt: "select_account",
      },
    },
    // The relay: Google accepts only a few callback addresses, so a preview sends Google's answer to the live site,
    // which passes it back to the preview, encrypted with OAUTH_PROXY_SECRET, to sign in there. On the live site the
    // relay only passes answers on, and its own sign-in is unchanged. Localhost and the previews registered with
    // Google sign in directly (signsInDirectly).
    plugins: signsInDirectly(hostname) ? [] : [oAuthProxy({ productionURL: LIVE_ORIGIN, secret: env.OAUTH_PROXY_SECRET || undefined })],
    session: {
      expiresIn: SESSION_EXPIRES_IN,
      updateAge: SESSION_UPDATE_AGE,
    },
    telemetry: { enabled: false },
  });
}

export type Auth = ReturnType<typeof createAuth>;

/**
 * The relay's last step, where a preview opens the answer the live site passed back and signs the user in. The live
 * site only passes answers on, so it refuses this step: otherwise someone could take the answer to their own sign-in,
 * point it at the live site, and get a visitor signed in to their account there. The step skips Better Auth's
 * state-cookie check, and the live site and previews share one database.
 */
function isRelayCompletionOnLive(request: Request): boolean {
  if (requestHostname(request) !== new URL(LIVE_ORIGIN).hostname) return false;
  const path = new URL(request.url).pathname;
  return path === `${AUTH_BASE_PATH}/oauth-proxy-callback` || new RegExp(`^${AUTH_BASE_PATH}/callback/[^/]+/oauth-proxy/?$`).test(path);
}

/** Answers every /api/auth/* request: Better Auth's own routes, plus the local-only test session. */
export async function handleAuthRequest(request: Request, env: AuthEnv): Promise<Response> {
  try {
    if (new URL(request.url).pathname === TEST_SESSION_PATH) {
      return await handleTestSession(request, env, createAuth);
    }
    if (!isAllowedHost(request)) {
      return Response.json({ error: "Sign-in isn't available on this host." }, { status: 404 });
    }
    if (isRelayCompletionOnLive(request)) {
      return Response.json({ error: "Not found." }, { status: 404 });
    }
    return await createAuth(request, env).handler(request);
  } catch (error) {
    if (error instanceof AuthNotConfiguredError) {
      console.error(`Sign-in is not configured: ${error.message}`);
      return Response.json({ error: "Sign-in is not configured on this server." }, { status: 503 });
    }
    throw error;
  }
}

/**
 * Set-Cookie values that clear Better Auth's sign-in cookies from the browser, for Delete account (worker/data/), whose
 * batch has already deleted the sessions. The same cookies Better Auth's own sign-out expires (deleteSessionCookie):
 * the session token, the session cache, and dont_remember. Names and attributes come from Better Auth, since the name
 * gains the __Secure- prefix on https, and a __Secure- cookie clears only with Secure and the same Path. Never throws:
 * with sign-in not configured there is no cookie to clear.
 */
export async function signOutCookies(request: Request, env: AuthEnv): Promise<string[]> {
  if (!isAllowedHost(request)) return [];
  try {
    const { authCookies } = await createAuth(request, env).$context;
    return [authCookies.sessionToken, authCookies.sessionData, authCookies.dontRememberToken].map(({ name, attributes }) =>
      [
        `${name}=`,
        `Path=${attributes.path ?? "/"}`,
        "Max-Age=0",
        "HttpOnly",
        `SameSite=${attributes.sameSite ?? "Lax"}`,
        ...(attributes.secure ? ["Secure"] : []),
      ].join("; "),
    );
  } catch (error) {
    if (!(error instanceof AuthNotConfiguredError)) console.error("Building the sign-out cookies failed", error);
    return [];
  }
}

/**
 * Who is signed in, from the session cookie: their user id and name, or null. Never throws: a missing secret, an
 * unknown host, or a bad cookie all mean nobody is signed in.
 *
 * It doesn't renew the session. A renewal has to send the browser a new cookie, and the data routes' responses don't
 * carry one, so the app's call to /api/auth/get-session does the renewing.
 */
export async function currentUser(request: Request, env: AuthEnv): Promise<{ id: string; name: string } | null> {
  if (!isAllowedHost(request)) return null;
  try {
    const headers = new Headers(request.headers);
    // Better Auth works out its base URL from the Host header and ignores headers without one.
    if (!headers.has("host")) headers.set("host", new URL(request.url).host);
    const session = await createAuth(request, env).api.getSession({ headers, query: { disableRefresh: true } });
    if (!session) return null;
    return { id: session.user.id, name: session.user.name };
  } catch (error) {
    if (!(error instanceof AuthNotConfiguredError)) console.error("Reading the session failed", error);
    return null;
  }
}
