import { fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { routes } from "../routes.tsx";
import { fakeWorker } from "../test/fake-worker.ts";

// A stand-in Worker serving the seed data, signed in as Sam Park (seed-sam) unless a test says otherwise.
beforeEach(() => {
  fakeWorker();
});

// Renders the app at `path` and waits out app start's look for a saved photo (none here: jsdom has no IndexedDB).
async function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  await screen.findByRole("main");
  return router;
}

const tabBar = () => screen.getByRole("navigation", { name: "Main" });
const tab = (name: string) => within(tabBar()).getByRole("link", { name });

describe("Tab bar", () => {
  it("shows Home, My activity, and Settings on Home, with Home marked as current", async () => {
    await renderAt("/");

    const names = within(tabBar())
      .getAllByRole("link")
      .map((link) => link.textContent);
    expect(names).toEqual(["Home", "My activity", "Settings"]);
    expect(tab("Home")).toHaveAttribute("aria-current", "page");
    expect(tab("My activity")).not.toHaveAttribute("aria-current");
    expect(tab("Settings")).not.toHaveAttribute("aria-current");
  });

  it("opens each tab's screen when tapped, and marks that tab as current", async () => {
    const router = await renderAt("/");

    fireEvent.click(tab("My activity"));
    expect(await screen.findByRole("heading", { level: 1, name: "My activity" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/reports");
    expect(tab("My activity")).toHaveAttribute("aria-current", "page");
    expect(tab("Home")).not.toHaveAttribute("aria-current");

    fireEvent.click(tab("Settings"));
    expect(await screen.findByRole("heading", { level: 1, name: "Settings" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/settings");
    expect(tab("Settings")).toHaveAttribute("aria-current", "page");

    fireEvent.click(tab("Home"));
    expect(await screen.findByRole("heading", { level: 1, name: "See something broken?" })).toBeInTheDocument();
    expect(tab("Home")).toHaveAttribute("aria-current", "page");
  });
});

describe("My activity and Settings", () => {
  it("My activity shows one list of your reports, rabbles, and campaigns, with no Sample chip", async () => {
    await renderAt("/reports");

    const items = within(await screen.findByRole("list", { name: "Your activity" })).getAllByRole("listitem");
    expect(screen.queryByText("Sample")).not.toBeInTheDocument();
    // Sam's three reports (one became the streetlight rabble), the bus shelter rabble, and the restrooms campaign.
    expect(items).toHaveLength(5);
    // The user's own reports from Home are here too, each opening its report detail page.
    const pothole = items.find((item) => item.textContent?.includes("2160 Shattuck Ave"));
    expect(pothole).toHaveTextContent("Your report");
    // A report of yours that became a rabble shows as the rabble, tagged Your report. No Submitted status: a card
    // says Resolved only while the newest problem update marks it Resolved.
    const streetlight = items.find((item) => item.textContent?.includes("Streetlight out"));
    expect(streetlight).toHaveTextContent("Rabble");
    expect(streetlight).toHaveTextContent("Your report");
    expect(streetlight).not.toHaveTextContent(/Submitted|Resolved/);
    const sign = items.find((item) => item.textContent?.includes("Missing street sign"));
    expect(sign).toHaveTextContent("Resolved");
    expect(items.some((item) => item.textContent?.includes("Campaign"))).toBe(true);

    fireEvent.click(within(pothole!).getAllByRole("button")[0]);
    expect(await screen.findByRole("heading", { level: 1, name: "Pothole" })).toBeInTheDocument();
  });

  it("signed out, My activity invites sign-in instead of listing anything", async () => {
    fakeWorker({ user: null });
    await renderAt("/reports");

    expect(await screen.findByText("Sign in to see your activity")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign in with Google" })).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: /reports/ })).not.toBeInTheDocument();
    expect(screen.queryByText("Sample")).not.toBeInTheDocument();
  });

  it("signed in with nothing yet, My activity says Nothing here yet", async () => {
    fakeWorker({ user: "seed-new" });
    await renderAt("/reports");

    expect(await screen.findByText("Nothing here yet")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sign in with Google" })).not.toBeInTheDocument();
  });

  it("says when it can't reach its data, with Try again", async () => {
    fakeWorker().setDown(true);
    await renderAt("/reports");

    const notice = within(await screen.findByRole("region", { name: "Can’t reach FixFinder" }));
    expect(notice.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sign in with Google" })).not.toBeInTheDocument();
  });

  it("Settings has only rows that do something: the account and Privacy", async () => {
    fakeWorker({ user: null });
    await renderAt("/settings");

    // Signed out, the account section offers sign-in (issue #74).
    expect(await screen.findByRole("button", { name: "Sign in with Google" })).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Sample settings" })).not.toBeInTheDocument();
    expect(screen.queryByText("Reports are sent from")).not.toBeInTheDocument();
    expect(screen.queryByText("Appearance")).not.toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "About" })).getByText("Privacy").closest("button")).toBeInTheDocument();
  });
});
