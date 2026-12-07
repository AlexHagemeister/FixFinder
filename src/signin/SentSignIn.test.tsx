import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { reverseGeocode, type ReverseGeocode } from "../location/nominatim.ts";
import { describePhoto } from "../lookup/describe-photo.ts";
import { draftReport } from "../lookup/draft-report.ts";
import { lookup, type LookupResponse } from "../lookup/lookup.ts";
import { routes } from "../routes.tsx";
import { goTo } from "./go-to.ts";
import { savePendingSignIn } from "./pending-sign-in.ts";

// Photo to Sent with the Worker's data live (issue #74): signed out, nothing on the way asks to sign in, and Sent's
// Save to My activity is the prompt; signed in, the report is saved on confirming it went out. The AI steps, the place
// lookup, the mail app, and leaving for Google are stand-ins, and fetch answers for the Worker.

vi.mock("leaflet", () => ({
  latLng: vi.fn(),
  map: () => ({ setView() { return this; }, on: vi.fn(), getCenter: vi.fn(), remove: vi.fn() }),
  tileLayer: () => ({ on: vi.fn(), addTo: vi.fn() }),
}));
vi.mock("../lookup/lookup.ts", () => ({ lookup: vi.fn() }));
vi.mock("../lookup/describe-photo.ts", () => ({ describePhoto: vi.fn() }));
vi.mock("../lookup/draft-report.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lookup/draft-report.ts")>()),
  draftReport: vi.fn(),
}));
vi.mock("../flow/timing.ts", () => ({ STEP_MIN_MS: 0, FOUND_HOLD_MS: 0 }));
vi.mock("../location/nominatim.ts", () => ({ reverseGeocode: vi.fn() }));
vi.mock("../flow/saved-photo.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../flow/saved-photo.ts")>()),
  savePhoto: vi.fn(async () => true),
  loadPhoto: vi.fn(async () => null),
  clearPhoto: vi.fn(async () => undefined),
}));
vi.mock("../flow/email-report.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../flow/email-report.ts")>()),
  openMailto: vi.fn(),
  MAIL_APP_PAUSE_MS: 0,
}));
vi.mock("../lookup/shrink-photo.ts", () => ({ shrinkPhoto: vi.fn(async (photo: Blob) => photo) }));
vi.mock("./pending-sign-in.ts", () => ({
  savePendingSignIn: vi.fn(async () => true),
  loadPendingSignIn: vi.fn(async () => null),
  clearPendingSignIn: vi.fn(async () => undefined),
}));
vi.mock("./go-to.ts", () => ({ goTo: vi.fn() }));

const EMAIL: LookupResponse = {
  responsibleParty: "Berkeley Public Works",
  source: { name: "City of Berkeley", url: "https://berkeleyca.gov/street-repair" },
  channel: { id: "berkeley-public-works-streets-email", kind: "email", value: "pwworks@berkeleyca.gov" },
  emergency: false,
  generalRoute: false,
  placeholder: false,
};

const SHATTUCK: ReverseGeocode = {
  name: "", category: "building", type: "yes",
  address: { house_number: "2160", road: "Shattuck Avenue", city: "Berkeley", postcode: "94704" },
  latitude: null, longitude: null,
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

let signedIn: boolean;

beforeEach(() => {
  signedIn = false;
  // FixFinder's AI draft is covered in ReportFlow.test.tsx. Here it can't write one, so the simple sentence shows.
  vi.mocked(draftReport).mockReset();
  vi.mocked(draftReport).mockResolvedValue(null);
  URL.createObjectURL = vi.fn(() => "blob:photo");
  URL.revokeObjectURL = vi.fn();
  vi.mocked(lookup).mockResolvedValue(EMAIL);
  vi.mocked(describePhoto).mockResolvedValue({ outcome: "described", description: "Pothole", sample: false });
  vi.mocked(reverseGeocode).mockResolvedValue(SHATTUCK);
  vi.mocked(savePendingSignIn).mockClear();
  vi.mocked(goTo).mockClear();
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: { getCurrentPosition: (success: (position: unknown) => void) => success({ coords: { latitude: 37.8716, longitude: -122.2727, accuracy: 10 } }) },
  });
  vi.mocked(fetch).mockImplementation(async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    if (url === "/api/auth/get-session") return json(null);
    if (url === "/api/auth/sign-in/social") return json({ url: "https://accounts.google.com/o/oauth2/auth", redirect: true });
    // With a position from the report flow, the feed asks nearest first (?latitude=…&longitude=…).
    if (url.split("?")[0] === "/api/data/feed") return json({ items: [], stillThere: null });
    if (url === "/api/data/me") {
      return signedIn ? json({ user: { id: "u1", name: "Sam P." }, reports: [], items: [] }) : json({ error: "sign-in-required" }, 401);
    }
    if (url === "/api/data/photos" && method === "POST") return json({ photoId: "p1", url: "/api/data/photos/p1" });
    if (url === "/api/data/reports" && method === "POST") return json({ error: "invalid" }, 500);
    return json({ error: "not-found" }, 404);
  });
});

