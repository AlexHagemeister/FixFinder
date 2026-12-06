import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { wholeText } from "../test/text.ts";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { routes } from "../routes.tsx";
import { PROBLEMS } from "../../scripts/seed-data.ts";
import { formatDate } from "../rabbles/updates.ts";
import { fakeWorker } from "../test/fake-worker.ts";

// Home against a stand-in Worker serving the seed data, signed in as Sam Park (seed-sam) unless a test says otherwise.
beforeEach(() => {
  fakeWorker();
});

async function renderHome() {
  const router = createMemoryRouter(routes, { initialEntries: ["/"] });
  render(<RouterProvider router={router} />);
  // App start first looks for a saved photo (none here: jsdom has no IndexedDB), so Home appears a moment later.
  await screen.findByRole("heading", { level: 1, name: "See something broken?" });
  // Then the sections, once the Worker answers (or the notice that it can't be reached).
  await screen.findByRole("region", { name: /^(Near you|Can’t reach FixFinder)$/ });
  return router;
}

/** A Near you card's own button, not its action button, which is named "<action>: <title>". */
const feedCardNamed = (title: string) => new RegExp(`^(?!(Start a rabble|Join the rabble|Join campaign): ).*${title}`);

/** A seeded problem, so a test can expect the dates the seed gave it (they count back from the day the tests run). */
const seedProblem = (id: string) => PROBLEMS.find((problem) => problem.id === id)!;

