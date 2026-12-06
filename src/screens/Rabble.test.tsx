import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { wholeText } from "../test/text.ts";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as photoReader from "../lookup/describe-photo.ts";
import * as portalHandoff from "../flow/portal-handoff.ts";
import { refusalMessage } from "../rabbles/RabbleSession.tsx";
import { routes } from "../routes.tsx";
import { PROBLEMS } from "../../scripts/seed-data.ts";
import { formatDate } from "../rabbles/updates.ts";
import { fakeWorker, type FakeWorker } from "../test/fake-worker.ts";
import { fakeAudio } from "../test/fake-audio.ts";

// The pages against a stand-in Worker serving the seed data, signed in as Sam Park (seed-sam).
let worker: FakeWorker;
beforeEach(() => {
  worker = fakeWorker();
});

/** Renders the app at `path` and waits for the Worker's answer to show. */
async function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  await screen.findByRole("main");
  if (path === "/") await screen.findByRole("region", { name: "Near you" });
  else if (path === "/reports") await screen.findByRole("list", { name: "Your activity" });
  else await screen.findByRole("heading", { level: 1 });
  return router;
}

// The report flow takes a moment to reach its next screen.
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

const streetlight = PROBLEMS.find((problem) => problem.id === "telegraph-streetlight")!;

