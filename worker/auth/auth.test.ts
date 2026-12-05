// @vitest-environment node
// Sign-in on the Worker (issue #74) against a real local D1 with the migrations-demo/ schema (see data/test-db.ts).
// Placeholder secrets only: nothing here reaches Google.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyTestDb, startTestDb } from "../data/test-db.ts";
import { isAllowedHost } from "./hosts.ts";
import { currentUser, handleAuthRequest, type AuthEnv } from "./index.ts";
import { TEST_SESSION_VAR_VALUE, testSessionRefusal } from "./test-session.ts";

let db: D1Database;
let dispose: () => Promise<void>;

beforeAll(async () => {
  ({ db, dispose } = await startTestDb());
}, 30_000);

afterAll(async () => {
  await dispose?.();
});

const LOCAL = "localhost:5173";
const LIVE = "fixfinder.alexhagemeister.workers.dev";
const PREVIEW = "issue-74-shared-demo-data-fixfinder.alexhagemeister.workers.dev";
/** A preview whose callback isn't registered with Google, so it signs in through the live site. */
const NEW_PREVIEW = "issue-99-something-new-fixfinder.alexhagemeister.workers.dev";

const SECRETS = {
  BETTER_AUTH_SECRET: "test-secret-that-is-long-enough-for-better-auth",
  GOOGLE_CLIENT_ID: "test-client-id.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "test-client-secret",
};

function env(extra: Partial<AuthEnv> = {}): AuthEnv {
  return { DEMO_DB: db, ...SECRETS, ...extra };
}

const devEnv = () => env({ FIXFINDER_TEST_SESSION: TEST_SESSION_VAR_VALUE });

/** A request as `wrangler dev` delivers one from this machine: the URL follows the Host header, from a loopback address. */
function localRequest(path: string, headers: Record<string, string> = {}, host = LOCAL): Request {
  return new Request(`http://${host}${path}`, { headers: { host, "cf-connecting-ip": "127.0.0.1", ...headers } });
}

beforeEach(async () => {
  await emptyTestDb(db);
  await db.batch(
    [
      ["seed-sam", "Sam Park", "seed-sam@example.com"],
      ["seed-maya", "Maya Rodriguez", "seed-maya@example.com"],
      ["u-real", "Real Person", "real.person@example.com"],
    ].map(([id, name, email]) =>
      db
        .prepare('INSERT INTO "user" (id, name, email, emailVerified, image, createdAt, updatedAt) VALUES (?, ?, ?, 0, NULL, ?, ?)')
        .bind(id, name, email, "2026-11-01T00:00:00.000Z", "2026-11-01T00:00:00.000Z"),
    ),
  );
});

/** The session cookie from a Set-Cookie header, ready to send back as a Cookie header. */
function cookieFrom(response: Response): string {
  const setCookie = response.headers.get("set-cookie") ?? "";
  return setCookie.split(";")[0];
}