describe("Home", () => {
  it('renders at "/" with its title and the camera button', async () => {
    await renderHome();

    expect(screen.getByRole("heading", { level: 1, name: "See something broken?" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add a photo" })).toBeEnabled();
  });

  it("opens both ways to start a report from the camera button, with Take a photo last, nearest the thumb", async () => {
    await renderHome();

    expect(screen.queryByRole("button", { name: "Take a photo" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add a photo" }));
    const take = screen.getByRole("button", { name: "Take a photo" });
    const choose = screen.getByRole("button", { name: "Choose a photo" });
    expect(choose.compareDocumentPosition(take) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("opens the camera from Take a photo and the photo picker from Choose a photo", async () => {
    await renderHome();
    const clicked: HTMLInputElement[] = [];
    const click = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(function (this: HTMLInputElement) {
      clicked.push(this);
    });

    fireEvent.click(screen.getByRole("button", { name: "Add a photo" }));
    fireEvent.click(screen.getByRole("button", { name: "Take a photo" }));
    fireEvent.click(screen.getByRole("button", { name: "Add a photo" }));
    fireEvent.click(screen.getByRole("button", { name: "Choose a photo" }));
    click.mockRestore();

    expect(clicked).toHaveLength(2);
    const [camera, library] = clicked;
    expect(camera).toHaveAttribute("accept", "image/*");
    expect(camera).toHaveAttribute("capture", "environment");
    expect(library).toHaveAttribute("accept", "image/*");
    expect(library).not.toHaveAttribute("capture");
  });

  it("signed out, Your latest reports invites sign-in instead of showing reports", async () => {
    fakeWorker({ user: null });
    await renderHome();

    const latest = within(await screen.findByRole("region", { name: "Your latest reports" }));
    expect(await latest.findByText("Sign in to see your reports")).toBeInTheDocument();
    expect(latest.getByRole("button", { name: "Sign in with Google" })).toBeInTheDocument();
    expect(latest.queryByRole("button", { name: /Fallen street sign/ })).not.toBeInTheDocument();
    expect(screen.queryByText("Sample")).not.toBeInTheDocument();
    // Near you is everyone's, signed in or not.
    expect(within(screen.getByRole("region", { name: "Near you" })).getByText("Graffiti by the bus stop")).toBeInTheDocument();
  });

  it("says when it can't reach its data, never showing sample content, and recovers on Try again", async () => {
    const worker = fakeWorker();
    worker.setDown(true);
    await renderHome();

    const notice = within(await screen.findByRole("region", { name: "Can’t reach FixFinder" }));
    expect(notice.getByText("FixFinder can’t reach its data right now")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Near you" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Your latest reports" })).not.toBeInTheDocument();
    expect(screen.queryByText("Sample")).not.toBeInTheDocument();

    worker.setDown(false);
    fireEvent.click(notice.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("region", { name: "Near you" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Can’t reach FixFinder" })).not.toBeInTheDocument();
  });

  it("signed out, a report's own page goes to My activity, since only your own reports open there", async () => {
    fakeWorker({ user: null });
    const router = createMemoryRouter(routes, { initialEntries: ["/reports/hearst-street-sign"] });
    render(<RouterProvider router={router} />);
    expect(await screen.findByText("Sign in to see your activity")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/reports");
  });

  it("shows its sections under their headings, with no Sample chip", async () => {
    await renderHome();
    expect(screen.queryByText("Sample")).not.toBeInTheDocument();

    for (const name of ["Your latest reports", "Near you", "Is this still there?"]) {
      const section = screen.getByRole("region", { name });
      expect(within(section).getByRole("heading", { level: 2, name })).toBeInTheDocument();
    }
  });

  it("asks Is this still there? above the long Near you feed", async () => {
    await renderHome();
    const check = screen.getByRole("region", { name: "Is this still there?" });
    const nearby = screen.getByRole("region", { name: "Near you" });
    expect(check.compareDocumentPosition(nearby) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("opens My activity from See all your reports", async () => {
    const router = await renderHome();

    fireEvent.click(screen.getByRole("link", { name: "See all your reports" }));
    expect(await screen.findByRole("heading", { level: 1, name: "My activity" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/reports");
  });

  it("locks preset updates and remembers the Other draft until the editor closes", async () => {
    await renderHome();

    const check = within(screen.getByRole("region", { name: "Is this still there?" }));
    expect(check.queryByRole("button", { name: "Still there" })).not.toBeInTheDocument();
    expect(check.queryByRole("button", { name: "Resolved" })).not.toBeInTheDocument();
    const addUpdate = check.getByRole("button", { name: "Add update" });
    expect(addUpdate.closest(".ui-row")).toHaveTextContent("Graffiti");
    fireEvent.click(addUpdate);
    const editor = within(screen.getByRole("dialog", { name: "Add update" }));
    const textbox = editor.getByRole("textbox", { name: "What did you see?" });
    const resolved = editor.getByRole("checkbox", { name: "Mark as resolved" });
    const resolvedChoice = editor.getByRole("button", { name: "Resolved" });
    const otherChoice = editor.getByRole("button", { name: "Other" });
    expect(otherChoice).toHaveAttribute("aria-pressed", "true");
    expect(textbox).toBeEnabled();
    expect(resolved).toBeEnabled();
    expect(editor.getByRole("button", { name: "Submit update" })).toBeDisabled();
    fireEvent.click(resolvedChoice);
    expect(resolvedChoice).toHaveAttribute("aria-pressed", "true");
    expect(textbox).toHaveValue("Resolved");
    expect(textbox).toBeDisabled();
    expect(resolved).toBeChecked();
    expect(resolved).toBeDisabled();

    fireEvent.click(otherChoice);
    expect(textbox).toBeEnabled();
    expect(resolved).toBeEnabled();
    fireEvent.change(textbox, { target: { value: "I checked the wall today." } });
    fireEvent.click(resolved);
    fireEvent.click(editor.getByRole("button", { name: "Still there" }));
    expect(textbox).toHaveValue("Still there");
    expect(textbox).toBeDisabled();
    expect(resolved).not.toBeChecked();
    expect(resolved).toBeDisabled();
    fireEvent.click(otherChoice);
    expect(otherChoice).toHaveAttribute("aria-pressed", "true");
    expect(textbox).toHaveValue("I checked the wall today.");
    expect(resolved).toBeChecked();

    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(check.getByRole("button", { name: "Add update" }));
    const reopened = within(screen.getByRole("dialog", { name: "Add update" }));
    expect(reopened.getByRole("button", { name: "Other" })).toHaveAttribute("aria-pressed", "true");
    expect(reopened.getByRole("textbox", { name: "What did you see?" })).toHaveValue("");
    expect(reopened.getByRole("checkbox", { name: "Mark as resolved" })).not.toBeChecked();

    fireEvent.click(reopened.getByRole("button", { name: "Resolved" }));
    fireEvent.click(reopened.getByRole("button", { name: "Submit update" }));
    expect(check.getByRole("status")).toHaveTextContent("Thanks for checking. Update saved.");
    const undo = check.getByRole("button", { name: "Undo" });
    expect(undo).toHaveClass("is-inverse");
    expect(check.queryByRole("button", { name: "Add update" })).not.toBeInTheDocument();
    expect(check.queryByText(/^Resolved · You/)).not.toBeInTheDocument();
    fireEvent.click(undo);
    expect(check.queryByRole("status")).not.toBeInTheDocument();
    expect(check.getByRole("button", { name: "Add update" })).toBeInTheDocument();
    fireEvent.click(check.getByRole("button", { name: /^Graffiti/ }));
    const timeline = within(await screen.findByRole("region", { name: "Report status" }));
    expect(timeline.queryByText("Resolved")).not.toBeInTheDocument();
  });

  it("stops asking Is this still there? once you report it resolved, and asks again after Undo", async () => {
    await renderHome();
    const check = within(screen.getByRole("region", { name: "Is this still there?" }));
    expect(check.getByText(/· reported /)).toBeInTheDocument();

    fireEvent.click(check.getByRole("button", { name: "Add update" }));
    const editor = within(screen.getByRole("dialog", { name: "Add update" }));
    fireEvent.click(editor.getByRole("button", { name: "Resolved" }));
    fireEvent.click(editor.getByRole("button", { name: "Submit update" }));
    expect(check.getByText(/Reported resolved/)).toBeInTheDocument();
    expect(check.queryByText(/· reported /)).not.toBeInTheDocument();

    fireEvent.click(check.getByRole("button", { name: "Undo" }));
    expect(check.getByText(/· reported /)).toBeInTheDocument();
  });

  it("keeps the answered Is this still there? row, with Undo, until you leave Home, then asks about the next problem", async () => {
    const worker = fakeWorker({ user: null });
    await renderHome();
    const check = () => within(screen.getByRole("region", { name: "Is this still there?" }));
    const askedTitle = () => check().getByRole("button", { name: /reported|Reported resolved/ }).textContent;
    const first = askedTitle();

    fireEvent.click(check().getByRole("button", { name: "Add update" }));
    const editor = within(screen.getByRole("dialog", { name: "Add update" }));
    fireEvent.click(editor.getByRole("button", { name: "Still there" }));
    fireEvent.click(editor.getByRole("button", { name: "Submit update" }));
    // The reload after the save brings the Worker's next pick; the answered row stays, with Undo and the confirmation.
    const feedLoads = () => worker.calls.filter((call) => call === "GET /api/data/feed").length;
    const before = feedLoads();
    await waitFor(() => expect(feedLoads()).toBeGreaterThan(before));
    await act(async () => {});
    expect(askedTitle()).toBe(first);
    expect(check().getByRole("button", { name: "Undo" })).toBeInTheDocument();
    expect(check().getByRole("status")).toHaveTextContent("Thanks for checking. Update saved.");

    // Undo keeps the same row, with Add update back on it.
    fireEvent.click(check().getByRole("button", { name: "Undo" }));
    expect(askedTitle()).toBe(first);
    expect(check().getByRole("button", { name: "Add update" })).toBeInTheDocument();

    // Answer again, leave Home, and come back: the next problem.
    fireEvent.click(check().getByRole("button", { name: "Add update" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Add update" })).getByRole("button", { name: "Still there" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "Add update" })).getByRole("button", { name: "Submit update" }));
    await waitFor(() => expect(feedLoads()).toBeGreaterThan(before + 1));
    fireEvent.click(screen.getByRole("link", { name: "My activity" }));
    await screen.findByRole("heading", { name: "My activity" });
    fireEvent.click(screen.getByRole("link", { name: "Home" }));
    await waitFor(() => expect(askedTitle()).not.toBe(first));
    expect(check().getByRole("button", { name: "Add update" })).toBeInTheDocument();
  });

  it("keeps a problem update from Home in date order after starting a rabble", async () => {
    await renderHome();
    const prompt = within(screen.getByRole("region", { name: "Is this still there?" }));
    fireEvent.click(prompt.getByRole("button", { name: "Add update" }));
    const editor = within(screen.getByRole("dialog", { name: "Add update" }));
    fireEvent.click(editor.getByRole("button", { name: "Other" }));
    fireEvent.change(editor.getByRole("textbox", { name: "What did you see?" }), { target: { value: "The wall was cleaned this morning." } });
    fireEvent.click(editor.getByRole("button", { name: "Submit update" }));
    fireEvent.click(prompt.getByRole("button", { name: /^Graffiti/ }));
    const status = within(await screen.findByRole("region", { name: "Report status" }));
    // Only what FixFinder knows: where the report went, then the newest problem update. No steps.
    expect(status.queryAllByRole("listitem")).toHaveLength(0);
    expect(status.getByText(/^Sent to /)).toBeInTheDocument();
    expect(status.getByText("The wall was cleaned this morning.")).toBeInTheDocument();
    expect(status.queryByText("Someone washed part of the wall.")).not.toBeInTheDocument();
    // Problem updates carry no author (issue #74): the byline is the date alone.
    expect(status.getByText("The wall was cleaned this morning.").nextElementSibling).toHaveTextContent(/^[A-Z][a-z]{2} \d{1,2}\s*$/);
    fireEvent.click(screen.getByRole("button", { name: "Start a rabble" }));
    fireEvent.click(within(await screen.findByRole("dialog", { name: "File your own report?" })).getByRole("button", { name: "Not now" }));
    expect(screen.queryByRole("heading", { name: "Spot a new change?" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add update" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Problem updates" }));
    expect(await screen.findByRole("heading", { name: "Problem updates" })).toBeInTheDocument();
    const entries = screen.getAllByRole("listitem");
    expect(entries[0]).toHaveTextContent("Report filed");
    expect(entries[1]).toHaveTextContent("Someone washed part of the wall.");
    expect(entries.at(-1)).toHaveTextContent("The wall was cleaned this morning.");
    expect(screen.getByText("The wall was cleaned this morning.")).toBeInTheDocument();
    // The original report names who filed it; problem updates name no one.
    expect(screen.getByText(/Lena O./)).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Comments" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Rabble" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(await screen.findByRole("region", { name: "Report status" })).toBeInTheDocument();
  });

  it("shows Reported resolved only while the newest update is marked Resolved", async () => {
    await renderHome();
    // From Near you: once Graffiti has a fresh update, Is this still there? moves on to another problem.
    const openProblem = () => {
      const feed = within(screen.getByRole("region", { name: "Near you" }));
      fireEvent.click(feed.getByRole("button", { name: feedCardNamed("Graffiti by the bus stop") }));
    };
    const item = (status: ReturnType<typeof within>, text: string) => status.getByText(text).closest(".ui-status-item");
    expect(within(screen.getByRole("region", { name: "Is this still there?" })).getByText(/^Graffiti/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add update" }));
    const check = within(screen.getByRole("dialog", { name: "Add update" }));
    fireEvent.click(check.getByRole("button", { name: "Still there" }));
    fireEvent.click(check.getByRole("button", { name: "Submit update" }));
    openProblem();
    let status = within(await screen.findByRole("region", { name: "Report status" }));
    expect(item(status, "Still there")).not.toHaveClass("is-ok");
    expect(status.queryByRole("img", { name: "Reported resolved" })).not.toBeInTheDocument();

    fireEvent.click(status.getByRole("button", { name: "Add update" }));
    const editor = within(screen.getByRole("dialog", { name: "Add update" }));
    fireEvent.click(editor.getByRole("button", { name: "Other" }));
    fireEvent.change(editor.getByRole("textbox", { name: "What did you see?" }), { target: { value: "The wall has been repainted." } });
    fireEvent.click(editor.getByRole("checkbox", { name: "Mark as resolved" }));
    fireEvent.click(editor.getByRole("button", { name: "Submit update" }));
    expect(item(status, "The wall has been repainted.")).toHaveClass("is-ok");
    expect(status.getByRole("img", { name: "Reported resolved" })).toBeInTheDocument();
    expect(status.queryByText("Still there")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    openProblem();
    status = within(await screen.findByRole("region", { name: "Report status" }));
    fireEvent.click(status.getByRole("button", { name: "Add update" }));
    const nextUpdate = within(screen.getByRole("dialog", { name: "Add update" }));
    fireEvent.click(nextUpdate.getByRole("button", { name: "Other" }));
    expect(nextUpdate.getByRole("checkbox", { name: "Mark as resolved" })).not.toBeChecked();
    fireEvent.change(nextUpdate.getByRole("textbox", { name: "What did you see?" }), { target: { value: "New tags appeared on the wall." } });
    fireEvent.click(nextUpdate.getByRole("button", { name: "Submit update" }));
    expect(item(status, "New tags appeared on the wall.")).not.toHaveClass("is-ok");
    expect(status.queryByRole("img", { name: "Reported resolved" })).not.toBeInTheDocument();
    const undo = status.getByRole("button", { name: "Undo" });
    const confirmation = status.getByRole("status");
    expect(undo).toHaveClass("is-inverse");
    expect(undo.compareDocumentPosition(confirmation) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(undo);
    expect(status.getByRole("button", { name: "Add update" })).toBeInTheDocument();
    expect(status.queryByRole("status")).not.toBeInTheDocument();
    expect(item(status, "The wall has been repainted.")).toHaveClass("is-ok");

    fireEvent.click(status.getByRole("link", { name: "Problem updates" }));
    expect(await screen.findByText("The wall has been repainted.")).toBeInTheDocument();
    expect(screen.queryByText("New tags appeared on the wall.")).not.toBeInTheDocument();
  });

  it("shows a Resolved update with a checkmark and its own byline in Your latest reports", async () => {
    await renderHome();
    const reports = within(screen.getByRole("region", { name: "Your latest reports" }));
    const resolved = within(reports.getByRole("button", { name: /Fallen street sign/ }));
    const message = resolved.getByText("The street sign is back on its post.");
    expect(resolved.getByRole("img", { name: "Reported resolved" })).toBeInTheDocument();
    expect(message.closest(".ui-status-item")).toHaveClass("is-ok");
    // Problem updates carry no author: the byline is the date alone.
    expect(message.nextElementSibling).toHaveTextContent(new RegExp(`^${formatDate(seedProblem("hearst-street-sign").updates[0]!.at)}$`));
    // The card tells the same story as the report's page: where it was sent, then the latest update.
    expect(resolved.getByText("Sent to Berkeley Public Works").nextElementSibling).toHaveTextContent(/^[A-Z][a-z]{2} \d{1,2}$/);
    const pothole = within(reports.getByRole("button", { name: /Pothole/ }));
    expect(pothole.queryByRole("img", { name: "Reported resolved" })).not.toBeInTheDocument();
    expect(pothole.getByText(/^Sent to /)).toBeInTheDocument();
  });

  it("opens a latest report on its own page, and Back returns to Home", async () => {
    const router = await renderHome();

    fireEvent.click(within(screen.getByRole("region", { name: "Your latest reports" })).getByRole("button", { name: /Fallen street sign/ }));
    expect(await screen.findByRole("heading", { level: 1, name: "Fallen street sign" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/reports/hearst-street-sign");
    expect(screen.queryByText(/Case number/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    expect(await screen.findByRole("heading", { level: 1, name: "See something broken?" })).toBeInTheDocument();
  });

  it("opens a problem near you and the Is this still there? problem on their own pages", async () => {
    const router = await renderHome();

    const feed = within(screen.getByRole("region", { name: "Near you" }));
    fireEvent.click(feed.getByRole("button", { name: feedCardNamed("Sidewalk lifted by roots") }));
    expect(await screen.findByText("Sidewalk lifted by roots")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/rabble/vine-sidewalk");

    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    const checkNearby = within(await screen.findByRole("region", { name: "Is this still there?" }));
    fireEvent.click(checkNearby.getByRole("button", { name: /^Graffiti/ }));
    expect(await screen.findByText("Graffiti by the bus stop")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/problem/milvia-graffiti");
  });

  it("leaves the user's own problems out of Near you, but keeps their rabbles and campaigns", async () => {
    await renderHome();
    const feed = within(screen.getByRole("region", { name: "Near you" }));
    // Sam reported the Shattuck pothole and the Fallen street sign (seed): they show in Your latest reports, not here.
    expect(feed.queryByRole("button", { name: feedCardNamed("Pothole.*2160 Shattuck") })).not.toBeInTheDocument();
    expect(feed.queryByRole("button", { name: feedCardNamed("Fallen street sign") })).not.toBeInTheDocument();
    const latest = within(screen.getByRole("region", { name: "Your latest reports" }));
    expect(latest.getByRole("button", { name: /2160 Shattuck Ave/ })).toBeInTheDocument();
    // The streetlight rabble he reported into, the bus shelter rabble he joined, and the restrooms campaign he joined stay.
    const rabble = feed.getByRole("button", { name: feedCardNamed("Streetlight out") }).closest<HTMLElement>('[role="listitem"]')!;
    expect(within(rabble).getByText("Your report")).toBeInTheDocument();
    expect(feed.getByRole("button", { name: feedCardNamed("Bus shelter smashed") })).toBeInTheDocument();
    expect(feed.getByRole("button", { name: feedCardNamed("Public restrooms open") })).toBeInTheDocument();
    // Someone else's problem still offers Start a rabble, with no Your report chip.
    const others = feed.getByRole("button", { name: feedCardNamed("Graffiti by the bus stop") }).closest<HTMLElement>('[role="listitem"]')!;
    expect(within(others).queryByText("Your report")).not.toBeInTheDocument();
    expect(feed.getByRole("button", { name: "Start a rabble: Graffiti by the bus stop" })).toBeInTheDocument();
  });

  it("signed out, Near you still lists every nearby problem, Sam's included", async () => {
    fakeWorker({ user: null });
    await renderHome();
    const feed = within(screen.getByRole("region", { name: "Near you" }));
    expect(feed.getByRole("button", { name: "Start a rabble: Pothole" })).toBeInTheDocument();
    expect(feed.getByRole("button", { name: feedCardNamed("Fallen street sign") })).toBeInTheDocument();
    expect(feed.queryByText("Your report")).not.toBeInTheDocument();
  });

  it("offers no Start a rabble on a settled problem, signed in or out, and its card still opens the problem", async () => {
    // The Fallen street sign was resolved 2 days ago (seed), and it isn't Maya's report.
    for (const user of ["seed-maya", null]) {
      fakeWorker({ user });
      const router = await renderHome();
      const feed = within(screen.getByRole("region", { name: "Near you" }));
      const card = feed.getByRole("button", { name: feedCardNamed("Fallen street sign") }).closest<HTMLElement>('[role="listitem"]')!;
      expect(within(card).getByText("Resolved")).toBeInTheDocument();
      expect(within(card).queryByRole("button", { name: /^Start a rabble/ })).not.toBeInTheDocument();
      // Someone else's problem that isn't settled still offers it.
      expect(feed.getByRole("button", { name: "Start a rabble: Graffiti by the bus stop" })).toBeInTheDocument();
      fireEvent.click(within(card).getByRole("button", { name: feedCardNamed("Fallen street sign") }));
      expect(router.state.location.pathname).toBe("/problem/hearst-street-sign");
      cleanup();
    }
  });

  it("starts a rabble from its Near you card and offers the optional report", async () => {
    const router = await renderHome();
    const feed = within(screen.getByRole("region", { name: "Near you" }));
    fireEvent.click(feed.getByRole("button", { name: "Start a rabble: Graffiti by the bus stop" }));
    const prompt = within(await screen.findByRole("dialog", { name: "File your own report?" }));
    expect(router.state.location.pathname).toBe("/rabble/milvia-graffiti");
    expect(prompt.queryByRole("textbox")).not.toBeInTheDocument();
    fireEvent.click(prompt.getByRole("button", { name: "Not now" }));
    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    const updatedFeed = within(await screen.findByRole("region", { name: "Near you" }));
    const card = updatedFeed.getByRole("button", { name: feedCardNamed("Graffiti by the bus stop") }).closest<HTMLElement>('[role="listitem"]')!;
    expect(within(card).getByText(wholeText("2 joined"))).toBeInTheDocument();
    expect(updatedFeed.queryByRole("button", { name: "Start a rabble: Graffiti by the bus stop" })).not.toBeInTheDocument();
  });

  it("shows Resolved beside the kind in Near you only while the latest update is Resolved", async () => {
    await renderHome();
    const graffitiCard = () => within(screen.getByRole("region", { name: "Near you" }))
      .getByRole("button", { name: feedCardNamed("Graffiti by the bus stop") });
    const saveUpdate = (choice: string) => {
      fireEvent.click(screen.getByRole("button", { name: "Add update" }));
      const editor = within(screen.getByRole("dialog", { name: "Add update" }));
      fireEvent.click(editor.getByRole("button", { name: choice }));
      fireEvent.click(editor.getByRole("button", { name: "Submit update" }));
    };

    expect(within(graffitiCard()).queryByText("Resolved")).not.toBeInTheDocument();
    saveUpdate("Resolved");
    expect(within(graffitiCard()).getByText("Problem").nextElementSibling).toHaveTextContent("Resolved");
    // Settled, so it no longer offers Start a rabble (#112). A later update unsettles it.
    expect(screen.queryByRole("button", { name: "Start a rabble: Graffiti by the bus stop" })).not.toBeInTheDocument();
    fireEvent.click(graffitiCard());
    await screen.findByRole("region", { name: "Report status" });
    saveUpdate("Still there");
    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    fireEvent.click(screen.getByRole("button", { name: "Start a rabble: Graffiti by the bus stop" }));
    const prompt = within(await screen.findByRole("dialog", { name: "File your own report?" }));
    fireEvent.click(prompt.getByRole("button", { name: "Not now" }));
    saveUpdate("Resolved");
    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    expect(within(graffitiCard()).getByText("Rabble").nextElementSibling).toHaveTextContent("Resolved");
    fireEvent.click(graffitiCard());
    await screen.findByRole("region", { name: "Report status" });
    saveUpdate("Still there");
    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    expect(within(graffitiCard()).queryByText("Resolved")).not.toBeInTheDocument();
  });

  it("offers no Join the rabble on a settled rabble until a later update unsettles it, and a member keeps Joined", async () => {
    // Sam is not in the Shattuck & Rose pothole rabble, and is in the bus shelter rabble (seed).
    const router = await renderHome();
    const feed = () => within(screen.getByRole("region", { name: "Near you" }));
    const cardOf = (title: string) => feed().getByRole("button", { name: feedCardNamed(title) }).closest<HTMLElement>('[role="listitem"]')!;
    const saveUpdate = (choice: string) => {
      fireEvent.click(screen.getByRole("button", { name: "Add update" }));
      const editor = within(screen.getByRole("dialog", { name: "Add update" }));
      fireEvent.click(editor.getByRole("button", { name: choice }));
      fireEvent.click(editor.getByRole("button", { name: "Submit update" }));
    };
    const openFromHome = async (title: string) => {
      fireEvent.click(within(cardOf(title)).getByRole("button", { name: feedCardNamed(title) }));
      await screen.findByRole("region", { name: "Report status" });
    };

    await openFromHome("Pothole in the bike lane");
    expect(router.state.location.pathname).toBe("/rabble/shattuck-rose-pothole");
    saveUpdate("Resolved");
    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    const pothole = cardOf("Pothole in the bike lane");
    expect(within(pothole).getByText("Resolved")).toBeInTheDocument();
    expect(within(pothole).queryByRole("button", { name: /^Join the rabble/ })).not.toBeInTheDocument();
    // The card still opens the rabble, where Still there unsettles it and brings Join back right away.
    await openFromHome("Pothole in the bike lane");
    expect(router.state.location.pathname).toBe("/rabble/shattuck-rose-pothole");
    saveUpdate("Still there");
    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    expect(feed().getByRole("button", { name: "Join the rabble: Pothole in the bike lane" })).toBeInTheDocument();

    await openFromHome("Bus shelter smashed");
    saveUpdate("Resolved");
    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    const shelter = cardOf("Bus shelter smashed");
    expect(within(shelter).getByText("Resolved")).toBeInTheDocument();
    expect(within(shelter).getByText("Joined")).toBeInTheDocument();
  });

  it("joins a rabble and a campaign from Near you and lists both in My activity", async () => {
    const router = await renderHome();
    let feed = within(screen.getByRole("region", { name: "Near you" }));
    const pothole = feed.getByRole("button", { name: feedCardNamed("Pothole in the bike lane") }).closest<HTMLElement>('[role="listitem"]')!;
    fireEvent.click(within(pothole).getByRole("button", { name: /^Join the rabble:/ }));
    const prompt = within(await screen.findByRole("dialog", { name: "File your own report?" }));
    expect(router.state.location.pathname).toBe("/rabble/shattuck-rose-pothole");
    fireEvent.click(prompt.getByRole("button", { name: "Not now" }));
    expect(screen.getByText(wholeText(/5 joined/))).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Home" }));

    feed = within(await screen.findByRole("region", { name: "Near you" }));
    fireEvent.click(feed.getByRole("button", { name: /^Join campaign:/ }));
    expect(router.state.location.pathname).toBe("/");
    expect(feed.getByText(wholeText("4 joined"))).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("link", { name: "My activity" }));
    expect(await screen.findByText("A drinking fountain at Oakes Field")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Pothole in the bike lane"));
    expect(await screen.findByText(wholeText(/5 joined/))).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("starts a campaign with a goal and location and shows a pin when it has no photo", async () => {
    await renderHome();
    // Near the top (#79): after Your latest reports, before the long Near you feed.
    const latest = screen.getByRole("region", { name: "Your latest reports" });
    const campaign = screen.getByRole("region", { name: "Start a campaign" });
    const nearYou = screen.getByRole("region", { name: "Near you" });
    expect(latest.compareDocumentPosition(campaign) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(campaign.compareDocumentPosition(nearYou) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const start = within(campaign).getByRole("listitem");
    expect(start).toHaveTextContent("Start a campaign");
    fireEvent.click(start);
    const submit = screen.getByRole("button", { name: "Start a campaign" });
    expect(within(screen.getByRole("group", { name: "Photo (optional)" })).getByRole("button", { name: "Take a photo" })).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "What do you want here?" }), { target: { value: "A bench at the playground" } });
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByRole("textbox", { name: "Location" }), { target: { value: "Cedar Rose Park" } });
    fireEvent.click(submit);
    const feed = within(await screen.findByRole("region", { name: "Near you" }));
    const card = feed.getByRole("button", { name: /A bench at the playground/ });
    expect(within(card).getByRole("img", { name: "Map pin" })).toBeInTheDocument();
    expect(feed.getByText(wholeText("1 joined"))).toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "My activity" }));
    fireEvent.click(await screen.findByText("A bench at the playground"));
    expect(await screen.findByRole("heading", { name: "A bench at the playground" })).toBeInTheDocument();
  });

  it("names each Near you action after its card, so a screen reader can tell them apart", async () => {
    await renderHome();
    const feed = within(screen.getByRole("region", { name: "Near you" }));
    expect(feed.getByRole("button", { name: "Join the rabble: Pothole in the bike lane" })).toBeInTheDocument();
    expect(feed.getByRole("button", { name: "Join the rabble: Sidewalk lifted by roots" })).toBeInTheDocument();
  });

  it("raises the report just sent into Your latest reports once, when Sent's Done opened Home", async () => {
    const router = createMemoryRouter(routes, { initialEntries: [{ pathname: "/", state: { justSent: "shattuck-pothole" } }] });
    render(<RouterProvider router={router} />);
    const latest = within(await screen.findByRole("region", { name: "Your latest reports" }));
    const cards = await latest.findAllByRole("button", { name: /Sent to/ });
    const sent = cards.find((card) => card.textContent?.includes("2160 Shattuck Ave"))!;
    expect(sent).toHaveClass("ui-rise");
    expect(cards.filter((card) => card.classList.contains("ui-rise"))).toHaveLength(1);
    // Cleared from the history entry, so a reload or a trip back to Home doesn't play it again.
    expect(router.state.location.state).toBeNull();
  });

  it("plays a new problem update's arrival after the Add update sheet, and not again on the way back to it", async () => {
    await renderHome();
    fireEvent.click(within(screen.getByRole("region", { name: "Near you" })).getByRole("button", { name: feedCardNamed("Graffiti by the bus stop") }));
    let status = within(await screen.findByRole("region", { name: "Report status" }));
    expect(status.getByRole("button", { name: "Add update" }).closest(".ui-swap")).not.toHaveClass("is-after-sheet");
    fireEvent.click(status.getByRole("button", { name: "Add update" }));
    const editor = within(screen.getByRole("dialog", { name: "Add update" }));
    fireEvent.click(editor.getByRole("button", { name: "Resolved" }));
    fireEvent.click(editor.getByRole("button", { name: "Submit update" }));
    // The update rises in and its check draws on, after the sheet's exit, so neither plays under its backdrop.
    expect(status.getByText("Resolved").closest(".ui-status-item")).toHaveClass("ui-rise", "is-after-sheet");
    expect(status.getByRole("img", { name: "Reported resolved" })).toHaveClass("is-fresh");
    expect(status.getByRole("status")).toHaveClass("ui-rise", "is-after-sheet");
    // Undo takes Add update's place once the sheet has gone, and works at once.
    const undo = status.getByRole("button", { name: "Undo" });
    expect(undo.closest(".ui-swap")).toHaveClass("is-after-sheet");
    expect(undo.closest(".ui-swap-in")).toHaveClass("is-entering");
    expect(undo).toBeEnabled();

    fireEvent.click(status.getByRole("link", { name: "Problem updates" }));
    fireEvent.click(await screen.findByRole("button", { name: "Done" }));
    status = within(await screen.findByRole("region", { name: "Report status" }));
    expect(status.getByRole("button", { name: "Undo" }).closest(".ui-swap-in")).not.toHaveClass("is-entering");
    expect(status.getByText("Resolved").closest(".ui-status-item")).not.toHaveClass("ui-rise");
    expect(status.getByRole("img", { name: "Reported resolved" })).not.toHaveClass("is-fresh");
    expect(status.getByRole("status")).not.toHaveClass("ui-rise");
  });

  it("keeps Undo on a problem's page after Problem updates and Done, but not after leaving it", async () => {
    await renderHome();
    const openProblem = async () => {
      fireEvent.click(within(screen.getByRole("region", { name: "Near you" })).getByRole("button", { name: feedCardNamed("Graffiti by the bus stop") }));
      return within(await screen.findByRole("region", { name: "Report status" }));
    };
    let status = await openProblem();
    fireEvent.click(status.getByRole("button", { name: "Add update" }));
    const editor = within(screen.getByRole("dialog", { name: "Add update" }));
    fireEvent.click(editor.getByRole("button", { name: "Still there" }));
    fireEvent.click(editor.getByRole("button", { name: "Submit update" }));
    expect(status.getByRole("button", { name: "Undo" })).toBeInTheDocument();

    fireEvent.click(status.getByRole("link", { name: "Problem updates" }));
    fireEvent.click(await screen.findByRole("button", { name: "Done" }));
    status = within(await screen.findByRole("region", { name: "Report status" }));
    expect(status.getByRole("button", { name: "Undo" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    status = await openProblem();
    expect(status.getByRole("button", { name: "Add update" })).toBeInTheDocument();
  });
});
