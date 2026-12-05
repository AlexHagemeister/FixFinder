import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FeedItem, ProblemDetail, ProblemUpdate } from "../data/types.ts";
import { routes } from "../routes.tsx";

// The session in live mode: a stand-in Worker answers the /api/data/* routes. The screen tests run in samples mode,
// since nothing answers there, so this is what checks that the Worker's data reaches the screens and actions reach it.

const BENCH: FeedItem = {
  kind: "Rabble", id: "bench", title: "Broken bench", location: "Cedar & Oxford", photoUrl: "/api/data/photos/bench-photo",
  photoCount: 1, reportCount: 1, joinedCount: 3, joinedByYou: false, yourReport: false, latestUpdate: null,
  distanceMiles: null, createdAt: "2026-11-20T20:00:00Z",
};
const FOUNTAIN: FeedItem = {
  kind: "Campaign", id: "fountain", title: "A fountain at the park", location: "Live Oak Park", photoUrl: null,
  photoCount: 0, reportCount: 0, joinedCount: 8, joinedByYou: false, yourReport: false, latestUpdate: null,
  distanceMiles: null, createdAt: "2026-11-21T20:00:00Z",
};

function benchDetail(updates: ProblemUpdate[]): ProblemDetail {
  return {
    item: { ...BENCH, kind: "Rabble", latestUpdate: updates[0] ?? null },
    locationDetail: null,
    reports: [{
      id: "r1", problemId: "bench", posterName: "Maya R.", yours: false, description: "Broken bench", location: "Cedar & Oxford",
      responsibleParty: "Berkeley Parks", source: { name: "Parks", url: "https://example.com" }, caseNumber: null,
      reportText: "The bench slats are snapped in half.", photoUrl: "/api/data/photos/bench-photo", usesRabblePhoto: false,
      filedAt: "2026-11-20T20:00:00Z",
    }],
    updates,
  };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

let serverUpdates: ProblemUpdate[];
let signedIn: boolean;

beforeEach(() => {
  serverUpdates = [];
  signedIn = false;
  vi.mocked(fetch).mockImplementation(async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    if (url === "/api/data/feed") return json({ items: [BENCH, FOUNTAIN], stillThere: BENCH });
    if (url === "/api/data/me") {
      return signedIn ? json({ user: { id: "u1", name: "Sam P." }, reports: [], items: [] }) : json({ error: "sign-in-required" }, 401);
    }
    if (url === "/api/data/problems/bench" && method === "GET") return json(benchDetail(serverUpdates));
    if (url === "/api/data/problems/bench/updates" && method === "POST") {
      const body = JSON.parse(String(init!.body)) as { kind: ProblemUpdate["kind"]; text?: string };
      const update: ProblemUpdate = {
        id: "server-update-1", problemId: "bench", kind: body.kind, text: body.text ?? null, photoUrl: null,
        createdAt: new Date().toISOString(),
      };
      serverUpdates = [update, ...serverUpdates];
      return json({ update, undoToken: "token-1" });
    }
    if (url === "/api/data/updates/server-update-1/undo" && method === "POST") {
      serverUpdates = serverUpdates.filter((update) => update.id !== "server-update-1");
      return json({ undone: true });
    }
    if (url === "/api/data/joins") return json({ error: "sign-in-required" }, 401);
    if (url === "/api/data/problems/broken" && method === "GET") return json({ error: "invalid" }, 500);
    if (url === "/api/data/photos" && method === "POST") return json({ photoId: "new-photo", url: "/api/data/photos/new-photo" });
    if (url === "/api/data/campaigns" && method === "POST") return json({ error: "invalid" }, 400);
    return json({ error: "not-found" }, 404);
  });
});

afterEach(() => localStorage.clear());

async function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}

const calls = (url: string, method = "POST") =>
  vi.mocked(fetch).mock.calls.filter(([input, init]) => String(input) === url && (init?.method ?? "GET") === method);