describe("the test session's gate", () => {
  it("opens for a request from this machine to localhost with the var set", () => {
    expect(testSessionRefusal(localRequest("/api/auth/test-session"), devEnv())).toBeNull();
    expect(testSessionRefusal(localRequest("/api/auth/test-session", {}, "127.0.0.1:8787"), devEnv())).toBeNull();
    expect(testSessionRefusal(localRequest("/api/auth/test-session", { "sec-fetch-site": "none" }), devEnv())).toBeNull();
    expect(testSessionRefusal(localRequest("/api/auth/test-session", { "sec-fetch-site": "same-origin" }), devEnv())).toBeNull();
  });

  it("stays closed without the var, or with any other value", () => {
    expect(testSessionRefusal(localRequest("/api/auth/test-session"), env())).not.toBeNull();
    expect(testSessionRefusal(localRequest("/api/auth/test-session"), env({ FIXFINDER_TEST_SESSION: "1" }))).not.toBeNull();
    expect(testSessionRefusal(localRequest("/api/auth/test-session"), env({ FIXFINDER_TEST_SESSION: "" }))).not.toBeNull();
  });

  it("stays closed on the live site, previews, and look-alike hosts", () => {
    for (const host of [LIVE, PREVIEW, "localhost.evil.com", "evil.com", "127.0.0.1.nip.io", "localhost.:5173"]) {
      expect(testSessionRefusal(localRequest("/api/auth/test-session", {}, host), devEnv()), host).not.toBeNull();
    }
  });

  it("stays closed when the Host header and the URL disagree, or the Host header is missing", () => {
    const mixed = new Request(`https://${LIVE}/api/auth/test-session`, { headers: { host: LOCAL, "cf-connecting-ip": "127.0.0.1" } });
    expect(testSessionRefusal(mixed, devEnv())).not.toBeNull();
    const spoofed = new Request(`http://${LOCAL}/api/auth/test-session`, { headers: { host: LIVE, "cf-connecting-ip": "127.0.0.1" } });
    expect(testSessionRefusal(spoofed, devEnv())).not.toBeNull();
    const noHost = new Request(`http://${LOCAL}/api/auth/test-session`, { headers: { "cf-connecting-ip": "127.0.0.1" } });
    expect(testSessionRefusal(noHost, devEnv())).not.toBeNull();
  });

  it("stays closed on Cloudflare's edge", () => {
    expect(testSessionRefusal(localRequest("/api/auth/test-session", { "cf-ray": "8f1e2d3c4b5a6978-SJC" }), devEnv())).not.toBeNull();
    expect(testSessionRefusal(localRequest("/api/auth/test-session", { "cf-connecting-ip": "203.0.113.7" }), devEnv())).not.toBeNull();
    const noAddress = new Request(`http://${LOCAL}/api/auth/test-session`, { headers: { host: LOCAL } });
    expect(testSessionRefusal(noAddress, devEnv())).not.toBeNull();
  });

  it("stays closed for a browser request from another site", () => {
    expect(testSessionRefusal(localRequest("/api/auth/test-session", { "sec-fetch-site": "cross-site" }), devEnv())).not.toBeNull();
    expect(testSessionRefusal(localRequest("/api/auth/test-session", { "sec-fetch-site": "same-site" }), devEnv())).not.toBeNull();
  });
});

describe("GET /api/auth/test-session", () => {
  it("signs in as seed-sam by default, with a real session currentUser reads back", async () => {
    const response = await handleAuthRequest(localRequest("/api/auth/test-session"), devEnv());
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/");
    const setCookie = response.headers.get("set-cookie") ?? "";
    expect(setCookie).toMatch(/^better-auth\.session_token=/);
    expect(setCookie).toContain("HttpOnly");

    const user = await currentUser(localRequest("/api/data/me", { cookie: cookieFrom(response) }), env());
    expect(user).toEqual({ id: "seed-sam", name: "Sam Park" });

    const sessions = await db.prepare('SELECT "userId" FROM "session"').all<{ userId: string }>();
    expect(sessions.results).toEqual([{ userId: "seed-sam" }]);
  });

  it("signs in as another seeded user and redirects to a path on this site", async () => {
    const response = await handleAuthRequest(localRequest("/api/auth/test-session?user=seed-maya&redirect=/my-reports"), devEnv());
    expect(response.headers.get("location")).toBe("/my-reports");
    expect(await currentUser(localRequest("/", { cookie: cookieFrom(response) }), env())).toEqual({ id: "seed-maya", name: "Maya Rodriguez" });
  });

  it("never redirects off the site", async () => {
    for (const redirect of ["//evil.com", "https://evil.com", "/\\evil.com", "evil.com"]) {
      const response = await handleAuthRequest(localRequest(`/api/auth/test-session?redirect=${encodeURIComponent(redirect)}`), devEnv());
      expect(response.headers.get("location"), redirect).toBe("/");
    }
  });

  it("refuses users that aren't seeded, and seeded ids that don't exist, without creating anyone", async () => {
    const real = await handleAuthRequest(localRequest("/api/auth/test-session?user=u-real"), devEnv());
    expect(real.status).toBe(400);
    expect(real.headers.get("set-cookie")).toBeNull();
    const missing = await handleAuthRequest(localRequest("/api/auth/test-session?user=seed-nobody"), devEnv());
    expect(missing.status).toBe(404);
    const users = await db.prepare('SELECT COUNT(*) AS n FROM "user"').first<{ n: number }>();
    expect(users?.n).toBe(3);
    const sessions = await db.prepare('SELECT COUNT(*) AS n FROM "session"').first<{ n: number }>();
    expect(sessions?.n).toBe(0);
  });

  it("answers 404 and opens no session on the live site and previews, even with the var set", async () => {
    for (const host of [LIVE, PREVIEW]) {
      const request = new Request(`https://${host}/api/auth/test-session`, {
        headers: { host, "cf-connecting-ip": "203.0.113.7", "cf-ray": "8f1e2d3c4b5a6978-SJC" },
      });
      const response = await handleAuthRequest(request, devEnv());
      expect(response.status, host).toBe(404);
      expect(response.headers.get("set-cookie")).toBeNull();
    }
    const sessions = await db.prepare('SELECT COUNT(*) AS n FROM "session"').first<{ n: number }>();
    expect(sessions?.n).toBe(0);
  });

  it("answers 404 locally when the var isn't set", async () => {
    const response = await handleAuthRequest(localRequest("/api/auth/test-session"), env());
    expect(response.status).toBe(404);
  });
});

