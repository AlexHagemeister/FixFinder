import { fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as photoReader from "../lookup/describe-photo.ts";
import { routes } from "../routes.tsx";

async function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  await screen.findByRole("main");
  return router;
}

// The stand-in summarizer takes a moment, like a real model would.
const WAIT = { timeout: 3000 };

afterEach(() => vi.restoreAllMocks());

function stubReportPhoto() {
  const position = vi.fn();
  vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { geolocation: { getCurrentPosition: position } }));
  const createObjectURL = vi.fn(() => "blob:report-photo");
  vi.stubGlobal("URL", class extends URL {
    static createObjectURL = createObjectURL;
    static revokeObjectURL = vi.fn();
  });
  return { position, createObjectURL };
}

function takeReportPhoto() {
  fireEvent.click(screen.getByRole("button", { name: "File your own report" }));
  const choice = within(screen.getByRole("dialog", { name: "Photo for your report" }));
  const photoInput = screen.getByRole("main").querySelector('input[type="file"]')!;
  const file = new File(["new photo"], "my-photo.jpg", { type: "image/jpeg" });
  fireEvent.click(choice.getByRole("button", { name: "Take a new photo" }));
  fireEvent.change(photoInput, { target: { files: [file] } });
}

describe("Rabble, campaign, and problem pages", () => {
  it("a rabble shows its photo, title, and report status, then FixFinder's summary labeled as drafted and as a sample", async () => {
    await renderAt("/rabble/telegraph-streetlight");
    expect(screen.getByRole("heading", { level: 1, name: /Streetlight out/ })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Photo of the problem" })).toBeInTheDocument();
    const status = screen.getByRole("region", { name: "Report status" });
    // Responsible parties don't reply, so the status counts the people who reported it instead of saying it was received.
    expect(status).toHaveTextContent("Sent to Berkeley Public Works · Nov 12");
    expect(status).toHaveTextContent("7 people reported");
    expect(status).toHaveTextContent("Last reported Nov 20");
    expect(status).not.toHaveTextContent(/received|waiting for/i);
    expect(screen.getByRole("list", { name: "Summarizing" })).toHaveTextContent("Reading 3 reports");

    expect(await screen.findByText(/out for over a week/, undefined, WAIT)).toBeInTheDocument();
    expect(screen.getByText(/Drafted by FixFinder from 3 reports/)).toBeInTheDocument();
    expect(screen.getByText("Sample")).toBeInTheDocument();
  });

  it("a campaign sums up why people joined", async () => {
    await renderAt("/campaign/civic-center-restrooms");
    expect(screen.getByRole("heading", { name: "What people want" })).toBeInTheDocument();
    expect(await screen.findByText(/Drafted by FixFinder from 4 notes/, undefined, WAIT)).toBeInTheDocument();
  });

  it("a problem sums up its report", async () => {
    await renderAt("/problem/hearst-street-sign");
    expect(await screen.findByText(/Drafted by FixFinder from 1 report\./, undefined, WAIT)).toBeInTheDocument();
  });

  it("says when the summary failed, keeps the posts, and recovers on Try again", async () => {
    await renderAt("/rabble/university-bus-shelter?summary=fail");
    expect(await screen.findByRole("alert", undefined, WAIT)).toHaveTextContent("couldn't sum this up");
    expect(screen.getByText(/Shards all over the bench/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/shards are still on the bench/, undefined, WAIT)).toBeInTheDocument();
  });

  it("opens from My reports", async () => {
    const router = await renderAt("/reports");
    fireEvent.click(screen.getByText("Public restrooms open"));
    expect(router.state.location.pathname).toBe("/campaign/civic-center-restrooms");
  });

  it("starts a rabble from Home and keeps it in My reports until reload", async () => {
    const router = await renderAt("/");
    const checkNearby = () => within(screen.getByRole("region", { name: "Is this still there?" }));
    fireEvent.click(checkNearby().getByRole("button", { name: /^Graffiti/ }));
    expect(router.state.location.pathname).toBe("/problem/milvia-graffiti");

    fireEvent.click(screen.getByRole("button", { name: "Start a rabble" }));
    expect(router.state.location.pathname).toBe("/rabble/milvia-graffiti");
    const prompt = within(screen.getByRole("dialog", { name: "File your own report?" }));
    expect(prompt.queryByRole("textbox")).not.toBeInTheDocument();
    fireEvent.click(prompt.getByRole("button", { name: "Not now" }));
    expect(screen.getByText("Joined")).toBeInTheDocument();
    expect(screen.getByText(/2 joined/)).toBeInTheDocument();
    expect(screen.getByText("Nina V.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    fireEvent.click(checkNearby().getByRole("button", { name: /^Graffiti/ }));
    expect(router.state.location.pathname).toBe("/rabble/milvia-graffiti");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    fireEvent.click(screen.getByRole("link", { name: "My reports" }));
    fireEvent.click(screen.getByText("Graffiti by the bus stop"));
    expect(screen.getByText(/2 joined/)).toBeInTheDocument();
  });

  it("opens the original problem again in a new session", async () => {
    await renderAt("/problem/milvia-graffiti");
    expect(screen.getByRole("button", { name: "Start a rabble" })).toBeInTheDocument();
    expect(screen.queryByText(/2 joined/)).not.toBeInTheDocument();
  });

  it("files from a newly joined rabble using its photo and location without asking the phone for location", async () => {
    const { position, createObjectURL } = stubReportPhoto();
    const describePhoto = vi.spyOn(photoReader, "describePhoto");
    vi.mocked(fetch).mockResolvedValue(new Response("sample photo", { headers: { "Content-Type": "image/webp" } }));

    const router = await renderAt("/rabble/shattuck-rose-pothole");
    fireEvent.click(screen.getByRole("button", { name: "Join the rabble" }));
    const prompt = within(screen.getByRole("dialog", { name: "File your own report?" }));
    fireEvent.click(prompt.getByRole("button", { name: "File a report" }));
    const choice = within(screen.getByRole("dialog", { name: "Photo for your report" }));
    expect(choice.getByText(/Shattuck & Rose/)).toBeInTheDocument();
    fireEvent.click(choice.getByRole("button", { name: "Use the rabble’s photo" }));

    expect(await screen.findByText("Location from the rabble", undefined, WAIT)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/result");
    expect(screen.getByText("Shattuck & Rose")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Photo from the rabble" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Change location" })).toBeInTheDocument();
    expect(createObjectURL).toHaveBeenCalledWith(expect.objectContaining({ type: "image/webp" }));
    expect(describePhoto).not.toHaveBeenCalled();
    expect(position).not.toHaveBeenCalled();
  });

  it("keeps the rabble’s description and location when the user takes a new photo", async () => {
    const { position } = stubReportPhoto();
    const describePhoto = vi.spyOn(photoReader, "describePhoto");
    await renderAt("/rabble/university-bus-shelter");
    takeReportPhoto();

    expect(await screen.findByText("Location from the rabble", undefined, WAIT)).toBeInTheDocument();
    expect(screen.getByText("University & Milvia")).toBeInTheDocument();
    expect(screen.getByText("Bus shelter smashed")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Your photo" })).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
    expect(describePhoto).not.toHaveBeenCalled();
    expect(position).not.toHaveBeenCalled();
  });
});
