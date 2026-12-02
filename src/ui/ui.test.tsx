import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { Button, PhotoButton, ReportRow, ReportStatus, Sheet, StepList } from "./index.ts";
import { PartsPage } from "./PartsPage.tsx";

describe("design system parts", () => {
  it("draws each button variant with its own class", () => {
    render(
      <>
        <Button>Done</Button>
        <Button variant="text">Not now</Button>
        <Button variant="outline" on>Following</Button>
      </>,
    );
    expect(screen.getByRole("button", { name: "Done" })).toHaveClass("ui-btn");
    expect(screen.getByRole("button", { name: "Not now" })).toHaveClass("ui-btn-text");
    const following = screen.getByRole("button", { name: "Following" });
    expect(following).toHaveClass("ui-obtn", "is-on");
    expect(following).toHaveAttribute("aria-pressed", "true");
  });

  it("says the report status in words, and turns green only when resolved", () => {
    render(
      <>
        <ReportStatus status="Received" line="Berkeley Public Works received it." />
        <ReportStatus status="Resolved" line="Berkeley Public Works marked it fixed." />
      </>,
    );
    expect(screen.getByRole("img", { name: "Report status: Received" })).toBeInTheDocument();
    expect(screen.getByText("Berkeley Public Works received it.")).not.toHaveClass("is-ok");
    expect(screen.getByText("Berkeley Public Works marked it fixed.")).toHaveClass("is-ok");
  });

  it("shows a report row's status and date on one line", () => {
    render(<ReportRow title="Missing street sign" place="Hearst Ave & Oxford St" status="Resolved" date="Nov 6" />);
    expect(screen.getByText("Resolved · Nov 6")).toHaveClass("ui-rstatus", "is-ok");
  });

  it("marks each step of the step list with its status", () => {
    render(
      <StepList
        steps={[
          { title: "Reading the photo", detail: "Pothole", status: "done" },
          { title: "Pinning down the location", detail: "Getting your location", status: "current" },
        ]}
      />,
    );
    const steps = screen.getAllByRole("listitem");
    expect(steps[0]).toHaveClass("is-done");
    expect(steps[1]).toHaveClass("is-current");
  });

  it("opens the photo menu with both ways in, and closes it after a pick", () => {
    const onTake = vi.fn();
    render(<PhotoButton onTake={onTake} onChoose={() => {}} />);
    expect(screen.queryByRole("button", { name: "Take a photo" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add a photo" }));
    expect(screen.getByRole("button", { name: "Choose a photo" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Take a photo" }));
    expect(onTake).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: "Take a photo" })).not.toBeInTheDocument();
  });

  it("shows a sheet only while it is open, and closes it on Escape", () => {
    const onClose = vi.fn();
    const { rerender } = render(<Sheet open={false} onClose={onClose} title="Did you send the email?" actions={<Button>Yes, I sent it</Button>} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    rerender(<Sheet open onClose={onClose} title="Did you send the email?" actions={<Button>Yes, I sent it</Button>} />);
    expect(screen.getByRole("dialog", { name: "Did you send the email?" })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("draws every part on the parts page", () => {
    render(
      <MemoryRouter initialEntries={["/parts"]}>
        <PartsPage />
      </MemoryRouter>,
    );
    for (const name of ["Color roles", "Primary button", "Title head", "Summary row", "Report row", "Step list", "Sheet and toast", "Icons"]) {
      expect(screen.getByRole("region", { name })).toBeInTheDocument();
    }
  });
});
