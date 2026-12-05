import { fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as photoReader from "../lookup/describe-photo.ts";
import * as portalHandoff from "../flow/portal-handoff.ts";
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
    const status = within(screen.getByRole("region", { name: "Report status" }));
    expect(status.getByText("The streetlight was out again last night.")).toBeInTheDocument();
    expect(status.getByText(/Marcus T. · Nov 20/)).toBeInTheDocument();
    expect(status.getByText("Sent to Berkeley Public Works · Nov 12")).toBeInTheDocument();
    expect(status.getByRole("link", { name: "Problem updates" })).toHaveAttribute("href", "/updates/telegraph-streetlight");
    expect(screen.getByRole("list", { name: "Summarizing" })).toHaveTextContent("Reading 3 reports");

    expect(await screen.findByText(/out for over a week/, undefined, WAIT)).toBeInTheDocument();
    expect(screen.getByText(/Drafted by FixFinder from 3 reports/)).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "What people are reporting" })).getByText("Sample")).toBeInTheDocument();
  });

  it("a campaign sums up why people joined", async () => {
    await renderAt("/campaign/civic-center-restrooms");
    expect(screen.getByRole("heading", { name: "What people want" })).toBeInTheDocument();
    expect(await screen.findByText(/Drafted by FixFinder from 4 comments/, undefined, WAIT)).toBeInTheDocument();
  });

  it("adds a campaign comment and leaves the membership count alone", async () => {
    const router = await renderAt("/campaign/civic-center-restrooms");
    const comments = within(screen.getByRole("region", { name: "Comments" }));
    expect(comments.getByText("4")).toBeInTheDocument();
    expect(comments.queryByRole("textbox")).not.toBeInTheDocument();
    const latestSample = comments.getByText("Open 8 to 8 and keep them clean, that's all we're asking.");
    const firstSample = comments.getByText("There's nowhere to go during the farmers market. Daytime hours would be enough.");
    expect(latestSample.compareDocumentPosition(firstSample) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Add comment" }));
    const editor = within(screen.getByRole("dialog", { name: "Add comment" }));
    const input = editor.getByRole("textbox", { name: "Your comment" });
    const post = editor.getByRole("button", { name: "Post comment" });
    fireEvent.change(input, { target: { value: "   " } });
    expect(post).toBeDisabled();
    fireEvent.change(input, { target: { value: "Keep one restroom open during community events." } });
    fireEvent.click(post);
    expect(screen.queryByRole("dialog", { name: "Add comment" })).not.toBeInTheDocument();
    const newComment = comments.getByText("Keep one restroom open during community events.");
    expect(newComment.compareDocumentPosition(latestSample) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(comments.getByText("5")).toBeInTheDocument();
    expect(screen.getByText("Civic Center Park · 34 joined")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "My reports" }));
    fireEvent.click(await screen.findByText("Public restrooms open"));
    expect(router.state.location.pathname).toBe("/campaign/civic-center-restrooms");
    expect(screen.getByText("Keep one restroom open during community events.")).toBeInTheDocument();
  });

  it("shows Before and After on a fixed report while its newest update is the fix", async () => {
    await renderAt("/reports/hearst-street-sign");
    expect(screen.getByText("Before")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Photo after it was fixed" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Add update" }));
    const form = within(screen.getByRole("dialog", { name: "Add update" }));
    fireEvent.click(form.getByRole("button", { name: "Still broken" }));
    fireEvent.click(form.getByRole("button", { name: "Submit update" }));
    expect(screen.queryByRole("img", { name: "Photo after it was fixed" })).not.toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Photo of the problem" })).toBeInTheDocument();
  });

  it("a problem sums up its report", async () => {
    await renderAt("/problem/hearst-street-sign");
    expect(await screen.findByText(/Drafted by FixFinder from 1 report\./, undefined, WAIT)).toBeInTheDocument();
  });

  it("leaves How long out of the summary once the newest update says it's fixed", async () => {
    await renderAt("/problem/milvia-graffiti");
    expect(await screen.findByText("How long", undefined, WAIT)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Add update" }));
    const form = within(screen.getByRole("dialog", { name: "Add update" }));
    fireEvent.click(form.getByRole("button", { name: "It’s fixed" }));
    fireEvent.click(form.getByRole("button", { name: "Submit update" }));
    expect(screen.queryByText("How long")).not.toBeInTheDocument();
    expect(screen.getByText(/Spray-painted tags cover the wall/)).toBeInTheDocument();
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

  it("adds a report to a newly joined rabble after the user confirms filing", async () => {
    const { position, createObjectURL } = stubReportPhoto();
    const describePhoto = vi.spyOn(photoReader, "describePhoto");
    vi.mocked(fetch).mockResolvedValue(new Response("sample photo", { headers: { "Content-Type": "image/webp" } }));
    vi.spyOn(portalHandoff, "copyText").mockResolvedValue(true);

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

    fireEvent.click(screen.getByRole("button", { name: "Draft the report" }));
    const text = await screen.findByLabelText("Report text");
    fireEvent.change(text, { target: { value: "The bike lane is blocked by a deep pothole." } });
    fireEvent.click(screen.getByRole("link", { name: "Copy and open the form" }));
    let submissionPrompt = within(await screen.findByRole("dialog", { name: "Did you submit the form?" }, WAIT));
    fireEvent.click(submissionPrompt.getByRole("button", { name: "Not yet" }));
    expect(router.state.location.pathname).toBe("/report");

    fireEvent.click(screen.getByRole("link", { name: "Copy and open the form" }));
    submissionPrompt = within(await screen.findByRole("dialog", { name: "Did you submit the form?" }, WAIT));
    fireEvent.click(submissionPrompt.getByRole("button", { name: "Yes, I submitted it" }));
    expect(await screen.findByRole("heading", { name: "Added to the rabble and My reports" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    fireEvent.click(await screen.findByRole("link", { name: "My reports" }));
    fireEvent.click(screen.getByText("Pothole in the bike lane"));
    const reports = within(await screen.findByRole("region", { name: "Reports" }));
    expect(reports.getByText("The bike lane is blocked by a deep pothole.")).toBeInTheDocument();
    expect(reports.getByText("3")).toBeInTheDocument();
    expect(screen.getByText(/5 joined/)).toBeInTheDocument();
    fireEvent.click(reports.getByRole("button", { name: /Your report/ }));
    expect(await screen.findByRole("heading", { name: "Pothole in the bike lane" })).toBeInTheDocument();
    expect(screen.getByText("The bike lane is blocked by a deep pothole.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Problem updates" }));
    expect(await screen.findByRole("heading", { name: "Problem updates" })).toBeInTheDocument();
    const history = screen.getAllByRole("listitem");
    expect(history[0]).toHaveTextContent("Report filed");
    expect(history.slice(1, -1).some((entry) => entry.textContent?.includes("Report filed"))).toBe(true);
    expect(history.at(-1)).toHaveTextContent("The bike lane is blocked by a deep pothole.");
  }, 10_000);

  it("keeps the rabble’s details and counts a new photo on Home and detail after submission", async () => {
    const { position } = stubReportPhoto();
    const describePhoto = vi.spyOn(photoReader, "describePhoto");
    vi.spyOn(portalHandoff, "copyText").mockResolvedValue(true);
    await renderAt("/rabble/shattuck-rose-pothole");
    fireEvent.click(screen.getByRole("button", { name: "Join the rabble" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "File your own report?" })).getByRole("button", { name: "Not now" }));
    takeReportPhoto();

    expect(await screen.findByText("Location from the rabble", undefined, WAIT)).toBeInTheDocument();
    expect(screen.getByText("Shattuck & Rose")).toBeInTheDocument();
    expect(screen.getByText("Pothole in the bike lane")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Your photo" })).toBeInTheDocument();
    // Only the shared-data routes (found missing) and the session renewal were asked; the rabble's photo was never fetched.
    expect(vi.mocked(fetch).mock.calls.every(([input]) =>
      String(input).startsWith("/api/data/") || String(input) === "/api/auth/get-session")).toBe(true);
    expect(describePhoto).not.toHaveBeenCalled();
    expect(position).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Draft the report" }));
    fireEvent.click(await screen.findByRole("link", { name: "Copy and open the form" }));
    const sent = within(await screen.findByRole("dialog", { name: "Did you submit the form?" }, WAIT));
    fireEvent.click(sent.getByRole("button", { name: "Yes, I submitted it" }));
    fireEvent.click(await screen.findByRole("button", { name: "Done" }));
    const nearby = within(await screen.findByRole("region", { name: "Near you" }));
    const card = nearby.getByRole("button", { name: /Pothole in the bike lane/ });
    expect(within(card).getByLabelText("5 photos")).toBeInTheDocument();
    fireEvent.click(card);
    expect(await screen.findByLabelText("5 photos")).toBeInTheDocument();
  }, 10_000);
});