const calls = (url: string, method = "POST") =>
  vi.mocked(fetch).mock.calls.filter(([input, init]) => String(input) === url && (init?.method ?? "GET") === method);

/** Photo to Sent by email, as ReportFlow.test.tsx does it. */
async function photoToSent() {
  const router = createMemoryRouter(routes, { initialEntries: ["/"] });
  render(<RouterProvider router={router} />);
  await screen.findByRole("heading", { level: 1, name: "See something broken?" });
  // Live before the photo, so every screen on the way knows who is signed in.
  await vi.waitFor(() => expect(calls("/api/data/me", "GET").length).toBeGreaterThan(0));
  await act(async () => {});
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
  fireEvent.change(input, { target: { files: [new File(["photo bytes"], "pothole.jpg", { type: "image/jpeg" })] } });
  fireEvent.click(await screen.findByRole("button", { name: "Draft the report" }));
  fireEvent.click(await screen.findByRole("button", { name: "Submit by email" }));
  const sheet = await screen.findByRole("dialog", { name: "Did you send the email?" });
  fireEvent.click(within(sheet).getByRole("button", { name: "Yes, I sent it" }));
  expect(await screen.findByRole("heading", { name: "Sent to Berkeley Public Works" })).toBeInTheDocument();
  return router;
}

describe("Saving a report on Sent", () => {
  it("signed out, never asks on the way to Sent, and Save to My activity asks to sign in", async () => {
    await photoToSent();
    // Criterion 2: nothing on the way asked, and nothing was saved.
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(calls("/api/data/reports")).toHaveLength(0);
    expect(calls("/api/data/photos")).toHaveLength(0);

    const save = within(screen.getByRole("region", { name: "Save your report" }));
    // Saving also makes the report public, and both Sent and the prompt say so.
    expect(save.getByText(/where anyone can see them/)).toBeInTheDocument();
    fireEvent.click(save.getByRole("button", { name: "Save to My activity" }));
    const prompt = within(screen.getByRole("dialog", { name: "Sign in to save your report" }));
    expect(prompt.getByText(/show on the problem’s page, where anyone can see them/)).toBeInTheDocument();
    fireEvent.click(prompt.getByRole("button", { name: "Sign in with Google" }));
    await vi.waitFor(() => expect(goTo).toHaveBeenCalled());

    const kept = vi.mocked(savePendingSignIn).mock.calls[0]![0];
    expect(kept.after).toBe("/sent");
    expect(kept.action.route).toBe("recordReport");
    expect(kept.action.photo).toBeInstanceOf(Blob);
    expect(kept.action.body).toMatchObject({ description: "Pothole", responsibleParty: "Berkeley Public Works", usesRabblePhoto: false });
    expect((kept.action.body as Record<string, unknown>).problemId).toBeUndefined();
    expect((kept.action.body as Record<string, unknown>).locationDetail).toMatchObject({ latitude: 37.8716 });
    expect(kept.sent).toMatchObject({ responsibleParty: "Berkeley Public Works", viaForm: false, description: "Pothole" });
    expect(JSON.parse(String(calls("/api/auth/sign-in/social")[0]![1]!.body))).toMatchObject({ callbackURL: "/sent?signed-in=1" });
  });

  it("signed in, saves the report as a new problem on confirming, and says so when the Worker refuses it", async () => {
    signedIn = true;
    await photoToSent();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await vi.waitFor(() => expect(calls("/api/data/reports")).toHaveLength(1));
    const body = JSON.parse(String(calls("/api/data/reports")[0]![1]!.body)) as Record<string, unknown>;
    expect(body).toMatchObject({ description: "Pothole", photoId: "p1", usesRabblePhoto: false });
    expect(body.problemId).toBeUndefined();
    expect(body.locationDetail).toMatchObject({ latitude: 37.8716 });
    // The stand-in Worker refuses it here: Sent says so instead of quietly dropping it (Nielsen 1).
    expect(await screen.findByText("Not saved to My activity")).toBeInTheDocument();
    expect(screen.getByText("Your report wasn’t saved to My activity. Try again.")).toBeInTheDocument();
    expect(screen.queryByText("Sample")).not.toBeInTheDocument();
  });
});
