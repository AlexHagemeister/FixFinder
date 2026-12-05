// Sign-in with Google and sign-out, through better-auth on the Worker at /api/auth (same origin, issue #74). Plain
// fetch: the app needs a few calls, and the Worker sets the session cookie itself.

import { goTo } from "./go-to.ts";

/** The query the app adds to the path Google returns to, so app start knows this load is the way back from sign-in. */
export const SIGN_IN_RETURN_PARAM = "signed-in";

/** The path Google sends the user back to: `path` (no hash; a hash doesn't survive the trip) with the return marker. */
export function returnPath(path: string): string {
  const [withoutHash] = path.split("#");
  const url = new URL(withoutHash || "/", "https://fixfinder.invalid");
  url.searchParams.set(SIGN_IN_RETURN_PARAM, "1");
  return `${url.pathname}${url.search}`;
}

/**
 * Starts Google sign-in and leaves for Google. Resolves false, without leaving, when the Worker didn't hand back a
 * Google address (offline, or sign-in isn't on this Worker), so the screen can say so.
 */
export async function startGoogleSignIn(callbackURL: string): Promise<boolean> {
  try {
    const response = await fetch("/api/auth/sign-in/social", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ provider: "google", callbackURL, errorCallbackURL: callbackURL }),
    });
    if (!response.ok) return false;
    const answer = (await response.json()) as { url?: unknown };
    if (typeof answer.url !== "string" || !answer.url) return false;
    goTo(answer.url);
    return true;
  } catch {
    return false;
  }
}

/**
 * Asks better-auth for the session, which renews its cookie: the /api/data routes read the session but can't renew it.
 * Called when the app opens and when it comes back into focus. The answer isn't used; who is signed in comes from
 * /api/data/me with the rest of the data.
 */
export async function renewSession(): Promise<void> {
  try {
    await fetch("/api/auth/get-session", { headers: { Accept: "application/json" }, credentials: "same-origin" });
  } catch {
    // Offline, or no sign-in on this Worker. Nothing to renew.
  }
}

/**
 * Whether this phone still has a session: true or false, or null when the Worker can't be asked. Delete account uses it
 * when its own answer didn't arrive, since the deletion may have gone through anyway.
 */
export async function stillSignedIn(): Promise<boolean | null> {
  try {
    const response = await fetch("/api/auth/get-session", { headers: { Accept: "application/json" }, credentials: "same-origin" });
    if (!response.ok) return null;
    return (await response.json()) !== null;
  } catch {
    return null;
  }
}

/** Signs out. Resolves whether the Worker ended the session. */
export async function signOut(): Promise<boolean> {
  try {
    const response = await fetch("/api/auth/sign-out", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      credentials: "same-origin",
      body: "{}",
    });
    return response.ok;
  } catch {
    return false;
  }
}
