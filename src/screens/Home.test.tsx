import { fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { routes } from "../routes.tsx";

async function renderHome() {
  const router = createMemoryRouter(routes, { initialEntries: ["/"] });
  render(<RouterProvider router={router} />);
  // App start first looks for a saved photo (none here: jsdom has no IndexedDB), so Home appears a moment later.
  await screen.findByRole("heading", { level: 1, name: "See something broken?" });
  return router;
}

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

  it("shows its sample sections under their headings", async () => {
    await renderHome();

    for (const name of ["Your latest report", "Near you", "Is this still there?"]) {
      const section = screen.getByRole("region", { name });
      expect(within(section).getByRole("heading", { level: 2, name })).toBeInTheDocument();
    }
  });

  it("opens My reports from See all your reports", async () => {
    const router = await renderHome();

    fireEvent.click(screen.getByRole("link", { name: "See all your reports" }));
    expect(await screen.findByRole("heading", { level: 1, name: "My reports" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/reports");
  });

  it("answers a tap on the sample Still there button", async () => {
    await renderHome();

    fireEvent.click(screen.getByRole("button", { name: "Still there" }));
    expect(screen.getByRole("status")).toHaveTextContent("Thanks for checking.");
    expect(screen.queryByRole("button", { name: "It is gone" })).not.toBeInTheDocument();
  });

  it("opens a latest report on its own page, and Back returns to Home", async () => {
    const router = await renderHome();

    fireEvent.click(screen.getByRole("button", { name: /Missing street sign/ }));
    expect(await screen.findByRole("heading", { level: 1, name: "Missing street sign" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/reports/hearst-street-sign");
    expect(screen.getByText("311-479305")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    expect(await screen.findByRole("heading", { level: 1, name: "See something broken?" })).toBeInTheDocument();
  });

  it("opens a problem near you and the Is this still there? problem on their own pages", async () => {
    const router = await renderHome();

    const feed = within(screen.getByRole("region", { name: "Near you" }));
    fireEvent.click(feed.getByRole("button", { name: /Sidewalk lifted by roots/ }));
    expect(await screen.findByText("Sidewalk lifted by roots")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/rabble/vine-sidewalk");

    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    const checkNearby = within(await screen.findByRole("region", { name: "Is this still there?" }));
    fireEvent.click(checkNearby.getByRole("button", { name: /^Graffiti/ }));
    expect(await screen.findByText("Graffiti by the bus stop")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/problem/milvia-graffiti");
  });

  it("starts a rabble from its Near you card and offers the optional report", async () => {
    const router = await renderHome();
    const feed = within(screen.getByRole("region", { name: "Near you" }));
    fireEvent.click(feed.getByRole("button", { name: "Start a rabble" }));
    const prompt = within(await screen.findByRole("dialog", { name: "File your own report?" }));
    expect(router.state.location.pathname).toBe("/rabble/milvia-graffiti");
    expect(prompt.queryByRole("textbox")).not.toBeInTheDocument();
    fireEvent.click(prompt.getByRole("button", { name: "Not now" }));
    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    const updatedFeed = within(await screen.findByRole("region", { name: "Near you" }));
    const card = updatedFeed.getByRole("button", { name: /Graffiti by the bus stop/ }).closest<HTMLElement>('[role="listitem"]')!;
    expect(within(card).getByText("2 joined")).toBeInTheDocument();
    expect(updatedFeed.queryByRole("button", { name: "Start a rabble" })).not.toBeInTheDocument();
  });

  it("joins a rabble and a campaign from Near you and lists both in My reports", async () => {
    const router = await renderHome();
    let feed = within(screen.getByRole("region", { name: "Near you" }));
    const pothole = feed.getByRole("button", { name: /Pothole in the bike lane/ }).closest<HTMLElement>('[role="listitem"]')!;
    fireEvent.click(within(pothole).getByRole("button", { name: "Join the rabble" }));
    const prompt = within(await screen.findByRole("dialog", { name: "File your own report?" }));
    expect(router.state.location.pathname).toBe("/rabble/shattuck-rose-pothole");
    fireEvent.click(prompt.getByRole("button", { name: "Not now" }));
    expect(screen.getByText(/5 joined/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Home" }));

    feed = within(await screen.findByRole("region", { name: "Near you" }));
    fireEvent.click(feed.getByRole("button", { name: "Join campaign" }));
    expect(router.state.location.pathname).toBe("/");
    expect(feed.getByText("9 joined")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("link", { name: "My reports" }));
    expect(await screen.findByText("A drinking fountain at Oakes Field")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Pothole in the bike lane"));
    expect(await screen.findByText(/5 joined/)).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("starts a campaign with a goal and location and shows a pin when it has no photo", async () => {
    await renderHome();
    const checkNearby = screen.getByRole("region", { name: "Is this still there?" });
    const campaign = screen.getByRole("region", { name: "Start a campaign" });
    expect(checkNearby.compareDocumentPosition(campaign) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(within(campaign).getByRole("button", { name: "Start a campaign" }));
    const submit = screen.getByRole("button", { name: "Start a campaign" });
    fireEvent.change(screen.getByRole("textbox", { name: "What do you want here?" }), { target: { value: "A bench at the playground" } });
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByRole("textbox", { name: "Location" }), { target: { value: "Cedar Rose Park" } });
    fireEvent.click(submit);
    const feed = within(await screen.findByRole("region", { name: "Near you" }));
    const card = feed.getByRole("button", { name: /A bench at the playground/ });
    expect(within(card).getByRole("img", { name: "Map pin" })).toBeInTheDocument();
    expect(feed.getByText("1 joined")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "My reports" }));
    fireEvent.click(await screen.findByText("A bench at the playground"));
    expect(await screen.findByRole("heading", { name: "A bench at the playground" })).toBeInTheDocument();
  });
});