describe("currentUser", () => {
  async function signIn(): Promise<string> {
    return cookieFrom(await handleAuthRequest(localRequest("/api/auth/test-session"), devEnv()));
  }

  it("is null with no cookie, or a tampered one", async () => {
    expect(await currentUser(localRequest("/api/data/me"), env())).toBeNull();
    const cookie = await signIn();
    const tampered = cookie.replace(/=(.)/, (_, c: string) => `=${c === "a" ? "b" : "a"}`);
    expect(await currentUser(localRequest("/api/data/me", { cookie: tampered }), env())).toBeNull();
  });

  it("works from the URL when the request has no Host header", async () => {
    const cookie = await signIn();
    const request = new Request(`http://${LOCAL}/api/data/me`, { headers: { cookie } });
    expect(await currentUser(request, env())).toEqual({ id: "seed-sam", name: "Sam Park" });
  });

  it("is null, without throwing, when a secret is missing or the host isn't allowed", async () => {
    const cookie = await signIn();
    expect(await currentUser(localRequest("/api/data/me", { cookie }), env({ BETTER_AUTH_SECRET: undefined }))).toBeNull();
    expect(await currentUser(localRequest("/api/data/me", { cookie }, "evil.example.com"), env())).toBeNull();
  });

  it("is null once the session is signed out", async () => {
    const cookie = await signIn();
    const signOut = await handleAuthRequest(
      new Request(`http://${LOCAL}/api/auth/sign-out`, {
        method: "POST",
        headers: { host: LOCAL, origin: `http://${LOCAL}`, cookie, "content-type": "application/json" },
        body: "{}",
      }),
      env(),
    );
    expect(signOut.status).toBe(200);
    expect(await currentUser(localRequest("/api/data/me", { cookie }), env())).toBeNull();
  });
});

