import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { wholeText } from "../test/text.ts";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CampaignDetail, FeedItem, ProblemUpdate } from "../data/types.ts";
import { routes } from "../routes.tsx";
import { goTo } from "./go-to.ts";
import { clearPendingSignIn, loadPendingSignIn, savePendingSignIn, type PendingSignIn } from "./pending-sign-in.ts";

// Sign-in in the app (issue #74), against a stand-in Worker. Nothing here reaches a real Worker or Google: fetch is
// stubbed, leaving for Google is goTo (mocked), and the record kept across the round trip is the mocked store.

vi.mock("./pending-sign-in.ts", () => ({
  PENDING_SIGN_IN_MAX_AGE_MS: 900_000,
  savePendingSignIn: vi.fn(async () => true),
  loadPendingSignIn: vi.fn(async () => null),
  clearPendingSignIn: vi.fn(async () => undefined),
}));

vi.mock("./go-to.ts", () => ({ goTo: vi.fn() }));

const FOUNTAIN: FeedItem = {
  kind: "Campaign", id: "fountain", title: "A fountain at the park", location: "Live Oak Park", photoUrl: null,
  photoCount: 0, reportCount: 0, joinedCount: 8, joinedByYou: false, yourReport: false, latestUpdate: null,
  distanceMiles: null, createdAt: "2026-11-21T20:00:00Z",
};
const BENCH: FeedItem = {
  kind: "Problem", id: "bench", title: "Broken bench", location: "Cedar & Oxford", photoUrl: "/api/data/photos/bench-photo",
  photoCount: 1, reportCount: 1, joinedCount: null, joinedByYou: false, yourReport: false, latestUpdate: null,
  distanceMiles: null, createdAt: "2026-11-20T20:00:00Z",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

let signedIn: boolean;
let joined: boolean;

beforeEach(() => {
  signedIn = false;
  joined = false;
  vi.mocked(fetch).mockImplementation(async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    if (url === "/api/auth/get-session") return json(null);
    if (url === "/api/auth/sign-in/social") return json({ url: "https://accounts.google.com/o/oauth2/auth?x=1", redirect: true });
    if (url === "/api/auth/sign-out") return json({ success: true });
    if (url === "/api/data/feed") {
      return json({ items: [{ ...FOUNTAIN, joinedCount: joined ? 9 : 8, joinedByYou: joined }, BENCH], stillThere: null });
    }
    if (url === "/api/data/me") {
      return signedIn
        ? json({ user: { id: "u1", name: "Sam P." }, reports: [], items: joined ? [{ ...FOUNTAIN, joinedCount: 9, joinedByYou: true }] : [] })
        : json({ error: "sign-in-required" }, 401);
    }
    if (url === "/api/data/joins" && method === "POST") {
      if (!signedIn) return json({ error: "sign-in-required" }, 401);
      joined = true;
      return json({ joinedCount: 9 });
    }
    if (url === "/api/data/campaigns/fountain") {
      const detail: CampaignDetail = {
        item: { ...FOUNTAIN, kind: "Campaign", joinedCount: joined ? 9 : 8, joinedByYou: joined },
        comments: [{ id: "c1", campaignId: "fountain", posterName: "Maya R.", yours: false, text: "We need water here.", createdAt: "2026-11-22T20:00:00Z" }],
      };
      return json(detail);
    }
    if (url === "/api/data/problems/bench/updates" && method === "POST") return json({ error: "rate-limited" }, 429);
    if (url === "/api/data/problems/bench") {
      return json({ item: BENCH, locationDetail: null, reports: [], updates: [] as ProblemUpdate[] });
    }
    if (url === "/api/data/photos" && method === "POST") return json({ photoId: "p1", url: "/api/data/photos/p1" });
    if (url === "/api/data/reports" && method === "POST") return json({ report: {} });
    return json({ error: "not-found" }, 404);
  });
});

afterEach(() => {
  localStorage.clear();
  vi.mocked(savePendingSignIn).mockClear();
  vi.mocked(loadPendingSignIn).mockReset().mockResolvedValue(null);
  vi.mocked(clearPendingSignIn).mockClear();
  vi.mocked(goTo).mockClear();
});

async function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

const calls = (url: string, method = "POST") =>
  vi.mocked(fetch).mock.calls.filter(([input, init]) => String(input) === url && (init?.method ?? "GET") === method);

