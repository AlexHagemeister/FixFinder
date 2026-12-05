import { fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";
import { routes } from "../routes.tsx";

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
  it("shows Home, My reports, and Settings on Home, with Home marked as current", async () => {
    await renderAt("/");

    const names = within(tabBar())
      .getAllByRole("link")
      .map((link) => link.textContent);
    expect(names).toEqual(["Home", "My reports", "Settings"]);
    expect(tab("Home")).toHaveAttribute("aria-current", "page");
    expect(tab("My reports")).not.toHaveAttribute("aria-current");
    expect(tab("Settings")).not.toHaveAttribute("aria-current");
  });

  it("opens each tab's screen when tapped, and marks that tab as current", async () => {
    const router = await renderAt("/");

    fireEvent.click(tab("My reports"));
    expect(await screen.findByRole("heading", { level: 1, name: "My reports" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/reports");
    expect(tab("My reports")).toHaveAttribute("aria-current", "page");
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

describe("Placeholder screens", () => {
  it("My reports shows one list of your reports, rabbles, and campaigns, marked as sample", async () => {
    await renderAt("/reports");

    const items = within(screen.getByRole("list", { name: "Sample reports" })).getAllByRole("listitem");
    expect(await screen.findByRole("heading", { name: "Sample reports" })).toBeInTheDocument();
    expect(items).toHaveLength(5);
    // The user's own reports from Home are here too, each opening its report detail page.
    const pothole = items.find((item) => item.textContent?.includes("2160 Shattuck Ave"));
    expect(pothole).toHaveTextContent("Your report");
    // A report of yours that became a rabble shows as the rabble, tagged Your report. No Submitted status: a card
    // says Fixed only while the newest problem update marks it fixed.
    const streetlight = items.find((item) => item.textContent?.includes("Streetlight out"));
    expect(streetlight).toHaveTextContent("Rabble");
    expect(streetlight).toHaveTextContent("Your report");
    expect(streetlight).not.toHaveTextContent(/Submitted|Fixed/);
    const sign = items.find((item) => item.textContent?.includes("Missing street sign"));
    expect(sign).toHaveTextContent("Fixed");
    expect(items.some((item) => item.textContent?.includes("Campaign"))).toBe(true);

    fireEvent.click(within(pothole!).getAllByRole("button")[0]);
    expect(await screen.findByRole("heading", { level: 1, name: "Pothole" })).toBeInTheDocument();
  });

  it("Settings shows sample rows that are not controls", async () => {
    await renderAt("/settings");

    const settings = screen.getByRole("list", { name: "Sample settings" });
    expect(settings).toHaveTextContent("Reports are sent from");
    expect(settings).toHaveTextContent("Location");
    expect(settings).toHaveTextContent("Appearance");
    // A sample row that looked tappable would be a false signifier.
    expect(within(settings).queryAllByRole("button")).toHaveLength(0);
    expect(within(screen.getByRole("main")).queryAllByRole("link")).toHaveLength(0);
    // Signed out, the account section offers sign-in (issue #74).
    expect(await screen.findByRole("button", { name: "Sign in with Google" })).toBeInTheDocument();
  });
});