describe("Better Auth's routes", () => {
  async function socialSignIn(host: string, protocol: "http" | "https") {
    const response = await handleAuthRequest(
      new Request(`${protocol}://${host}/api/auth/sign-in/social`, {
        method: "POST",
        headers: { host, origin: `${protocol}://${host}`, "content-type": "application/json" },
        body: JSON.stringify({ provider: "google", callbackURL: "/" }),
      }),
      env(),
    );
    expect(response.status).toBe(200);
    const { url } = (await response.json()) as { url: string };
    return { url: new URL(url), setCookie: response.headers.get("set-cookie") ?? "" };
  }

  it("sends a localhost sign-in to Google with the localhost callback and the account picker", async () => {
    const { url, setCookie } = await socialSignIn(LOCAL, "http");
    expect(url.origin).toBe("https://accounts.google.com");
    expect(url.searchParams.get("redirect_uri")).toBe("http://localhost:5173/api/auth/callback/google");
    expect(url.searchParams.get("prompt")).toBe("select_account");
    expect(setCookie).not.toContain("Secure");
  });

  it("uses https and Secure cookies on the live site and previews, even for a request that arrived over http", async () => {
    for (const host of [LIVE, PREVIEW, NEW_PREVIEW]) {
      const { url, setCookie } = await socialSignIn(host, "http");
      // A registered preview gets its own callback; any other preview gets the live site's (the relay).
      expect(url.searchParams.get("redirect_uri")).toBe(`https://${host === NEW_PREVIEW ? LIVE : host}/api/auth/callback/google`);
      expect(setCookie).toContain("__Secure-better-auth.");
      expect(setCookie).toContain("Secure");
    }
  });

  it("answers 404 on a host outside the allowed list", async () => {
    const response = await handleAuthRequest(
      new Request("https://evil.example.com/api/auth/ok", { headers: { host: "evil.example.com" } }),
      env(),
    );
    expect(response.status).toBe(404);
  });

  it("answers 503 when a secret is missing, rather than signing with a default secret", async () => {
    const response = await handleAuthRequest(localRequest("/api/auth/ok"), env({ GOOGLE_CLIENT_SECRET: undefined }));
    expect(response.status).toBe(503);
  });
});

