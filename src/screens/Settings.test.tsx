import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { routes } from "../routes.tsx";
import { goTo } from "../signin/go-to.ts";
import { fakeAudio } from "../test/fake-audio.ts";
import { fakeWorker, type FakeWorker } from "../test/fake-worker.ts";
import { playCue, resetChimeForTests } from "../ui/chime.ts";

// Delete account in Settings (issue #83), against a stand-in Worker serving the seed data, signed in as Sam Park
// (seed-sam). Leaving the app for a full load is goTo (mocked), and the record kept for a sign-in is the mocked store.
vi.mock("../signin/go-to.ts", () => ({ goTo: vi.fn() }));
vi.mock("../signin/pending-sign-in.ts", () => ({
  savePendingSignIn: vi.fn(async () => true),
  loadPendingSignIn: vi.fn(async () => null),
  clearPendingSignIn: vi.fn(async () => {}),
}));

let worker: FakeWorker;
beforeEach(() => {
  worker = fakeWorker();
});

afterEach(() => {
  vi.mocked(goTo).mockClear();
});

async function openSettings() {
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: ["/settings"] })} />);
  await screen.findByText("Sam P.");
}

const deletes = () => worker.calls.filter((call) => call === "DELETE /api/data/account");

function openSheet() {
  const group = screen.getByRole("list", { name: "Delete account" });
  fireEvent.click(within(group).getByText("Delete account").closest("button")!);
  return within(screen.getByRole("dialog", { name: "Delete your account?" }));
}

describe("Delete account", () => {
  it("signed out, isn't offered", async () => {
    worker.signIn(null);
    render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: ["/settings"] })} />);
    expect(await screen.findByRole("button", { name: "Sign in with Google" })).toBeInTheDocument();
    expect(screen.queryByText("Delete account")).not.toBeInTheDocument();
  });

  it("opens a sheet that names what goes and that it can't be undone", async () => {
    await openSettings();
    const sheet = openSheet();
    expect(sheet.getByText(/your account, your saved reports with their photos, the campaigns you started, your campaign comments, and your joins/)).toBeInTheDocument();
    expect(sheet.getByText(/This can’t be undone\./)).toBeInTheDocument();
    expect(sheet.getByText("A rabble you reported first stays if others reported it too, with their reports.")).toBeInTheDocument();
    expect(sheet.getByRole("button", { name: "Cancel" })).toHaveClass("ui-btn");
    expect(sheet.getByRole("button", { name: "Delete account" })).toHaveClass("ui-btn-text");
  });

  it("Cancel closes the sheet and deletes nothing", async () => {
    await openSettings();
    fireEvent.click(openSheet().getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(deletes()).toEqual([]);
    expect(screen.getByText("Sam P.")).toBeInTheDocument();
    expect(goTo).not.toHaveBeenCalled();
  });

  it("Escape closes the sheet too", async () => {
    await openSettings();
    openSheet();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(deletes()).toEqual([]);
  });

  it("confirming deletes the account and loads Home signed out", async () => {
    await openSettings();
    const sheet = openSheet();
    fireEvent.click(sheet.getByRole("button", { name: "Delete account" }));
    expect(sheet.getByRole("button", { name: "Deleting…" })).toBeDisabled();
    expect(sheet.getByRole("button", { name: "Cancel" })).toBeDisabled();
    await waitFor(() => expect(goTo).toHaveBeenCalledWith("/"));
    expect(deletes()).toHaveLength(1);
  });

  it("restored from the back-forward cache after deleting, nothing stays stuck on Deleting…", async () => {
    await openSettings();
    fireEvent.click(openSheet().getByRole("button", { name: "Delete account" }));
    await waitFor(() => expect(goTo).toHaveBeenCalledWith("/"));
    const restored = new Event("pageshow") as PageTransitionEvent;
    Object.defineProperty(restored, "persisted", { value: true });
    fireEvent(window, restored);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("when the answer is lost but the account is gone, carries on to Home instead of saying nothing changed", async () => {
    await openSettings();
    const sheet = openSheet();
    const answer = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (input, init) => {
      const response = await answer(input, init);
      if (init?.method === "DELETE") throw new TypeError("Failed to fetch");
      return response;
    });
    fireEvent.click(sheet.getByRole("button", { name: "Delete account" }));
    await waitFor(() => expect(goTo).toHaveBeenCalledWith("/"));
    expect(deletes()).toHaveLength(1);
    expect(screen.queryByText(/so nothing changed/)).not.toBeInTheDocument();
  });

  it("when deleting fails, says so and keeps the account", async () => {
    await openSettings();
    const sheet = openSheet();
    worker.setDown(true);
    fireEvent.click(sheet.getByRole("button", { name: "Delete account" }));
    expect(await screen.findByText("FixFinder couldn’t delete your account, so nothing changed. Try again in a moment.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("Sam P.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
    expect(goTo).not.toHaveBeenCalled();
  });
});

// Sounds (#135): one switch that turns every cue off or on, kept on this device, signed in or out.
describe("Sounds", () => {
  const toggle = () => screen.getByRole("switch", { name: /^Sounds/ });

  it("is on by default, and off silences every cue", async () => {
    const audio = fakeAudio();
    await openSettings();
    expect(toggle()).toHaveAttribute("aria-checked", "true");
    fireEvent.click(toggle());
    expect(toggle()).toHaveAttribute("aria-checked", "false");
    for (const cue of ["join", "found", "sent", "fail"] as const) playCue(cue);
    expect(audio.played()).toEqual([]);
  });

  it("on again plays found once, so the user hears what they turned on, and every cue plays", async () => {
    const audio = fakeAudio();
    await openSettings();
    fireEvent.click(toggle());
    fireEvent.click(toggle());
    expect(toggle()).toHaveAttribute("aria-checked", "true");
    expect(audio.played()).toEqual(["found"]);
    audio.advance(1);
    playCue("fail");
    expect(audio.played()).toEqual(["found", "fail"]);
  });

  it("keeps the choice through a reload, signed out", async () => {
    const audio = fakeAudio();
    worker.signIn(null);
    const first = render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: ["/settings"] })} />);
    fireEvent.click(await screen.findByRole("switch", { name: /^Sounds/ }));
    first.unmount();
    // A reload forgets everything in memory; only what is kept on the device stays.
    resetChimeForTests();
    render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: ["/settings"] })} />);
    expect(await screen.findByRole("switch", { name: /^Sounds/ })).toHaveAttribute("aria-checked", "false");
    fireEvent.click(document.body);
    playCue("join");
    expect(audio.played()).toEqual([]);
  });
});
