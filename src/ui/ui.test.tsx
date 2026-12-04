import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { Button, PhotoButton, ReportPhoto, ReportRow, ReportStatus, Sheet, StatusTimeline, StepList } from "./index.ts";
import { PartsPage } from "./PartsPage.tsx";

describe("design system parts", () => {
  it("draws each button variant with its own class", () => {
    render(
      <>
        <Button>Done</Button>
        <Button variant="text">Not now</Button>
        <Button variant="outline" on>Joined</Button>
      </>,
    );
    expect(screen.getByRole("button", { name: "Done" })).toHaveClass("ui-btn");
    expect(screen.getByRole("button", { name: "Not now" })).toHaveClass("ui-btn-text");
    const joined = screen.getByRole("button", { name: "Joined" });
    expect(joined).toHaveClass("ui-obtn", "is-on");
    expect(joined).toHaveAttribute("aria-pressed", "true");
  });

  it("says the report status in words, and turns green only once someone reported it fixed", () => {
    render(
      <>
        <ReportStatus status="Submitted" people={4} line="4 people reported it." />
        <ReportStatus status="Fixed" line="Dana M. reported it fixed." />
      </>,
    );
    expect(screen.getByRole("img", { name: "Report status: 4 people reported" })).toBeInTheDocument();
    expect(screen.getByText("4 people reported it.")).not.toHaveClass("is-ok");
    expect(screen.getByText("Dana M. reported it fixed.")).toHaveClass("is-ok");
  });

  it("counts people in the status timeline once more than one reported it, and leaves Fixed for someone to report", () => {
    const { container } = render(<StatusTimeline status="Submitted" people={4} sent="Sent to Berkeley Public Works · Nov 12" lastReported="Last reported Nov 20" />);
    const steps = [...container.querySelectorAll("li")];
    expect(steps.map((step) => step.querySelector(".ui-timeline-title")?.textContent)).toEqual(["Submitted", "4 people reported", "Fixed"]);
    expect(steps.map((step) => step.classList.contains("is-todo"))).toEqual([false, false, true]);
    // Every step has one small line under its title, so the rows sit evenly.
    expect(steps.map((step) => step.querySelector(".ui-small")?.textContent)).toEqual([
      "Sent to Berkeley Public Works · Nov 12",
      "Last reported Nov 20",
      "Nobody has reported it fixed yet",
    ]);
    expect(container).not.toHaveTextContent(/received/i);
  });

  it("drops the people step from a report fixed before anyone else reported it", () => {
    const { container } = render(<StatusTimeline status="Fixed" sent="Sent · Oct 28" fixed="Dana M. reported it fixed · Nov 6" />);
    expect([...container.querySelectorAll(".ui-timeline-title")].map((title) => title.textContent)).toEqual(["Submitted", "Fixed"]);
    expect(container).toHaveTextContent("Dana M. reported it fixed · Nov 6");
  });

  it("puts the photo from whoever reported it fixed beside the first one, labeled Before and After", () => {
    render(<ReportPhoto src="/before.webp" after="/after.webp" />);
    expect(screen.getByRole("img", { name: "Photo of the problem" })).toHaveAttribute("src", "/before.webp");
    expect(screen.getByRole("img", { name: "Photo after it was fixed" })).toHaveAttribute("src", "/after.webp");
    expect(screen.getByText("Before")).toBeInTheDocument();
    expect(screen.getByText("After")).toBeInTheDocument();
  });

  it("shows a report row's status and date on one line", () => {
    render(<ReportRow title="Missing street sign" place="Hearst Ave & Oxford St" status="Fixed" date="Nov 6" />);
    expect(screen.getByText("Fixed · Nov 6")).toHaveClass("ui-rstatus", "is-ok");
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