describe("Signing in on a preview through the live site (the relay)", () => {
  const RELAY_ENV = () => env({ OAUTH_PROXY_SECRET: "test-relay-secret-shared-by-live-and-previews" });
  /** An unsigned id token: the Google provider only decodes the one Google's token endpoint returns. */
  const idToken = (claims: Record<string, unknown>) =>
    ["{\"alg\":\"none\"}", JSON.stringify(claims)].map((part) => Buffer.from(part).toString("base64url")).join(".") + ".";

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("signs the user in on the preview, and creates no session on the live site", async () => {
    // Google's token endpoint, as the live site calls it with the code.
    const tokenCalls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      tokenCalls.push(String(init?.body ?? ""));
      expect(String(input instanceof Request ? input.url : input)).toBe("https://oauth2.googleapis.com/token");
      return Response.json({
        access_token: "test-access-token",
        token_type: "Bearer",
        expires_in: 3600,
        id_token: idToken({ sub: "google-123", email: "new.person@example.com", email_verified: true, name: "New Person" }),
      });
    }));

    // 1. Sign-in starts on the preview.
    const start = await handleAuthRequest(
      new Request(`https://${NEW_PREVIEW}/api/auth/sign-in/social`, {
        method: "POST",
        headers: { host: NEW_PREVIEW, origin: `https://${NEW_PREVIEW}`, "content-type": "application/json" },
        body: JSON.stringify({ provider: "google", callbackURL: "/sent?signed-in=1" }),
      }),
      RELAY_ENV(),
    );
    const google = new URL(((await start.json()) as { url: string }).url);
    expect(google.searchParams.get("redirect_uri")).toBe(`https://${LIVE}/api/auth/callback/google`);

    // 2. Google answers at the live site, which passes the answer back to the preview without signing anyone in.
    const atLive = await handleAuthRequest(
      new Request(`https://${LIVE}/api/auth/callback/google?code=test-code&state=${encodeURIComponent(google.searchParams.get("state")!)}`, {
        headers: { host: LIVE },
      }),
      RELAY_ENV(),
    );
    expect(atLive.status).toBe(302);
    const back = new URL(atLive.headers.get("location")!);
    expect(back.origin).toBe(`https://${NEW_PREVIEW}`);
    expect(back.pathname).toBe("/api/auth/callback/google/oauth-proxy");
    expect(atLive.headers.get("set-cookie") ?? "").not.toContain("session_token");
    expect(tokenCalls[0]).toContain(encodeURIComponent(`https://${LIVE}/api/auth/callback/google`));

    // 3. The preview opens the answer, signs the user in there, and lands where sign-in started.
    const atPreview = await handleAuthRequest(
      new Request(back, { headers: { host: NEW_PREVIEW, cookie: start.headers.get("set-cookie")?.split(";")[0] ?? "" } }),
      RELAY_ENV(),
    );
    expect(atPreview.status).toBe(302);
    expect(atPreview.headers.get("location")).toBe("/sent?signed-in=1");
    const cookie = /__Secure-better-auth\.session_token=[^;]+/.exec(atPreview.headers.get("set-cookie") ?? "")![0];
    const previewRequest = new Request(`https://${NEW_PREVIEW}/api/data/me`, { headers: { host: NEW_PREVIEW, cookie } });
    expect(await currentUser(previewRequest, RELAY_ENV())).toMatchObject({ name: "New Person" });
  });

  it("refuses the last step on the live site, so a relayed answer can't sign a visitor in there", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({
      access_token: "t", token_type: "Bearer", expires_in: 3600,
      id_token: idToken({ sub: "attacker-1", email: "attacker@example.com", email_verified: true, name: "Attacker" }),
    })));
    const start = await handleAuthRequest(
      new Request(`https://${NEW_PREVIEW}/api/auth/sign-in/social`, {
        method: "POST",
        headers: { host: NEW_PREVIEW, origin: `https://${NEW_PREVIEW}`, "content-type": "application/json" },
        body: JSON.stringify({ provider: "google", callbackURL: "/" }),
      }),
      RELAY_ENV(),
    );
    const state = new URL(((await start.json()) as { url: string }).url).searchParams.get("state")!;
    const atLive = await handleAuthRequest(
      new Request(`https://${LIVE}/api/auth/callback/google?code=c&state=${encodeURIComponent(state)}`, { headers: { host: LIVE } }),
      RELAY_ENV(),
    );
    const back = new URL(atLive.headers.get("location")!);
    // The attacker points the answer meant for the preview at the live site instead, on either path the relay serves.
    for (const path of [back.pathname, "/api/auth/oauth-proxy-callback"]) {
      const replay = await handleAuthRequest(
        new Request(new URL(path + back.search, `https://${LIVE}`), { headers: { host: LIVE } }),
        RELAY_ENV(),
      );
      expect(replay.status).toBe(404);
      expect(replay.headers.get("set-cookie") ?? "").not.toContain("session_token");
    }
  });

  it("refuses an answer sealed with another secret", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({
      access_token: "t", token_type: "Bearer", expires_in: 3600,
      id_token: idToken({ sub: "google-9", email: "x@example.com", email_verified: true, name: "X" }),
    })));
    const start = await handleAuthRequest(
      new Request(`https://${NEW_PREVIEW}/api/auth/sign-in/social`, {
        method: "POST",
        headers: { host: NEW_PREVIEW, origin: `https://${NEW_PREVIEW}`, "content-type": "application/json" },
        body: JSON.stringify({ provider: "google", callbackURL: "/" }),
      }),
      RELAY_ENV(),
    );
    const state = new URL(((await start.json()) as { url: string }).url).searchParams.get("state")!;
    const atLive = await handleAuthRequest(
      new Request(`https://${LIVE}/api/auth/callback/google?code=c&state=${encodeURIComponent(state)}`, { headers: { host: LIVE } }),
      env({ OAUTH_PROXY_SECRET: "a-different-secret-on-the-live-site" }),
    );
    // The live site can't open the preview's state, so nothing goes back to the preview.
    expect(atLive.headers.get("location") ?? "").not.toContain(NEW_PREVIEW);
  });
});

describe("isAllowedHost", () => {
  const allowed = (host: string) => isAllowedHost(new Request(`https://${host}/api/auth/ok`, { headers: { host } }));

  it("allows live, branch previews, and localhost on any port", () => {
    expect(allowed(LIVE)).toBe(true);
    expect(allowed(PREVIEW)).toBe(true);
    expect(allowed("localhost:5173")).toBe(true);
    expect(allowed("localhost:8787")).toBe(true);
  });

  it("refuses everything else", () => {
    for (const host of ["evil.com", `${LIVE}.evil.com`, `-${LIVE}`, `a.b-${LIVE}`, "evilfixfinder.alexhagemeister.workers.dev", "localhost.evil.com:5173", "127.0.0.1:5173"]) {
      expect(allowed(host), host).toBe(false);
    }
  });
});
