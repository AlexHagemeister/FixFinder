import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button, morphFrom, PhotoButton, useMorph, ReportCard, ReportPhoto, ReportRow, ReportStatus, Sheet, StepList, Toast } from "./index.ts";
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

  it("says where a report was sent and when, with no steps and nothing about the city's case", () => {
    const { container } = render(<ReportStatus sent="Sent to Berkeley Public Works · Nov 12" />);
    expect(screen.getByText("Sent to Berkeley Public Works · Nov 12")).toHaveClass("ui-sent-line");
    expect(container.querySelector(".ui-latest-update")).toBeNull();
    expect(container.querySelector(".ui-dot, li")).toBeNull();
    expect(container).not.toHaveTextContent(/submitted|received|resolved|in progress|latest update/i);
  });

  it("shows the latest problem update under the sent line, green with a check only when it is marked fixed", () => {
    render(
      <>
        <ReportStatus sent="Sent to Berkeley Public Works · Nov 12" update={{ text: "Still fills with water after rain.", byline: "Nov 16" }} />
        <ReportStatus sent="Sent to Berkeley Public Works · Oct 28" update={{ text: "The street sign is back on its post.", byline: "Lena O. · Nov 6", fixed: true }} />
      </>,
    );
    const open = screen.getByText("Still fills with water after rain.").closest(".ui-status-item");
    const fixed = screen.getByText("The street sign is back on its post.").closest(".ui-status-item");
    expect(open).not.toHaveClass("is-ok");
    expect(fixed).toHaveClass("is-ok");
    expect(screen.getAllByRole("img", { name: "Reported fixed" })).toHaveLength(1);
    expect(fixed).toContainElement(screen.getByRole("img", { name: "Reported fixed" }));
    expect(screen.getByText("Lena O. · Nov 6")).toBeInTheDocument();
  });

  it("puts the same Report status on a report card: the sent line, then the latest update", () => {
    render(<ReportCard title="Pothole" place="2160 Shattuck Ave" sent="Sent to Berkeley Public Works" sentOn="Nov 12" update={{ text: "Still fills with water after rain.", byline: "Nov 16" }} />);
    const card = screen.getByRole("button");
    expect(card.querySelector(".ui-report-status")).toHaveClass("is-compact");
    // The date gets its own line on a card, so a narrow card never breaks the sent line before it.
    expect(screen.getByText("Sent to Berkeley Public Works").nextElementSibling).toHaveTextContent(/^Nov 12$/);
    expect(card).toHaveTextContent("Sent to Berkeley Public WorksNov 12Still fills with water after rain.Nov 16");
    expect(card.querySelector("a")).toBeNull();
  });

  it("puts the sent date after the sent line on a page, with Add update and the Problem updates link under it", () => {
    render(
      <MemoryRouter>
        <ReportStatus sent="Sent to Caltrans" sentOn="Nov 30" action={<Button variant="outline">Add update</Button>} history={{ to: "/updates/x" }} />
      </MemoryRouter>,
    );
    expect(screen.getByText(/^Sent to Caltrans · Nov 30$/)).toHaveClass("ui-sent-line");
    expect(screen.getByRole("link", { name: "Problem updates" })).toHaveAttribute("href", "/updates/x");
    expect(screen.getByRole("button", { name: "Add update" })).toBeInTheDocument();
  });

  it("draws no divider above the latest update when FixFinder doesn't know where the report went", () => {
    const { container } = render(<ReportStatus update={{ text: "Still there", byline: "Nov 16" }} />);
    expect(container.querySelectorAll(".ui-status-item")).toHaveLength(1);
  });

  it("puts the photo from whoever reported it fixed beside the first one, labeled Before and After", () => {
    render(<ReportPhoto src="/before.webp" after="/after.webp" />);
    expect(screen.getByRole("img", { name: "Photo of the problem" })).toHaveAttribute("src", "/before.webp");
    expect(screen.getByRole("img", { name: "Photo after it was fixed" })).toHaveAttribute("src", "/after.webp");
    expect(screen.getByText("Before")).toBeInTheDocument();
    expect(screen.getByText("After")).toBeInTheDocument();
  });

  it("shows a report row's status and date on one line: Sent, or Reported fixed in green", () => {
    render(
      <>
        <ReportRow title="Pothole" place="2160 Shattuck Ave" date="Nov 14" />
        <ReportRow title="Missing street sign" place="Hearst Ave & Oxford St" fixed date="Nov 6" />
      </>,
    );
    expect(screen.getByText("Sent · Nov 14")).not.toHaveClass("is-ok");
    expect(screen.getByText("Reported fixed · Nov 6")).toHaveClass("ui-rstatus", "is-ok");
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

// jsdom loads no CSS, so nothing animates and parts leave at once (the tests above rely on that). These stand in a
// running exit animation, as a browser has from ui.css, to check the one exit mechanism (usePresence).
describe("exits (usePresence)", () => {
  let finish: () => void;
  afterEach(() => {
    delete (HTMLElement.prototype as Partial<HTMLElement>).getAnimations;
  });
  /** Every element plays one exit animation, which ends when the test calls endAnimation. */
  function animate() {
    const finished = new Promise<void>((resolve) => { finish = resolve; });
    HTMLElement.prototype.getAnimations = () => [{ playState: "running", pending: false, finished }] as unknown as Animation[];
  }
  async function endAnimation() {
    await act(async () => {
      finish();
    });
  }

  it("keeps a closing sheet, with what it showed, until its exit ends, and lets taps through meanwhile", async () => {
    animate();
    const sheet = (open: boolean, title: string) => (
      <Sheet open={open} onClose={() => {}} title={title} actions={<Button>OK</Button>} />
    );
    const { container, rerender } = render(sheet(true, "Leave this rabble?"));
    // Its screen clears the title as it closes, as SignIn's does.
    rerender(sheet(false, ""));
    const layer = container.querySelector(".ui-sheet-layer")!;
    expect(layer).toHaveAttribute("data-state", "closing");
    expect(layer).toHaveAttribute("inert");
    expect(layer).toHaveTextContent("Leave this rabble?");
    await endAnimation();
    expect(container.querySelector(".ui-sheet-layer")).toBeNull();
  });

  it("brings a closing sheet straight back when it opens again", () => {
    animate();
    const sheet = (open: boolean) => <Sheet open={open} onClose={() => {}} title="Add update" actions={<Button>OK</Button>} />;
    const { container, rerender } = render(sheet(true));
    rerender(sheet(false));
    rerender(sheet(true));
    expect(container.querySelector(".ui-sheet-layer")).toHaveAttribute("data-state", "open");
    expect(container.querySelector(".ui-sheet-layer")).not.toHaveAttribute("inert");
  });

  it("fades a toast out with its last text, then removes it", async () => {
    animate();
    const { container, rerender } = render(<Toast>Report text copied</Toast>);
    rerender(<Toast>{null}</Toast>);
    const toast = screen.getByRole("status");
    expect(toast).toHaveAttribute("data-state", "closing");
    expect(toast).toHaveTextContent("Report text copied");
    await endAnimation();
    expect(container.querySelector(".ui-toast")).toBeNull();
  });

  it("draws no toast while it has nothing to say", () => {
    const { container } = render(<Toast>{null}</Toast>);
    expect(container.querySelector(".ui-toast")).toBeNull();
  });

  it("holds the sent line's space while the page's detail is coming, and fades in what arrives", () => {
    const { container, rerender } = render(<ReportStatus pending />);
    expect(container.querySelector(".ui-status-item.is-held")).not.toBeNull();
    rerender(<ReportStatus sent="Sent to Berkeley Public Works · Nov 12" />);
    expect(container.querySelector(".is-held")).toBeNull();
    expect(screen.getByText("Sent to Berkeley Public Works · Nov 12").closest(".ui-status-item")).toHaveClass("ui-appear");
  });

  it("doesn't fade again what was already showing while the detail was coming", () => {
    const update = { text: "The raised slab is still there.", byline: "Nov 16" };
    const { rerender } = render(<ReportStatus pending update={update} />);
    rerender(<ReportStatus sent="Sent to Berkeley Public Works · Nov 12" update={update} />);
    expect(screen.getByText("Sent to Berkeley Public Works · Nov 12").closest(".ui-status-item")).toHaveClass("ui-appear");
    expect(screen.getByText("The raised slab is still there.").closest(".ui-status-item")).not.toHaveClass("ui-appear");
  });

  it("pops in the check of a step that finishes while the list shows, and not of one already done", () => {
    const list = (location: "current" | "done") => (
      <StepList
        steps={[
          { title: "Reading the photo", detail: "Pothole", status: "done" },
          { title: "Pinning down the location", detail: "Here", status: location },
        ]}
      />
    );
    const { rerender } = render(list("current"));
    let steps = screen.getAllByRole("listitem");
    expect(steps[0]).not.toHaveClass("is-arriving");
    rerender(list("done"));
    steps = screen.getAllByRole("listitem");
    expect(steps[0]).not.toHaveClass("is-arriving");
    expect(steps[1]).toHaveClass("is-done", "is-arriving");
    rerender(list("current"));
    expect(screen.getAllByRole("listitem")[1]).not.toHaveClass("is-arriving");
  });

  it("starts a morph at the old box: one scale, the move between centers, cropped to the old shape", () => {
    // The photo's card on Working on your report, then full width on the answer.
    const card = { left: 22, top: 56, width: 346, height: 210 };
    const hero = { left: 0, top: 0, width: 390, height: 330 };
    const start = morphFrom(card, hero, 22);
    expect(start.scale).toBeCloseTo(346 / 390);
    expect(start.x).toBeCloseTo(0);
    expect(start.y).toBeCloseTo(161 - 165);
    expect(start.insetX).toBeCloseTo(0);
    expect(start.insetY).toBeCloseTo((330 - 210 / start.scale) / 2);
    expect(start.radius).toBeCloseTo(22 / start.scale);
    // Shown at that scale, the uncropped part is exactly the old box.
    expect((hero.height - 2 * start.insetY) * start.scale).toBeCloseTo(card.height);
    // Back the other way, the wide photo crops the card from the sides instead.
    const back = morphFrom(hero, card);
    expect(back.scale).toBeCloseTo(330 / 210);
    expect(back.insetY).toBeCloseTo(0);
    expect((card.width - 2 * back.insetX) * back.scale).toBeCloseTo(hero.width);
  });
});

// Like the exits above: jsdom has no layout or CSS, so these stand in boxes and a running morph.
describe("morphs (useMorph)", () => {
  let finish: () => void;
  afterEach(() => {
    delete (HTMLElement.prototype as Partial<HTMLElement>).getAnimations;
    vi.restoreAllMocks();
  });

  function Photo({ layout, photo }: { layout: "card" | "full"; photo: string }) {
    const ref = useMorph(photo);
    return layout === "card" ? <div ref={ref} data-testid="card" /> : <section ref={ref} data-testid="full" />;
  }

  function stage() {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const box = this.dataset.testid === "card" ? { left: 22, top: 56, width: 346, height: 210 } : { left: 0, top: 0, width: 390, height: 330 };
      return { ...box, right: box.left + box.width, bottom: box.top + box.height, x: box.left, y: box.top, toJSON() {} } as DOMRect;
    });
    const finished = new Promise<void>((resolve) => { finish = resolve; });
    HTMLElement.prototype.getAnimations = function (this: HTMLElement) {
      return this.classList.contains("ui-morph") ? ([{ playState: "running", pending: false, finished }] as unknown as Animation[]) : [];
    };
  }

  it("grows the photo from its card when the layout changes, then clears the morph once it ends", async () => {
    stage();
    const { rerender } = render(<Photo layout="card" photo="blob:pothole" />);
    rerender(<Photo layout="full" photo="blob:pothole" />);
    const full = screen.getByTestId("full");
    expect(full).toHaveClass("ui-morph");
    expect(full.style.getPropertyValue("--ui-morph-scale")).toBe(String(346 / 390));
    expect(full.style.getPropertyValue("--ui-morph-y")).toBe("-4px");
    await act(async () => {
      finish();
    });
    expect(full).not.toHaveClass("ui-morph");
    expect(full.style.getPropertyValue("--ui-morph-scale")).toBe("");
  });

  it("doesn't morph one photo into another", () => {
    stage();
    const { rerender } = render(<Photo layout="full" photo="blob:pothole" />);
    rerender(<Photo layout="card" photo="blob:new-photo" />);
    expect(screen.getByTestId("card")).not.toHaveClass("ui-morph");
  });

  it("doesn't morph a photo that stays in its layout", () => {
    stage();
    const { rerender } = render(<Photo layout="full" photo="blob:pothole" />);
    rerender(<Photo layout="full" photo="blob:pothole" />);
    expect(screen.getByTestId("full")).not.toHaveClass("ui-morph");
  });
});