describe("Rabble, campaign, and problem pages", () => {
  it("a rabble shows its photo, title, report status, and reports, with no summary", async () => {
    await renderAt("/rabble/telegraph-streetlight");
    expect(screen.getByRole("heading", { level: 1, name: /Streetlight out/ })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Photo of the problem" })).toBeInTheDocument();
    const status = within(screen.getByRole("region", { name: "Report status" }));
    expect(status.getByText("The streetlight was out again last night.")).toBeInTheDocument();
    // Problem updates carry no author: the byline is the date alone.
    expect(status.getByText("The streetlight was out again last night.").nextElementSibling).toHaveTextContent(new RegExp(`^${formatDate(streetlight.updates[0]!.at)}$`));
    expect(status.getByText(`Sent to Berkeley Public Works · ${formatDate(streetlight.reports[0]!.at)}`)).toBeInTheDocument();
    expect(status.getByRole("link", { name: "Problem updates" })).toHaveAttribute("href", "/updates/telegraph-streetlight");
    expect(screen.getByRole("heading", { name: "Reports" })).toBeInTheDocument();
    expect(screen.getByText("Marcus T.")).toBeInTheDocument();
    expect(screen.queryByText(/Drafted by FixFinder/)).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "What people are reporting" })).not.toBeInTheDocument();
  });

  it("adds a campaign comment and leaves the membership count alone", async () => {
    const router = await renderAt("/campaign/civic-center-restrooms");
    const comments = within(screen.getByRole("region", { name: "Comments" }));
    expect(comments.getByText("4")).toBeInTheDocument();
    expect(comments.queryByRole("textbox")).not.toBeInTheDocument();
    const latest = comments.getByText("Open 8 to 8 and keep them clean, that's all we're asking.");
    const first = comments.getByText("There's nowhere to go during the farmers market. Daytime hours would be enough.");
    expect(latest.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(comments.queryByText("Sample")).not.toBeInTheDocument();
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
    expect(newComment.compareDocumentPosition(latest) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // It rises into the list once the sheet has gone; the comments that were there don't move.
    expect(newComment.closest(".ui-row")).toHaveClass("ui-rise", "is-after-sheet");
    expect(latest.closest(".ui-row")).not.toHaveClass("ui-rise");
    // Once saved, the Worker's copy (a new id) takes its place in the same row, so its arrival isn't cut short or replayed.
    const row = newComment.closest(".ui-row");
    await waitFor(() => expect(comments.getByText("5")).toBeInTheDocument());
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
    expect(comments.getAllByText("Keep one restroom open during community events.")).toHaveLength(1);
    expect(comments.getByText("Keep one restroom open during community events.").closest(".ui-row")).toBe(row);
    expect(comments.getByText("5")).toBeInTheDocument();
    expect(screen.getByText(wholeText("Civic Center Park · 6 joined"))).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "My activity" }));
    fireEvent.click(await screen.findByText("Public restrooms open"));
    expect(router.state.location.pathname).toBe("/campaign/civic-center-restrooms");
    expect(await screen.findByText("Keep one restroom open during community events.")).toBeInTheDocument();
  });

  it("a campaign comment doesn't count as the user's report, on the campaign's page or in My activity", async () => {
    await renderAt("/campaign/civic-center-restrooms");
    fireEvent.click(screen.getByRole("button", { name: "Add comment" }));
    const editor = within(screen.getByRole("dialog", { name: "Add comment" }));
    fireEvent.change(editor.getByRole("textbox", { name: "Your comment" }), { target: { value: "Count me in." } });
    fireEvent.click(editor.getByRole("button", { name: "Post comment" }));
    const comments = within(screen.getByRole("region", { name: "Comments" }));
    // Once the Worker has the comment, it comes back as one of the user's own posts.
    await waitFor(() => expect(comments.getByText("5")).toBeInTheDocument());
    expect(screen.queryByText("Your report")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "My activity" }));
    const card = (await screen.findByText("Public restrooms open")).closest<HTMLElement>('[role="listitem"]')!;
    expect(within(card).queryByText("Your report")).not.toBeInTheDocument();
  });

  it("the user's own problem still shows Your report, and offers no Start a rabble", async () => {
    // Sam reported the Shattuck pothole (seed).
    await renderAt("/problem/shattuck-pothole");
    const head = within(screen.getByRole("heading", { level: 1 }).closest<HTMLElement>(".ui-title-head")!);
    expect(head.getByText("Your report")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Start a rabble" })).not.toBeInTheDocument();
  });

  it("keeps two comments with the same words as two rows, each in its own place", async () => {
    await renderAt("/campaign/civic-center-restrooms");
    const comments = within(screen.getByRole("region", { name: "Comments" }));
    const post = async (text: string) => {
      fireEvent.click(screen.getByRole("button", { name: "Add comment" }));
      const editor = within(screen.getByRole("dialog", { name: "Add comment" }));
      fireEvent.change(editor.getByRole("textbox", { name: "Your comment" }), { target: { value: text } });
      fireEvent.click(editor.getByRole("button", { name: "Post comment" }));
    };
    await post("Same again.");
    await waitFor(() => expect(comments.getByText("5")).toBeInTheDocument());
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
    const first = comments.getByText("Same again.").closest(".ui-row");
    await post("Same again.");
    // The new one shows at once beside the first, which stays where it was.
    expect(comments.getAllByText("Same again.")).toHaveLength(2);
    expect(comments.getAllByText("Same again.")[1]!.closest(".ui-row")).toBe(first);
    await waitFor(() => expect(comments.getByText("6")).toBeInTheDocument());
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
    expect(comments.getAllByText("Same again.")).toHaveLength(2);
    expect(comments.getAllByText("Same again.")[0]!.closest(".ui-row")).toHaveClass("ui-rise");
  });

  it("shows Before and After on a resolved report while its newest update is the Resolved one", async () => {
    await renderAt("/reports/hearst-street-sign");
    expect(screen.getByText("Before")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Photo after it was resolved" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Add update" }));
    const form = within(screen.getByRole("dialog", { name: "Add update" }));
    fireEvent.click(form.getByRole("button", { name: "Still there" }));
    fireEvent.click(form.getByRole("button", { name: "Submit update" }));
    expect(screen.queryByRole("img", { name: "Photo after it was resolved" })).not.toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Photo of the problem" })).toBeInTheDocument();
  });

  it("opens from My activity", async () => {
    const router = await renderAt("/reports");
    fireEvent.click(screen.getByText("Public restrooms open"));
    expect(router.state.location.pathname).toBe("/campaign/civic-center-restrooms");
  });

  it("starts a rabble from Home and lists it in My activity", async () => {
    const router = await renderAt("/");
    const checkNearby = () => within(screen.getByRole("region", { name: "Is this still there?" }));
    fireEvent.click(checkNearby().getByRole("button", { name: /^Graffiti/ }));
    expect(router.state.location.pathname).toBe("/problem/milvia-graffiti");

    fireEvent.click(await screen.findByRole("button", { name: "Start a rabble" }));
    expect(router.state.location.pathname).toBe("/rabble/milvia-graffiti");
    const prompt = within(screen.getByRole("dialog", { name: "File your own report?" }));
    expect(prompt.queryByRole("textbox")).not.toBeInTheDocument();
    // Started, not joined (Nielsen 2), and the start played once: Back or a reload won't play it again.
    expect(prompt.getByText("You started this rabble.")).toBeInTheDocument();
    expect(router.state.location.state).not.toHaveProperty("moment");
    fireEvent.click(prompt.getByRole("button", { name: "Not now" }));
    expect(screen.getByText("Joined")).toBeInTheDocument();
    expect(screen.getByText(wholeText(/2 joined/))).toBeInTheDocument();
    expect(screen.getByText("Lena O.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    fireEvent.click((await screen.findByRole("region", { name: "Is this still there?" }).then(within)).getByRole("button", { name: /^Graffiti/ }));
    expect(router.state.location.pathname).toBe("/rabble/milvia-graffiti");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    fireEvent.click(screen.getByRole("link", { name: "My activity" }));
    fireEvent.click(await screen.findByText("Graffiti by the bus stop"));
    expect(await screen.findByText(wholeText(/2 joined/))).toBeInTheDocument();
  });

  it("a problem nobody has rallied behind offers Start a rabble", async () => {
    await renderAt("/problem/milvia-graffiti");
    expect(screen.getByRole("button", { name: "Start a rabble" })).toBeInTheDocument();
    expect(screen.queryByText(wholeText(/2 joined/))).not.toBeInTheDocument();
  });

  it("a settled problem's page offers no Start a rabble until a later update unsettles it", async () => {
    // The Fallen street sign was resolved 2 days ago (seed), and it isn't Maya's report.
    worker.signIn("seed-maya");
    await renderAt("/problem/hearst-street-sign");
    expect(screen.queryByRole("button", { name: "Start a rabble" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Add update" }));
    const form = within(screen.getByRole("dialog", { name: "Add update" }));
    fireEvent.click(form.getByRole("button", { name: "Still there" }));
    fireEvent.click(form.getByRole("button", { name: "Submit update" }));
    expect(await screen.findByRole("button", { name: "Start a rabble" })).toBeInTheDocument();
  });

  it("a settled rabble's page offers a non-member no Join and no other action until a later update unsettles it", async () => {
    // Sam is not in the Shattuck & Rose pothole rabble (seed).
    const router = await renderAt("/rabble/shattuck-rose-pothole");
    expect(screen.getByRole("button", { name: "Join the rabble" })).toBeInTheDocument();
    const saveUpdate = async (choice: string) => {
      fireEvent.click(screen.getByRole("button", { name: "Add update" }));
      const form = within(screen.getByRole("dialog", { name: "Add update" }));
      fireEvent.click(form.getByRole("button", { name: choice }));
      fireEvent.click(form.getByRole("button", { name: "Submit update" }));
      await waitFor(() => expect(screen.queryByRole("dialog", { name: "Add update" })).not.toBeInTheDocument());
    };

    await saveUpdate("Resolved");
    expect(screen.queryByRole("button", { name: "Join the rabble" })).not.toBeInTheDocument();
    // Nothing left to rally around, so not File your own report either.
    expect(screen.queryByRole("button", { name: "File your own report" })).not.toBeInTheDocument();

    // Undo stands in for Add update until the user leaves, so come back for the next update.
    await act(() => router.navigate("/"));
    await act(() => router.navigate("/rabble/shattuck-rose-pothole"));
    await screen.findByRole("region", { name: "Report status" });
    expect(screen.queryByRole("button", { name: "Join the rabble" })).not.toBeInTheDocument();
    await saveUpdate("Still there");
    expect(await screen.findByRole("button", { name: "Join the rabble" })).toBeInTheDocument();
  });

  it("a member of a settled rabble still sees Joined, can leave, and can file their own report", async () => {
    // Sam is in the bus shelter rabble and has no report in it (seed).
    await renderAt("/rabble/university-bus-shelter");
    fireEvent.click(screen.getByRole("button", { name: "Add update" }));
    const form = within(screen.getByRole("dialog", { name: "Add update" }));
    fireEvent.click(form.getByRole("button", { name: "Resolved" }));
    fireEvent.click(form.getByRole("button", { name: "Submit update" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Add update" })).not.toBeInTheDocument());

    expect(screen.queryByRole("button", { name: "Join the rabble" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "File your own report" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Joined" }));
    expect(screen.getByRole("dialog", { name: "Leave this rabble?" })).toBeInTheDocument();
  });

  it("adds a report to a newly joined rabble after the user confirms filing", async () => {
    const { position, createObjectURL } = stubReportPhoto();
    const describePhoto = vi.spyOn(photoReader, "describePhoto");
    vi.spyOn(portalHandoff, "copyText").mockResolvedValue(true);

    const router = await renderAt("/rabble/shattuck-rose-pothole");
    fireEvent.click(screen.getByRole("button", { name: "Join the rabble" }));
    const prompt = within(screen.getByRole("dialog", { name: "File your own report?" }));
    expect(prompt.getByText("You’ve joined the rabble.")).toBeInTheDocument();
    fireEvent.click(prompt.getByRole("button", { name: "File a report" }));
    const choice = within(screen.getByRole("dialog", { name: "Photo for your report" }));
    expect(choice.getByText(/Shattuck & Rose/)).toBeInTheDocument();
    fireEvent.click(choice.getByRole("button", { name: "Use the rabble’s photo" }));

    // Nothing reads the photo in a rabble report, so Result runs no scanning sweep over it while it works.
    expect(await screen.findByRole("heading", { name: "Working on your report" }, WAIT)).toBeInTheDocument();
    expect(document.querySelector(".is-scanning")).toBeNull();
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
    expect(await screen.findByRole("heading", { name: "Added to the rabble and My activity" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    fireEvent.click(await screen.findByRole("link", { name: "My activity" }));
    fireEvent.click(screen.getByText("Pothole in the bike lane"));
    const reports = within(await screen.findByRole("region", { name: "Reports" }));
    expect(reports.getByText("The bike lane is blocked by a deep pothole.")).toBeInTheDocument();
    expect(reports.getByText("3")).toBeInTheDocument();
    expect(screen.getByText(wholeText(/5 joined/))).toBeInTheDocument();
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
    // The seed gives the original report and the follow-up a photo each.
    expect(screen.getByLabelText("2 photos")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Join the rabble" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "File your own report?" })).getByRole("button", { name: "Not now" }));
    takeReportPhoto();

    expect(await screen.findByText("Location from the rabble", undefined, WAIT)).toBeInTheDocument();
    expect(screen.getByText("Shattuck & Rose")).toBeInTheDocument();
    expect(screen.getByText("Pothole in the bike lane")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Your photo" })).toBeInTheDocument();
    // A new photo was taken, so the rabble's photo was never fetched.
    expect(worker.calls.some((call) => call.startsWith("GET /api/data/photos/"))).toBe(false);
    expect(describePhoto).not.toHaveBeenCalled();
    expect(position).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Draft the report" }));
    fireEvent.click(await screen.findByRole("link", { name: "Copy and open the form" }));
    const sent = within(await screen.findByRole("dialog", { name: "Did you submit the form?" }, WAIT));
    fireEvent.click(sent.getByRole("button", { name: "Yes, I submitted it" }));
    fireEvent.click(await screen.findByRole("button", { name: "Done" }));
    const nearby = within(await screen.findByRole("region", { name: "Near you" }));
    const card = nearby.getByRole("button", { name: /Pothole in the bike lane/ });
    expect(within(card).getByLabelText("3 photos")).toBeInTheDocument();
    fireEvent.click(card);
    expect(await screen.findByLabelText("3 photos")).toBeInTheDocument();
  }, 10_000);
});

describe("Leaving a rabble or campaign (#82)", () => {
  it("Joined can't be tapped while a join is still saving, and opens the leave sheet once it has saved", async () => {
    await renderAt("/rabble/university-bus-shelter");
    fireEvent.click(screen.getByRole("button", { name: "Joined" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Leave this rabble?" })).getByRole("button", { name: "Leave rabble" }));
    await waitFor(() => expect(worker.calls).toContain("POST /api/data/leaves"));
    fireEvent.click(await screen.findByRole("button", { name: "Join the rabble" }));
    // The join is on its way: Joined shows, but as a plain tag.
    expect(screen.getByText("Joined")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Joined" })).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Joined" }));
    expect(screen.getByRole("dialog", { name: "Leave this rabble?" })).toBeInTheDocument();
  });

  it("holds the report sheet until the join's beat has played, while the page still takes taps", async () => {
    await renderAt("/rabble/shattuck-rose-pothole");
    // A browser plays the Joined chip's pop and check from ui.css; jsdom has no CSS, so stand one in.
    let finish!: () => void;
    const finished = new Promise<void>((resolve) => { finish = resolve; });
    HTMLElement.prototype.getAnimations = function (this: HTMLElement) {
      return (this.matches(".ui-joined") ? [{ playState: "running", pending: false, finished }] : []) as unknown as Animation[];
    };
    try {
      fireEvent.click(screen.getByRole("button", { name: "Join the rabble" }));
      expect(screen.getByText("Joined")).toBeInTheDocument();
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "File your own report" })).toBeEnabled();
      await act(async () => finish());
      expect(screen.getByRole("dialog", { name: "File your own report?" })).toBeInTheDocument();
    } finally {
      delete (HTMLElement.prototype as Partial<HTMLElement>).getAnimations;
    }
  });

  it("a tap during the join's beat answers the report sheet, so two sheets never stack", async () => {
    await renderAt("/rabble/shattuck-rose-pothole");
    const finished = new Promise<void>(() => {});
    HTMLElement.prototype.getAnimations = function (this: HTMLElement) {
      return (this.matches(".ui-joined") ? [{ playState: "running", pending: false, finished }] : []) as unknown as Animation[];
    };
    try {
      fireEvent.click(screen.getByRole("button", { name: "Join the rabble" }));
      fireEvent.click(screen.getByRole("button", { name: "File your own report" }));
      expect(screen.getAllByRole("dialog")).toHaveLength(1);
      expect(screen.getByRole("dialog", { name: "Photo for your report" })).toBeInTheDocument();
    } finally {
      delete (HTMLElement.prototype as Partial<HTMLElement>).getAnimations;
    }
  });

  it("Joined opens a sheet with Leave rabble and Cancel; Cancel keeps the join", async () => {
    await renderAt("/rabble/university-bus-shelter");
    expect(screen.getByText(wholeText(/3 joined/))).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Joined" }));
    const sheet = within(screen.getByRole("dialog", { name: "Leave this rabble?" }));
    expect(sheet.getByRole("button", { name: "Leave rabble" })).toBeInTheDocument();
    fireEvent.click(sheet.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Joined" })).toBeInTheDocument();
    expect(screen.getByText(wholeText(/3 joined/))).toBeInTheDocument();
    expect(worker.calls).not.toContain("POST /api/data/leaves");
  });

  it("Leave drops the count by one, offers Join again, and takes the rabble off My activity", async () => {
    const router = await renderAt("/rabble/university-bus-shelter");
    fireEvent.click(screen.getByRole("button", { name: "Joined" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Leave this rabble?" })).getByRole("button", { name: "Leave rabble" }));
    expect(screen.getByText(wholeText(/2 joined/))).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("You left the rabble");
    expect(screen.getByRole("button", { name: "Join the rabble" })).toBeInTheDocument();
    expect(screen.queryByText("Joined")).not.toBeInTheDocument();
    await waitFor(() => expect(worker.calls).toContain("POST /api/data/leaves"));
    // Still left once the Worker's answer has come back.
    const loads = () => worker.calls.filter((call) => call === "GET /api/data/problems/university-bus-shelter").length;
    await waitFor(() => expect(loads()).toBeGreaterThan(1));
    expect(screen.getByText(wholeText(/2 joined/))).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await router.navigate("/reports");
    const activity = within(await screen.findByRole("list", { name: "Your activity" }));
    expect(activity.queryByText("Bus shelter smashed")).not.toBeInTheDocument();
    expect(activity.getByText("Public restrooms open")).toBeInTheDocument();
  });

  it("after a Leave has played, a count that changes underneath shows at once, without the tick", async () => {
    await renderAt("/rabble/university-bus-shelter");
    fireEvent.click(screen.getByRole("button", { name: "Joined" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Leave this rabble?" })).getByRole("button", { name: "Leave rabble" }));
    await waitFor(() => expect(worker.calls).toContain("POST /api/data/leaves"));
    const count = () => screen.getByText(wholeText(/joined$/)).querySelector(".ui-swap-in");
    // The user's own change ticks.
    expect(count()).toHaveClass("is-entering");
    // Someone else joins, and the page fetches again when the app comes back into focus.
    worker.signIn("seed-priya");
    await fetch("/api/data/joins", { method: "POST", body: JSON.stringify({ kind: "Rabble", id: "university-bus-shelter" }) });
    worker.signIn("seed-sam");
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    expect(await screen.findByText(wholeText(/3 joined/))).toBeInTheDocument();
    expect(count()).not.toHaveClass("is-entering");
  });

  it("a rabble the user started, left, and joined again says they joined it", async () => {
    const router = await renderAt("/problem/milvia-graffiti");
    fireEvent.click(screen.getByRole("button", { name: "Start a rabble" }));
    expect(router.state.location.pathname).toBe("/rabble/milvia-graffiti");
    fireEvent.click(within(screen.getByRole("dialog", { name: "File your own report?" })).getByRole("button", { name: "Not now" }));
    fireEvent.click(await screen.findByRole("button", { name: "Joined" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Leave this rabble?" })).getByRole("button", { name: "Leave rabble" }));
    fireEvent.click(await screen.findByRole("button", { name: "Join the rabble" }));
    const prompt = within(await screen.findByRole("dialog", { name: "File your own report?" }));
    expect(prompt.getByText("You’ve joined the rabble.")).toBeInTheDocument();
  });

  it("stays left when the leave goes through but the reload after it fails, until a reload works (#88)", async () => {
    await renderAt("/rabble/university-bus-shelter");
    worker.setReadsDown(true);
    fireEvent.click(screen.getByRole("button", { name: "Joined" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Leave this rabble?" })).getByRole("button", { name: "Leave rabble" }));
    const loads = () => worker.calls.filter((call) => call === "GET /api/data/problems/university-bus-shelter").length;
    // The reload after the leave: a load of the rabble sent after the POST.
    await waitFor(() => expect(worker.calls.lastIndexOf("GET /api/data/problems/university-bus-shelter"))
      .toBeGreaterThan(worker.calls.indexOf("POST /api/data/leaves")));
    expect(worker.calls).toContain("POST /api/data/leaves");
    await new Promise((resolve) => setTimeout(resolve, 0));
    // The reload failed: still shown as left, not the join from before.
    expect(screen.getByText(wholeText(/2 joined/))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Join the rabble" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    // The app comes back into focus and the reload works: the Worker's data agrees.
    worker.setReadsDown(false);
    const again = loads();
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    await waitFor(() => expect(loads()).toBeGreaterThan(again));
    await waitFor(() => expect(screen.getByText(wholeText(/2 joined/))).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Join the rabble" })).toBeInTheDocument();
  });

  it("offers Leave once a join is saved, even when the reload after it fails (#88)", async () => {
    await renderAt("/rabble/shattuck-rose-pothole");
    worker.setReadsDown(true);
    fireEvent.click(screen.getByRole("button", { name: "Join the rabble" }));
    await waitFor(() => expect(worker.calls).toContain("POST /api/data/joins"));
    fireEvent.click(await screen.findByRole("button", { name: "Joined" }));
    expect(screen.getByRole("dialog", { name: "Leave this rabble?" })).toBeInTheDocument();
  });

  it("a refused leave says so on the page and keeps the join", async () => {
    await renderAt("/campaign/civic-center-restrooms");
    expect(screen.getByText(wholeText(/6 joined/))).toBeInTheDocument();
    worker.setDown(true);
    fireEvent.click(screen.getByRole("button", { name: "Joined" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Leave this campaign?" })).getByRole("button", { name: "Leave campaign" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("You didn’t leave. FixFinder couldn’t reach its server. Try again.");
    expect(screen.getByRole("button", { name: "Joined" })).toBeInTheDocument();
    expect(screen.getByText(wholeText(/6 joined/))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add comment" })).toBeInTheDocument();
  });

  it("names why a leave was refused when the Worker says the user's report is part of the rabble", () => {
    expect(refusalMessage("leave", { ok: false, reason: "error", status: 409, error: "has-report" }))
      .toBe("You didn’t leave. Your report is part of this rabble.");
  });

  it("a rabble you filed a report in offers no Leave, and says why in one line", async () => {
    await renderAt("/rabble/telegraph-streetlight");
    expect(screen.getByText("Joined")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Joined" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Leave/ })).not.toBeInTheDocument();
    expect(screen.getByText("Your report is part of this rabble, so you stay in it.")).toBeInTheDocument();
  });

  it("a campaign's starter can leave it, and the campaign stays", async () => {
    worker = fakeWorker({ user: "seed-marcus" });
    const router = await renderAt("/campaign/civic-center-restrooms");
    expect(screen.getByText(wholeText(/6 joined/))).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Joined" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Leave this campaign?" })).getByRole("button", { name: "Leave campaign" }));
    expect(screen.getByText(wholeText(/5 joined/))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Join campaign" })).toBeInTheDocument();
    await waitFor(() => expect(worker.calls).toContain("POST /api/data/leaves"));

    // Opened again, from the Worker's copy: the campaign and its comments stay, one member fewer.
    await router.navigate("/reports");
    await screen.findByRole("list", { name: "Your activity" });
    expect(screen.queryByText("Public restrooms open")).not.toBeInTheDocument();
    await router.navigate("/campaign/civic-center-restrooms");
    expect(await screen.findByRole("heading", { level: 1, name: "Public restrooms open" })).toBeInTheDocument();
    expect(await screen.findByText(wholeText(/5 joined/))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Join campaign" })).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Comments" })).getByText("4")).toBeInTheDocument();
  });
});

// Getting in plays sparks and a chime with the Joined beat (#131), on all four ways in, and only then.
describe("sparks and chime on getting in", () => {
  const sparks = () => document.querySelectorAll(".ui-sparks").length;

  it("Join the rabble on its page plays them once, and leaving plays only the soft fail cue", async () => {
    const audio = fakeAudio();
    await renderAt("/rabble/shattuck-rose-pothole");
    expect(sparks()).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "Join the rabble" }));
    expect(sparks()).toBe(1);
    expect(audio.chimes()).toBe(1);
    fireEvent.click(within(screen.getByRole("dialog", { name: "File your own report?" })).getByRole("button", { name: "Not now" }));
    audio.advance(1);
    fireEvent.click(await screen.findByRole("button", { name: "Joined" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Leave this rabble?" })).getByRole("button", { name: "Leave rabble" }));
    expect(audio.played()).toEqual(["join", "fail"]);
    expect(sparks()).toBe(0);
  });

  it("Join the rabble from Near you plays them on the page it opens, once", async () => {
    const audio = fakeAudio();
    const router = await renderAt("/");
    const feed = within(screen.getByRole("region", { name: "Near you" }));
    fireEvent.click(feed.getByRole("button", { name: /^Join the rabble: Pothole in the bike lane/ }));
    await screen.findByRole("dialog", { name: "File your own report?" });
    expect(router.state.location.pathname).toBe("/rabble/shattuck-rose-pothole");
    expect(sparks()).toBe(1);
    expect(audio.chimes()).toBe(1);
  });

  it("Join campaign plays them, on its page and on its Near you card", async () => {
    const audio = fakeAudio();
    worker = fakeWorker({ user: "seed-marcus" });
    const router = await renderAt("/campaign/civic-center-restrooms");
    fireEvent.click(screen.getByRole("button", { name: "Joined" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Leave this campaign?" })).getByRole("button", { name: "Leave campaign" }));
    expect(audio.chimes()).toBe(0);
    await waitFor(() => expect(worker.calls).toContain("POST /api/data/leaves"));
    fireEvent.click(screen.getByRole("button", { name: "Join campaign" }));
    expect(sparks()).toBe(1);
    expect(audio.chimes()).toBe(1);

    audio.advance(1);
    await router.navigate("/");
    const feed = within(await screen.findByRole("region", { name: "Near you" }));
    expect(sparks()).toBe(0);
    fireEvent.click(feed.getByRole("button", { name: /^Join campaign:/ }));
    expect(sparks()).toBe(1);
    expect(audio.chimes()).toBe(2);
  });

  it("Start a rabble plays them on the rabble's page, and a reload plays neither", async () => {
    const audio = fakeAudio();
    const router = await renderAt("/problem/milvia-graffiti");
    fireEvent.click(await screen.findByRole("button", { name: "Start a rabble" }));
    expect(router.state.location.pathname).toBe("/rabble/milvia-graffiti");
    expect(sparks()).toBe(1);
    expect(audio.chimes()).toBe(1);

    audio.advance(1);
    await router.navigate("/reports");
    await screen.findByRole("list", { name: "Your activity" });
    await router.navigate("/rabble/milvia-graffiti");
    expect(await screen.findByRole("button", { name: "Joined" })).toBeInTheDocument();
    expect(sparks()).toBe(0);
    expect(audio.chimes()).toBe(1);
  });

  it("Start a campaign plays them on its Near you card once, and coming back to Home plays neither", async () => {
    const audio = fakeAudio();
    const router = await renderAt("/campaign/new");
    fireEvent.change(screen.getByRole("textbox", { name: "What do you want here?" }), { target: { value: "A bench at the playground" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Location" }), { target: { value: "Cedar Rose Park" } });
    fireEvent.click(screen.getByRole("button", { name: "Start a campaign" }));
    const feed = within(await screen.findByRole("region", { name: "Near you" }));
    const card = feed.getByRole("button", { name: /A bench at the playground/ }).closest<HTMLElement>('[role="listitem"]')!;
    expect(card.querySelector(".ui-sparks")).not.toBeNull();
    expect(sparks()).toBe(1);
    expect(audio.chimes()).toBe(1);
    // Read once: the history entry no longer carries it, so a reload or Back doesn't play it again.
    expect(router.state.location.state).toBeNull();

    audio.advance(1);
    await router.navigate("/reports");
    await screen.findByRole("list", { name: "Your activity" });
    await router.navigate("/");
    await screen.findByRole("region", { name: "Near you" });
    expect(sparks()).toBe(0);
    expect(audio.chimes()).toBe(1);
  });

  it("a page opened already joined plays neither", async () => {
    const audio = fakeAudio();
    fireEvent.click(document.body);
    worker = fakeWorker({ user: "seed-marcus" });
    await renderAt("/campaign/civic-center-restrooms");
    expect(screen.getByRole("button", { name: "Joined" })).toBeInTheDocument();
    expect(sparks()).toBe(0);
    expect(audio.chimes()).toBe(0);
  });
});

// The soft fail cue (#134) on leaving and on an action the Worker refused, played where it happens: once, and never
// when the page shows again.
describe("the fail cue", () => {
  it("a refused join plays join, then fail when the Worker refuses it, and coming back plays nothing", async () => {
    const audio = fakeAudio();
    const router = await renderAt("/rabble/shattuck-rose-pothole");
    worker.setDown(true);
    fireEvent.click(screen.getByRole("button", { name: "Join the rabble" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("You weren’t added.");
    expect(audio.played()).toEqual(["join", "fail"]);

    audio.advance(1);
    worker.setDown(false);
    await router.navigate("/reports");
    await screen.findByRole("main");
    await router.navigate("/rabble/shattuck-rose-pothole");
    // Waits for the page to settle; the button can be replaced while the data reloads.
    await waitFor(() => expect(screen.getByRole("button", { name: "Join the rabble" })).toBeInTheDocument());
    expect(audio.played()).toEqual(["join", "fail"]);
  });

  it("a refused leave plays fail once: at the tap, not again when the refusal comes back", async () => {
    const audio = fakeAudio();
    await renderAt("/campaign/civic-center-restrooms");
    worker.setDown(true);
    fireEvent.click(screen.getByRole("button", { name: "Joined" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Leave this campaign?" })).getByRole("button", { name: "Leave campaign" }));
    expect(audio.played()).toEqual(["fail"]);
    // The refusal comes back from the network, later than the same cue's 400 ms guard.
    audio.advance(1);
    await screen.findByRole("alert");
    expect(audio.played()).toEqual(["fail"]);
  });
});

// Undo in the Leave toast takes a mistaken Leave back, settled or not (#137, Nielsen 3).
describe("Undo after leaving", () => {
  const toast = () => within(screen.getByText(/^You left the (rabble|campaign)$/).closest(".ui-toast") as HTMLElement);

  it("re-joins a settled rabble, where Join is hidden, and offers Leave again", async () => {
    // Sam is in the bus shelter rabble and has no report in it (seed); a Resolved update settles it.
    await renderAt("/rabble/university-bus-shelter");
    fireEvent.click(screen.getByRole("button", { name: "Add update" }));
    const form = within(screen.getByRole("dialog", { name: "Add update" }));
    fireEvent.click(form.getByRole("button", { name: "Resolved" }));
    fireEvent.click(form.getByRole("button", { name: "Submit update" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Add update" })).not.toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: "Joined" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Leave this rabble?" })).getByRole("button", { name: "Leave rabble" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Joined" })).not.toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "Join the rabble" })).not.toBeInTheDocument();

    fireEvent.click(toast().getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(worker.calls).toContain("POST /api/data/joins"));
    expect(worker.calls.lastIndexOf("POST /api/data/joins")).toBeGreaterThan(worker.calls.indexOf("POST /api/data/leaves"));
    fireEvent.click(await screen.findByRole("button", { name: "Joined" }));
    expect(screen.getByRole("dialog", { name: "Leave this rabble?" })).toBeInTheDocument();
  });

  it("re-joins a campaign: the count comes back and Leave is offered again", async () => {
    await renderAt("/campaign/civic-center-restrooms");
    expect(screen.getByText(wholeText(/6 joined/))).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Joined" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Leave this campaign?" })).getByRole("button", { name: "Leave campaign" }));
    expect(screen.getByText(wholeText(/5 joined/))).toBeInTheDocument();

    fireEvent.click(toast().getByRole("button", { name: "Undo" }));
    expect(screen.queryByText("You left the campaign")).not.toBeInTheDocument();
    expect(screen.getByText(wholeText(/6 joined/))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add comment" })).toBeInTheDocument();
    await waitFor(() => expect(worker.calls).toContain("POST /api/data/joins"));
    expect(worker.calls.lastIndexOf("POST /api/data/joins")).toBeGreaterThan(worker.calls.indexOf("POST /api/data/leaves"));
    fireEvent.click(await screen.findByRole("button", { name: "Joined" }));
    expect(screen.getByRole("dialog", { name: "Leave this campaign?" })).toBeInTheDocument();
  });

  it("sends Undo's join only once the Worker has answered the leave", async () => {
    await renderAt("/campaign/civic-center-restrooms");
    const answer = vi.mocked(fetch).getMockImplementation()!;
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    vi.mocked(fetch).mockImplementation(async (input, init) => {
      if (init?.method === "POST" && String(input).endsWith("/api/data/leaves")) await held;
      return answer(input, init);
    });
    fireEvent.click(screen.getByRole("button", { name: "Joined" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Leave this campaign?" })).getByRole("button", { name: "Leave campaign" }));
    fireEvent.click(toast().getByRole("button", { name: "Undo" }));
    // Joined shows at once, but the join waits for the leave.
    expect(screen.getByText(wholeText(/6 joined/))).toBeInTheDocument();
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(worker.calls).not.toContain("POST /api/data/joins");
    release();
    await waitFor(() => expect(worker.calls).toContain("POST /api/data/joins"));
    expect(worker.calls.indexOf("POST /api/data/joins")).toBeGreaterThan(worker.calls.indexOf("POST /api/data/leaves"));
    fireEvent.click(await screen.findByRole("button", { name: "Joined" }));
    expect(screen.getByRole("dialog", { name: "Leave this campaign?" })).toBeInTheDocument();
  });

  it("sends no join when the leave it undoes didn't go through", async () => {
    await renderAt("/campaign/civic-center-restrooms");
    worker.setDown(true);
    fireEvent.click(screen.getByRole("button", { name: "Joined" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Leave this campaign?" })).getByRole("button", { name: "Leave campaign" }));
    fireEvent.click(toast().getByRole("button", { name: "Undo" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("You didn’t leave.");
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(worker.calls).not.toContain("POST /api/data/joins");
    expect(screen.getByText(wholeText(/6 joined/))).toBeInTheDocument();
  });

  it("after a failed leave and Undo, the count follows the Worker again", async () => {
    await renderAt("/campaign/civic-center-restrooms");
    worker.setDown(true);
    fireEvent.click(screen.getByRole("button", { name: "Joined" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Leave this campaign?" })).getByRole("button", { name: "Leave campaign" }));
    fireEvent.click(toast().getByRole("button", { name: "Undo" }));
    await screen.findByRole("alert");
    // Someone else joins, and the app comes back into focus.
    worker.setDown(false);
    worker.signIn("seed-lena");
    await fetch("/api/data/joins", { method: "POST", body: JSON.stringify({ kind: "Campaign", id: "civic-center-restrooms" }) });
    worker.signIn("seed-sam");
    act(() => void window.dispatchEvent(new Event("focus")));
    expect(await screen.findByText(wholeText(/7 joined/))).toBeInTheDocument();
  });

  it("a leave refused before Undo is tapped takes its toast down and sends no join", async () => {
    await renderAt("/campaign/civic-center-restrooms");
    worker.setDown(true);
    fireEvent.click(screen.getByRole("button", { name: "Joined" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Leave this campaign?" })).getByRole("button", { name: "Leave campaign" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("You didn’t leave.");
    await waitFor(() => expect(screen.queryByText("You left the campaign")).not.toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();
    expect(worker.calls).not.toContain("POST /api/data/joins");
    expect(screen.getByText(wholeText(/6 joined/))).toBeInTheDocument();
  });

  it("without Undo, a leave refused for sign-in asks to sign in", async () => {
    await renderAt("/campaign/civic-center-restrooms");
    worker.signIn(null);
    fireEvent.click(screen.getByRole("button", { name: "Joined" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Leave this campaign?" })).getByRole("button", { name: "Leave campaign" }));
    expect(await screen.findByRole("dialog", { name: "Sign in to continue" })).toBeInTheDocument();
  });

  it("Undo drops a leave waiting on sign-in, so signing in can't send it", async () => {
    await renderAt("/campaign/civic-center-restrooms");
    worker.signIn(null);
    fireEvent.click(screen.getByRole("button", { name: "Joined" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Leave this campaign?" })).getByRole("button", { name: "Leave campaign" }));
    fireEvent.click(toast().getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(worker.calls).toContain("POST /api/data/leaves"));
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Sign in to continue" })).not.toBeInTheDocument());
    expect(worker.calls).not.toContain("POST /api/data/joins");
    expect(screen.getByText(wholeText(/6 joined/))).toBeInTheDocument();
  });

  it("restores quietly: no sparks and no join chime, only Leave's soft fail cue", async () => {
    const audio = fakeAudio();
    await renderAt("/campaign/civic-center-restrooms");
    fireEvent.click(screen.getByRole("button", { name: "Joined" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Leave this campaign?" })).getByRole("button", { name: "Leave campaign" }));
    fireEvent.click(toast().getByRole("button", { name: "Undo" }));
    await screen.findByRole("button", { name: "Joined" });
    expect(document.querySelectorAll(".ui-sparks")).toHaveLength(0);
    expect(audio.played()).toEqual(["fail"]);
  });
});
