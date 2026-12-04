import { fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";
import { routes } from "../routes.tsx";

async function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  await screen.findByRole("main");
  return router;
}

// The stand-in summarizer takes a moment, like a real model would.
const WAIT = { timeout: 3000 };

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

    const openSheet = () => {
      fireEvent.click(screen.getByRole("button", { name: "Start a rabble" }));
      return within(screen.getByRole("dialog", { name: "Start a rabble" }));
    };
    let sheet = openSheet();
    fireEvent.change(sheet.getByRole("textbox", { name: "What do you see?" }), { target: { value: "   " } });
    expect(sheet.getByRole("button", { name: "Start a rabble" })).toBeDisabled();
    fireEvent.change(sheet.getByRole("textbox"), { target: { value: "Discard this note" } });
    fireEvent.click(sheet.getByRole("button", { name: "Cancel" }));
    expect(router.state.location.pathname).toBe("/problem/milvia-graffiti");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    sheet = openSheet();
    expect(sheet.getByRole("textbox")).toHaveValue("");
    fireEvent.change(sheet.getByRole("textbox"), { target: { value: "The tags are still there today." } });
    fireEvent.click(sheet.getByRole("button", { name: "Start a rabble" }));
    expect(router.state.location.pathname).toBe("/rabble/milvia-graffiti");
    expect(screen.getByText("Joined")).toBeInTheDocument();
    expect(screen.getByText(/2 joined/)).toBeInTheDocument();
    expect(screen.getByText("The tags are still there today.")).toBeInTheDocument();
    expect(screen.getByText("Nina V.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    fireEvent.click(checkNearby().getByRole("button", { name: /^Graffiti/ }));
    expect(router.state.location.pathname).toBe("/rabble/milvia-graffiti");
    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    fireEvent.click(screen.getByRole("link", { name: "My reports" }));
    fireEvent.click(screen.getByText("Graffiti by the bus stop"));
    expect(screen.getByText("The tags are still there today.")).toBeInTheDocument();
  });

  it("opens the original problem again in a new session", async () => {
    await renderAt("/problem/milvia-graffiti");
    expect(screen.getByRole("button", { name: "Start a rabble" })).toBeInTheDocument();
    expect(screen.queryByText(/2 joined/)).not.toBeInTheDocument();
  });
});
