import { fireEvent, render, screen } from "@testing-library/react";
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
});
