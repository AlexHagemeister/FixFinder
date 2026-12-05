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

describe("Privacy", () => {
  it("opens directly at /privacy, as Google's consent screen links it, with a deletion contact", async () => {
    const router = await renderAt("/privacy");

    expect(screen.getByRole("heading", { level: 1, name: "Privacy" })).toBeInTheDocument();
    expect(screen.getByText(/CS 160/)).toBeInTheDocument();
    // Near you sends a rounded position (RabbleSession), and Privacy says so.
    expect(screen.getByText(/to within about 100 m/)).toBeInTheDocument();
    // Deleting your data points at Settings' Delete account, with the email contact as a backup.
    expect(screen.getByText(/go to Settings and tap Delete account/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "hagemeister.alex@gmail.com" }).getAttribute("href")).toMatch(
      /^mailto:hagemeister\.alex@gmail\.com\?/,
    );

    // Opened directly, Back goes to Settings.
    fireEvent.click(screen.getByRole("button", { name: /Settings/ }));
    expect(router.state.location.pathname).toBe("/settings");
  });

  it("opens from Settings, and Back returns there", async () => {
    const router = await renderAt("/settings");

    fireEvent.click(within(screen.getByRole("list", { name: "About" })).getByText("Privacy"));
    expect(await screen.findByRole("heading", { level: 1, name: "Privacy" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/privacy");

    fireEvent.click(screen.getByRole("button", { name: /Settings/ }));
    expect(await screen.findByRole("heading", { level: 1, name: "Settings" })).toBeInTheDocument();
  });
});