describe("RabbleSession with the Worker's data", () => {
  it("shows the Worker's Near you, without the Sample chip", async () => {
    await renderAt("/");
    const nearby = within(await screen.findByRole("region", { name: "Near you" }));
    expect(await nearby.findByText("Broken bench")).toBeInTheDocument();
    expect(nearby.getByText("A fountain at the park")).toBeInTheDocument();
    expect(nearby.queryByText("Pothole in the bike lane")).not.toBeInTheDocument();
    expect(nearby.queryByText("Sample")).not.toBeInTheDocument();
  });

  it("opens a rabble from the Worker, adds an update to it, and undoes it with the returned token", async () => {
    await renderAt("/rabble/bench");
    expect(await screen.findByRole("heading", { level: 1, name: "Broken bench" })).toBeInTheDocument();
    expect(screen.getByText("The bench slats are snapped in half.")).toBeInTheDocument();
    // A filed report shows the poster's name as the Worker sends it.
    expect(screen.getByText("Maya R.")).toBeInTheDocument();
    expect(screen.getByText(/Sent to Berkeley Parks/)).toBeInTheDocument();

    const status = within(screen.getByRole("region", { name: "Report status" }));
    fireEvent.click(status.getByRole("button", { name: "Add update" }));
    const editor = within(screen.getByRole("dialog", { name: "Add update" }));
    fireEvent.click(editor.getByRole("button", { name: "Still broken" }));
    fireEvent.click(editor.getByRole("button", { name: "Submit update" }));
    expect(status.getByText("Still broken")).toBeInTheDocument();
    await waitFor(() => expect(calls("/api/data/problems/bench/updates")).toHaveLength(1));
    expect(JSON.parse(String(calls("/api/data/problems/bench/updates")[0]![1]!.body))).toEqual({ kind: "note", text: "Still broken" });

    // Undo stays offered once the Worker's copy replaces the one made on the phone.
    await waitFor(() => expect(calls("/api/data/problems/bench", "GET").length).toBeGreaterThan(1));
    fireEvent.click(status.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(calls("/api/data/updates/server-update-1/undo")).toHaveLength(1));
    expect(JSON.parse(String(calls("/api/data/updates/server-update-1/undo")[0]![1]!.body))).toEqual({ undoToken: "token-1" });
    await waitFor(() => expect(status.queryByText("Still broken")).not.toBeInTheDocument());
  });

  it("asks a signed-out user to sign in before joining, and Not now changes nothing", async () => {
    await renderAt("/");
    const nearby = within(await screen.findByRole("region", { name: "Near you" }));
    fireEvent.click(await nearby.findByRole("button", { name: "Join campaign: A fountain at the park" }));
    // No "joined" flash that gets taken back: the prompt asks first.
    expect(screen.getByRole("dialog", { name: "Sign in to join the campaign" })).toBeInTheDocument();
    expect(nearby.getByText("8 joined")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(nearby.getByText("8 joined")).toBeInTheDocument();
    expect(calls("/api/data/joins")).toHaveLength(0);
  });

  it("takes a join back when the Worker asks for sign-in anyway, and asks to sign in", async () => {
    signedIn = true;
    await renderAt("/");
    const nearby = within(await screen.findByRole("region", { name: "Near you" }));
    await waitFor(() => expect(calls("/api/data/me", "GET").length).toBeGreaterThan(0));
    fireEvent.click(await nearby.findByRole("button", { name: "Join campaign: A fountain at the park" }));
    expect(nearby.getByText("9 joined")).toBeInTheDocument();
    await waitFor(() => expect(nearby.getByText("8 joined")).toBeInTheDocument());
    expect(calls("/api/data/joins")).toHaveLength(1);
    expect(await screen.findByRole("dialog", { name: "Sign in to join the campaign" })).toBeInTheDocument();
  });

  it("leaves a page whose detail failed to load, instead of waiting on it", async () => {
    const router = await renderAt("/rabble/broken");
    await waitFor(() => expect(router.state.location.pathname).toBe("/reports"));
  });

  it("uploads a new campaign's photo and starts the campaign with its id", async () => {
    vi.stubGlobal("URL", class extends URL {
      static createObjectURL = vi.fn(() => "blob:campaign-photo");
      static revokeObjectURL = vi.fn();
    });
    signedIn = true;
    await renderAt("/");
    await within(await screen.findByRole("region", { name: "Near you" })).findByText("Broken bench");
    fireEvent.click(screen.getByRole("button", { name: "Start a campaign" }));
    fireEvent.change(screen.getByRole("textbox", { name: "What do you want here?" }), { target: { value: "A bench" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Location" }), { target: { value: "Cedar Rose Park" } });
    const photo = new File(["jpeg"], "bench.jpg", { type: "image/jpeg" });
    fireEvent.change(screen.getByRole("main").querySelector('input[type="file"]')!, { target: { files: [photo] } });
    fireEvent.click(screen.getByRole("button", { name: "Start a campaign" }));
    await waitFor(() => expect(calls("/api/data/campaigns")).toHaveLength(1));
    expect(calls("/api/data/photos")).toHaveLength(1);
    const body = JSON.parse(String(calls("/api/data/campaigns")[0]![1]!.body)) as Record<string, unknown>;
    expect(body).toMatchObject({ goal: "A bench", location: "Cedar Rose Park", photoId: "new-photo" });
    expect(typeof body.id).toBe("string");
    // The Worker refused it here, so it is taken back off Near you, and Home says so (Nielsen 1).
    const nearby = within(screen.getByRole("region", { name: "Near you" }));
    await waitFor(() => expect(nearby.queryByText("A bench")).not.toBeInTheDocument());
    expect(await screen.findByText("Your campaign wasn’t started. Try again.")).toBeInTheDocument();
  });
});