describe("Sign-in prompts", () => {
  it("renews the session cookie when the app opens", async () => {
    await renderAt("/");
    await waitFor(() => expect(calls("/api/auth/get-session", "GET").length).toBeGreaterThan(0));
  });

  it("keeps the join on the phone, then leaves for Google with a way back to Near you", async () => {
    await renderAt("/");
    const nearby = within(await screen.findByRole("region", { name: "Near you" }));
    fireEvent.click(await nearby.findByRole("button", { name: "Join campaign: A fountain at the park" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Sign in to join the campaign" })).getByRole("button", { name: "Sign in with Google" }));

    await waitFor(() => expect(goTo).toHaveBeenCalledWith("https://accounts.google.com/o/oauth2/auth?x=1"));
    expect(savePendingSignIn).toHaveBeenCalledWith({ action: { route: "join", body: { kind: "Campaign", id: "fountain" } }, after: "/#near-you" });
    const body = JSON.parse(String(calls("/api/auth/sign-in/social")[0]![1]!.body)) as Record<string, string>;
    expect(body).toMatchObject({ provider: "google", callbackURL: "/?signed-in=1" });
    expect(calls("/api/data/joins")).toHaveLength(0);
  });

  it("says so in the prompt when Google sign-in can't be opened, and keeps nothing", async () => {
    vi.mocked(savePendingSignIn).mockResolvedValueOnce(false);
    await renderAt("/");
    const nearby = within(await screen.findByRole("region", { name: "Near you" }));
    fireEvent.click(await nearby.findByRole("button", { name: "Start a rabble: Broken bench" }));
    const prompt = within(screen.getByRole("dialog", { name: "Sign in to start a rabble" }));
    fireEvent.click(prompt.getByRole("button", { name: "Sign in with Google" }));
    expect(await prompt.findByText(/couldn’t open Google sign-in/)).toBeInTheDocument();
    expect(goTo).not.toHaveBeenCalled();
  });

  it("works again when the browser brings the page back from Google with Back", async () => {
    await renderAt("/");
    const nearby = within(await screen.findByRole("region", { name: "Near you" }));
    fireEvent.click(await nearby.findByRole("button", { name: "Join campaign: A fountain at the park" }));
    const prompt = within(screen.getByRole("dialog", { name: "Sign in to join the campaign" }));
    fireEvent.click(prompt.getByRole("button", { name: "Sign in with Google" }));
    await waitFor(() => expect(goTo).toHaveBeenCalled());
    expect(prompt.getByRole("button", { name: "Opening Google…" })).toBeDisabled();

    const restored = new Event("pageshow") as PageTransitionEvent;
    Object.defineProperty(restored, "persisted", { value: true });
    window.dispatchEvent(restored);
    expect(await prompt.findByRole("button", { name: "Sign in with Google" })).toBeEnabled();
    fireEvent.click(prompt.getByRole("button", { name: "Not now" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(clearPendingSignIn).toHaveBeenCalled();
  });

  it("completes the join after Google and lands back in Near you", async () => {
    signedIn = true;
    const record: PendingSignIn = { action: { route: "join", body: { kind: "Campaign", id: "fountain" } }, after: "/#near-you", savedAt: Date.now() };
    vi.mocked(loadPendingSignIn).mockResolvedValue(record);
    const router = await renderAt("/?signed-in=1");

    await waitFor(() => expect(calls("/api/data/joins")).toHaveLength(1));
    expect(await screen.findByText("You joined the campaign")).toBeInTheDocument();
    expect(router.state.location.search).toBe("");
    expect(router.state.location.hash).toBe("#near-you");
    const nearby = within(screen.getByRole("region", { name: "Near you" }));
    expect(await nearby.findByText(wholeText("9 joined"))).toBeInTheDocument();
  });

  it("sends nothing when the user came back from Google without signing in", async () => {
    vi.mocked(loadPendingSignIn).mockResolvedValue({ action: { route: "join", body: { kind: "Campaign", id: "fountain" } }, after: "/", savedAt: Date.now() });
    await renderAt("/?signed-in=1");
    await screen.findByRole("region", { name: "Near you" });
    await waitFor(() => expect(clearPendingSignIn).toHaveBeenCalled());
    expect(calls("/api/data/joins")).toHaveLength(0);
  });

  it("drops a record left behind when the load isn't a return from Google", async () => {
    await renderAt("/");
    await waitFor(() => expect(clearPendingSignIn).toHaveBeenCalled());
    expect(loadPendingSignIn).not.toHaveBeenCalled();
  });

  it("saves the report on Sent after Google, from what was kept on the phone", async () => {
    signedIn = true;
    vi.stubGlobal("URL", class extends URL {
      static createObjectURL = vi.fn(() => "blob:report-photo");
      static revokeObjectURL = vi.fn();
    });
    vi.mocked(loadPendingSignIn).mockResolvedValue({
      action: {
        route: "recordReport",
        body: { id: "rep-1", description: "Pothole", location: "Cedar St", responsibleParty: "Berkeley Public Works", source: { name: "x", url: "https://x" }, reportText: "Pothole at Cedar St.", usesRabblePhoto: false },
        photo: new Blob(["jpeg"], { type: "image/jpeg" }),
      },
      after: "/sent",
      savedAt: Date.now(),
      sent: { responsibleParty: "Berkeley Public Works", viaForm: true, placeholder: false, testMode: null, description: "Pothole", location: "Cedar St", rabble: false },
    });
    const router = await renderAt("/sent?signed-in=1");

    expect(await screen.findByRole("heading", { name: "Sent to Berkeley Public Works" })).toBeInTheDocument();
    // Back from Google the big check is simply there: the send was celebrated before sign-in.
    const mark = document.querySelector(".ui-bigmark");
    expect(mark).toHaveClass("is-ok");
    expect(mark).not.toHaveClass("is-fresh");
    const saved = within(screen.getByRole("region", { name: "Saved report" }));
    expect(saved.queryByText("Added to My activity")).not.toBeInTheDocument();
    expect(document.querySelector(".ui-section-head .ui-resolved-check")).toBeNull();
    await waitFor(() => expect(calls("/api/data/reports")).toHaveLength(1));
    expect(JSON.parse(String(calls("/api/data/reports")[0]![1]!.body))).toMatchObject({ id: "rep-1", photoId: "p1" });
    expect(await screen.findByText("Added to My activity")).toBeInTheDocument();
    // The save landed while Sent showed, so the small check by its heading draws itself on.
    expect(document.querySelector(".ui-section-head .ui-resolved-check")).toHaveClass("is-fresh");

    // Done still opens Home at once (Home's own test covers the card rising in).
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  });
});

describe("Visible feedback", () => {
  it("says why a problem update wasn't saved when the Worker rate-limits it", async () => {
    await renderAt("/problem/bench");
    const status = within(await screen.findByRole("region", { name: "Report status" }));
    fireEvent.click(status.getByRole("button", { name: "Add update" }));
    const editor = within(screen.getByRole("dialog", { name: "Add update" }));
    fireEvent.click(editor.getByRole("button", { name: "Still there" }));
    fireEvent.click(editor.getByRole("button", { name: "Submit update" }));
    // Problem updates need no sign-in.
    expect(screen.queryByRole("dialog", { name: /Sign in/ })).not.toBeInTheDocument();
    // In Report status, beside the Add update it came from, so it is on screen when it arrives.
    expect(await status.findByText("Your update wasn’t saved. Too many in a short time. Try again in a few minutes.")).toBeInTheDocument();
  });
});

describe("Names, My activity, and Settings", () => {
  it("shows the Worker's name on a campaign comment", async () => {
    await renderAt("/campaign/fountain");
    const comments = within(await screen.findByRole("region", { name: "Comments" }));
    expect(await comments.findByText("Maya R.")).toBeInTheDocument();
  });

  it("signed out, My activity invites sign-in and lists nothing", async () => {
    await renderAt("/reports");
    await waitFor(() => expect(calls("/api/data/me", "GET").length).toBeGreaterThan(0));
    expect(await screen.findByText("Sign in to see your activity")).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: /reports/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sign in with Google" }));
    await waitFor(() => expect(goTo).toHaveBeenCalled());
    expect(JSON.parse(String(calls("/api/auth/sign-in/social")[0]![1]!.body))).toMatchObject({ callbackURL: "/reports" });
  });

  it("signed in, My activity shows the user's own, with no Sample chip", async () => {
    signedIn = true;
    joined = true;
    await renderAt("/reports");
    const list = await screen.findByRole("list", { name: "Your activity" });
    expect(await within(list).findByText("A fountain at the park")).toBeInTheDocument();
    expect(screen.queryByText("Sample")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sign in with Google" })).not.toBeInTheDocument();
  });

  it("signed in with no reports, Home says so instead of a lone See all card", async () => {
    signedIn = true;
    await renderAt("/");
    const latest = within(await screen.findByRole("region", { name: "Your latest reports" }));
    expect(await latest.findByText("No reports yet")).toBeInTheDocument();
    expect(latest.getByText("Tap the camera to report something broken.")).toBeInTheDocument();
    expect(latest.queryByText("See all your reports")).not.toBeInTheDocument();
  });

  it("signed in, Settings shows the account's name and signs out", async () => {
    signedIn = true;
    await renderAt("/settings");
    expect(await screen.findByText("Sam P.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(goTo).toHaveBeenCalledWith("/settings"));
    expect(calls("/api/auth/sign-out")).toHaveLength(1);
  });
});
