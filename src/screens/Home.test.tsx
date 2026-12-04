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

    for (const name of ["Your latest reports", "Problems near you", "Is this still there?"]) {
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

  it("answers a tap on the sample Join and Still there buttons", async () => {
    await renderHome();

    const join = screen.getByRole("button", { name: "Join Pothole" });
    expect(join).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText(/4 joined/)).toBeInTheDocument();
    fireEvent.click(join);
    expect(screen.getByRole("button", { name: "Joined Pothole" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText(/5 joined/)).toBeInTheDocument();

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

    fireEvent.click(screen.getByRole("button", { name: /^Damaged sidewalk/ }));
    expect(await screen.findByText("Sidewalk lifted by roots")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/rabble/vine-sidewalk");

    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    fireEvent.click(await screen.findByRole("button", { name: /^Graffiti/ }));
    expect(await screen.findByText("Graffiti by the bus stop")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/problem/milvia-graffiti");
  });
});
