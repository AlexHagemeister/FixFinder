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

  it("says the report status in words, and turns green only once the newest update reported it fixed", () => {
    render(
      <>
        <ReportStatus status="Submitted" updated line="Still fills with water after rain." />
        <ReportStatus status="Fixed" updated line="The street sign is back on its post." />
      </>,
    );
    expect(screen.getByRole("img", { name: "Report status: Latest update" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Report status: Reported fixed" })).toBeInTheDocument();
    expect(screen.getByText("Still fills with water after rain.")).not.toHaveClass("is-ok");
    expect(screen.getByText("The street sign is back on its post.")).toHaveClass("is-ok");
  });

  it("shows Submitted, Latest update, and Reported fixed, and never says received", () => {
    const { container } = render(<StatusTimeline submitted="Sent to Berkeley Public Works · Nov 12" update="The streetlight is still out." />);
    const steps = [...container.querySelectorAll("li")];
    expect(steps.map((step) => step.querySelector(".ui-timeline-title")?.textContent)).toEqual(["Submitted", "Latest update", "Reported fixed"]);
    expect(steps.map((step) => step.classList.contains("is-todo"))).toEqual([false, false, true]);
    expect(steps[1]).toHaveAttribute("aria-current", "step");
    expect(container).not.toHaveTextContent(/received/i);
  });

  it("reaches Reported fixed, in green, only when given the newest update's fix", () => {
    const { container } = render(<StatusTimeline submitted="Sent · Oct 28" update="Still missing." fixed="The street sign is back on its post." />);
    const steps = [...container.querySelectorAll("li")];
    expect(steps[2]).toHaveAttribute("aria-current", "step");
    expect(steps[2].querySelector(".ui-dot")).toHaveClass("is-ok");
  });

  it("calls the update before the fix Earlier update, and leaves the step out when there is none", () => {
    const titles = (container: HTMLElement) => [...container.querySelectorAll(".ui-timeline-title")].map((title) => title.textContent);
    const withEarlier = render(<StatusTimeline submitted="Sent · Oct 28" update="Still missing." fixed="The street sign is back on its post." />);
    expect(titles(withEarlier.container)).toEqual(["Submitted", "Earlier update", "Reported fixed"]);
    withEarlier.unmount();
    const fixedOnly = render(<StatusTimeline submitted="Sent · Oct 28" fixed="The street sign is back on its post." />);
    expect(titles(fixedOnly.container)).toEqual(["Submitted", "Reported fixed"]);
    expect(fixedOnly.container.querySelectorAll("li")[1]).toHaveAttribute("aria-current", "step");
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
