import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { BigMark, Button, CheckBadge, Count, JoinedChip, morphFrom, PhotoButton, useMorph, ReportCard, ReportPhoto, ReportRow, ReportStatus, Sheet, StepList, Swap, Toast, ToastProvider, useToast } from "./index.ts";
import { PartsPage } from "./PartsPage.tsx";
import { fakeAudio } from "../test/fake-audio.ts";
import { fakeHaptics } from "../test/fake-haptics.ts";
import { CUES, playCue, resetChimeForTests, setSoundsOn, type Cue } from "./chime.ts";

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

  it("shows the latest problem update under the sent line, green with a check only when it is marked Resolved", () => {
    render(
      <>
        <ReportStatus sent="Sent to Berkeley Public Works · Nov 12" update={{ text: "Still fills with water after rain.", byline: "Nov 16" }} />
        <ReportStatus sent="Sent to Berkeley Public Works · Oct 28" update={{ text: "The street sign is back on its post.", byline: "Lena O. · Nov 6", resolved: true }} />
      </>,
    );
    const open = screen.getByText("Still fills with water after rain.").closest(".ui-status-item");
    const resolved = screen.getByText("The street sign is back on its post.").closest(".ui-status-item");
    expect(open).not.toHaveClass("is-ok");
    expect(resolved).toHaveClass("is-ok");
    expect(screen.getAllByRole("img", { name: "Reported resolved" })).toHaveLength(1);
    expect(resolved).toContainElement(screen.getByRole("img", { name: "Reported resolved" }));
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

  it("puts the photo from whoever reported it resolved beside the first one, labeled Before and After", () => {
    render(<ReportPhoto src="/before.webp" after="/after.webp" />);
    expect(screen.getByRole("img", { name: "Photo of the problem" })).toHaveAttribute("src", "/before.webp");
    expect(screen.getByRole("img", { name: "Photo after it was resolved" })).toHaveAttribute("src", "/after.webp");
    expect(screen.getByText("Before")).toBeInTheDocument();
    expect(screen.getByText("After")).toBeInTheDocument();
  });

  it("shows a report row's status and date on one line: Sent, or Reported resolved in green", () => {
    render(
      <>
        <ReportRow title="Pothole" place="2160 Shattuck Ave" date="Nov 14" />
        <ReportRow title="Fallen street sign" place="Hearst Ave & Oxford St" resolved date="Nov 6" />
      </>,
    );
    expect(screen.getByText("Sent · Nov 14")).not.toHaveClass("is-ok");
    expect(screen.getByText("Reported resolved · Nov 6")).toHaveClass("ui-rstatus", "is-ok");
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

  it("calls the photo action straight from the camera button, with no menu of its own", () => {
    const onPhoto = vi.fn();
    render(<PhotoButton onPhoto={onPhoto} />);
    fireEvent.click(screen.getByRole("button", { name: "Add a photo" }));
    expect(onPhoto).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: "Take a photo" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Choose a photo" })).not.toBeInTheDocument();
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

  it("plays each cue from the Sounds part, and its Sounds row turns them all off", () => {
    const audio = fakeAudio();
    render(
      <MemoryRouter initialEntries={["/parts"]}>
        <PartsPage />
      </MemoryRouter>,
    );
    const part = within(screen.getByRole("region", { name: "Sounds" }));
    for (const cue of ["join", "found", "sent", "fail"]) {
      fireEvent.click(part.getByRole("button", { name: cue }));
      audio.advance(1);
    }
    expect(audio.played()).toEqual(["join", "found", "sent", "fail"]);
    const sounds = part.getByRole("switch", { name: /^Sounds/ });
    fireEvent.click(sounds);
    expect(sounds).toHaveAttribute("aria-checked", "false");
    fireEvent.click(part.getByRole("button", { name: "join" }));
    expect(audio.played()).toHaveLength(4);
  });

  it("replays the sparks and chime from Again beside the Joined chip on the parts page", () => {
    const audio = fakeAudio();
    render(
      <MemoryRouter initialEntries={["/parts"]}>
        <PartsPage />
      </MemoryRouter>,
    );
    const joined = within(screen.getByRole("region", { name: "Joined" }));
    const again = joined.getAllByRole("button", { name: "Again" })[0];
    fireEvent.click(again);
    expect(again.parentElement!.querySelector(".ui-sparks")).not.toBeNull();
    expect(audio.chimes()).toBe(1);
    audio.advance(1);
    fireEvent.click(again);
    expect(audio.chimes()).toBe(2);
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

// The "that worked" moment (Joined.tsx). Without CSS nothing plays, so a beat settles at once; animating() stands in a
// running animation on the parts named, as a browser has from ui.css.
describe("the joined moment", () => {
  let finish: () => void;
  afterEach(() => {
    delete (HTMLElement.prototype as Partial<HTMLElement>).getAnimations;
  });
  function animating(selector: string) {
    const finished = new Promise<void>((resolve) => { finish = resolve; });
    HTMLElement.prototype.getAnimations = function (this: HTMLElement) {
      return (this.matches(selector) ? [{ playState: "running", pending: false, finished }] : []) as unknown as Animation[];
    };
  }

  it("a fresh Joined chip draws its check, holds Leave, and settles once its beat has played", async () => {
    animating(".ui-joined");
    const settled = vi.fn();
    const { container } = render(<JoinedChip fresh onSettled={settled} onLeave={() => {}} />);
    expect(container.querySelector(".ui-joined")).toHaveClass("is-fresh");
    expect(container.querySelector(".ui-drawn-check")).not.toBeNull();
    // Leave waits for the beat.
    expect(screen.queryByRole("button", { name: "Joined" })).toBeNull();
    expect(settled).not.toHaveBeenCalled();
    await act(async () => finish());
    expect(settled).toHaveBeenCalledTimes(1);
    expect(container.querySelector(".ui-joined")).not.toHaveClass("is-fresh");
    expect(screen.getByRole("button", { name: "Joined" })).toBeInTheDocument();
  });

  it("a Joined chip that was already there plays nothing and settles at once", () => {
    animating(".ui-joined");
    const settled = vi.fn();
    const { container } = render(<JoinedChip onSettled={settled} onLeave={() => {}} />);
    expect(container.querySelector(".ui-joined")).not.toHaveClass("is-fresh");
    expect(container.querySelector(".ui-drawn-check")).toBeNull();
    expect(settled).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Joined" })).toBeInTheDocument();
  });

  it("a rejoin during the chip's fade-out still plays its beat and settles", async () => {
    animating(".ui-joined-slot");
    const settled = vi.fn();
    const chip = (joined: boolean, fresh: boolean) => <JoinedChip joined={joined} fresh={fresh} onSettled={settled} />;
    const { container, rerender } = render(chip(true, false));
    settled.mockClear();
    rerender(chip(false, false));
    expect(container.querySelector(".ui-joined-slot")).toHaveAttribute("data-state", "closing");
    rerender(chip(true, true));
    // Nothing plays on the chip itself in jsdom, so its beat settles at once: it did start again.
    expect(settled).toHaveBeenCalledTimes(1);
  });

  it("a list asked to settle once its steps have already finished settles at once", () => {
    const settled = vi.fn();
    const steps = [{ title: "Finding who is responsible", detail: "Berkeley Public Works", status: "done" as const }];
    const { rerender } = render(<StepList steps={steps} />);
    expect(settled).not.toHaveBeenCalled();
    rerender(<StepList steps={steps} onSettled={settled} />);
    expect(settled).toHaveBeenCalledTimes(1);
  });

  it("a step that finishes while its list shows draws its check on, and the list settles once that arrival has played", async () => {
    animating(".ui-step.is-arriving");
    const settled = vi.fn();
    const list = (party: "current" | "done") => (
      <StepList
        onSettled={settled}
        steps={[
          { title: "Pinning down the location", detail: "Here", status: "done" },
          { title: "Finding who is responsible", detail: "Berkeley Public Works", status: party },
        ]}
      />
    );
    const { container, rerender } = render(list("current"));
    // Already done when the list opened: plain check, nothing to wait for.
    expect(container.querySelector(".ui-drawn-check")).toBeNull();
    expect(settled).not.toHaveBeenCalled();
    rerender(list("done"));
    expect(screen.getAllByRole("listitem")[1].querySelector(".ui-drawn-check")).not.toBeNull();
    expect(settled).not.toHaveBeenCalled();
    await act(async () => finish());
    expect(settled).toHaveBeenCalledTimes(1);
  });

  it("a fresh Joined chip bursts sparks and plays the chime once, after a tap has unlocked sound", () => {
    const audio = fakeAudio();
    fireEvent.click(document.body);
    const { container } = render(<JoinedChip fresh />);
    expect(container.querySelectorAll(".ui-sparks .ui-spark")).toHaveLength(8);
    expect(container.querySelector(".ui-sparks")).toHaveAttribute("aria-hidden", "true");
    // Outside the chip's entry, so the beat settles on its own timing.
    expect(container.querySelector(".ui-joined .ui-sparks")).toBeNull();
    expect(audio.chimes()).toBe(1);
  });

  it("a Joined chip that was already there has no sparks and no chime", () => {
    const audio = fakeAudio();
    fireEvent.click(document.body);
    const { container } = render(<JoinedChip />);
    expect(container.querySelector(".ui-sparks")).toBeNull();
    expect(audio.chimes()).toBe(0);
  });

  it("the chime stays quiet until a tap or key press has unlocked sound, and the sparks still play", () => {
    const audio = fakeAudio();
    const { container } = render(<JoinedChip fresh />);
    expect(container.querySelector(".ui-sparks")).not.toBeNull();
    expect(audio.chimes()).toBe(0);
  });

  it("the sparks stay to finish once the screen stops calling the chip fresh", () => {
    fakeAudio();
    const { container, rerender } = render(<JoinedChip fresh />);
    rerender(<JoinedChip fresh={false} />);
    expect(container.querySelector(".ui-sparks")).not.toBeNull();
  });

  it("joining again plays it again, but one join never chimes twice", () => {
    const audio = fakeAudio();
    fireEvent.click(document.body);
    const { rerender } = render(<><JoinedChip key="a" fresh /><JoinedChip key="b" fresh /></>);
    expect(audio.chimes()).toBe(1);
    audio.advance(1);
    rerender(<><JoinedChip key="c" fresh /></>);
    expect(audio.chimes()).toBe(2);
  });

  it("still chimes once when the joining tap is the one that wakes a suspended sound", async () => {
    const audio = fakeAudio({ suspended: true });
    fireEvent.click(document.body);
    render(<JoinedChip fresh />);
    expect(audio.chimes()).toBe(0);
    await act(async () => {});
    expect(audio.chimes()).toBe(1);
  });

  it("Sent's fresh big check plays sent and a bigger burst once; without fresh, neither", () => {
    const audio = fakeAudio();
    fireEvent.click(document.body);
    const { container, rerender } = render(<BigMark tone="ok" fresh />);
    expect(container.querySelectorAll(".ui-bigmark .ui-sparks.is-mark .ui-spark")).toHaveLength(12);
    rerender(<BigMark tone="ok" fresh />);
    expect(audio.played()).toEqual(["sent"]);
    render(<BigMark tone="ok" />);
    expect(audio.played()).toEqual(["sent"]);
    expect(document.querySelectorAll(".ui-sparks")).toHaveLength(1);
  });

  it("each cue has its own notes: found is the strum's first two, sent the strum plus one on top, fail two stepping down", () => {
    expect(CUES.found.notes).toEqual(CUES.join.notes.slice(0, 2));
    expect(CUES.sent.notes.slice(0, -1)).toEqual(CUES.join.notes);
    expect(CUES.sent.notes.at(-1)).toBeGreaterThan(CUES.join.notes.at(-1)!);
    expect(CUES.fail.notes).toHaveLength(2);
    expect(CUES.fail.notes[1]).toBeLessThan(CUES.fail.notes[0]!);
    expect(CUES.fail.gap).toBeGreaterThan(CUES.join.gap);
    // Never louder than the strum.
    const loudest = (cue: keyof typeof CUES) => Math.max(...CUES[cue].levels);
    expect(loudest("fail")).toBeLessThanOrEqual(loudest("join"));
  });

  it("the same cue twice in a moment plays once, but a different cue still plays", () => {
    const audio = fakeAudio();
    fireEvent.click(document.body);
    playCue("fail");
    playCue("fail");
    playCue("join");
    expect(audio.played()).toEqual(["fail", "join"]);
  });

  it("a tap brings sound back after iOS interrupted it, in a new context, even though resume fails", () => {
    const audio = fakeAudio();
    fireEvent.click(document.body);
    audio.background();
    fireEvent.click(document.body);
    expect(audio.contexts()).toEqual(["closed", "running"]);
    playCue("sent");
    expect(audio.played()).toEqual(["sent"]);
  });

  it("one tap makes one context, even when the browser starts it suspended and the tap's click follows its touchend", async () => {
    const audio = fakeAudio({ suspended: true });
    fireEvent.touchEnd(document.body);
    fireEvent.click(document.body);
    expect(audio.contexts()).toEqual(["suspended"]);
    await act(async () => {});
    expect(audio.contexts()).toEqual(["running"]);
    playCue("join");
    expect(audio.played()).toEqual(["join"]);
  });

  it("a wake-up iOS never answers doesn't stop a later tap from bringing sound back", () => {
    const audio = fakeAudio();
    fireEvent.click(document.body);
    audio.background({ hang: true });
    // A cue asked for while interrupted starts a resume that never answers.
    playCue("found");
    const now = performance.now();
    const clock = vi.spyOn(performance, "now").mockReturnValue(now + 2000);
    fireEvent.click(document.body);
    clock.mockRestore();
    expect(audio.contexts()).toEqual(["closed", "running"]);
    playCue("sent");
    expect(audio.played()).toEqual(["sent"]);
  });

  it("drops a cue while sound is interrupted and no tap has brought it back", async () => {
    const audio = fakeAudio();
    fireEvent.click(document.body);
    audio.background();
    playCue("found");
    await act(async () => {});
    expect(audio.played()).toEqual([]);
  });

  it("does nothing without Web Audio", () => {
    resetChimeForTests();
    fireEvent.click(document.body);
    expect(() => render(<JoinedChip fresh />)).not.toThrow();
  });

  it("Swap keeps the old content leaving beside the new only when the change was played", async () => {
    animating(".ui-swap-out");
    const swap = (id: string, play: boolean) => <Swap id={id} play={play}>{id}</Swap>;
    const { container, rerender } = render(swap("Join", false));
    rerender(swap("Joined", false));
    expect(container.querySelector(".ui-swap-out")).toBeNull();
    expect(container.querySelector(".ui-swap-in")).not.toHaveClass("is-entering");
    rerender(swap("Join", true));
    expect(container.querySelector(".ui-swap-out")).toHaveTextContent("Joined");
    expect(container.querySelector(".ui-swap-in")).toHaveClass("is-entering");
    await act(async () => finish());
    expect(container.querySelector(".ui-swap-out")).toBeNull();
  });

  it("Swap says when a played change has finished, and not for a change it didn't play", async () => {
    animating(".ui-swap-out");
    const settled = vi.fn();
    const swap = (id: number, play: boolean) => <Swap id={id} play={play} motion="tick" onSettled={settled}>{id}</Swap>;
    const { rerender } = render(swap(4, false));
    rerender(swap(5, false));
    expect(settled).not.toHaveBeenCalled();
    rerender(swap(4, true));
    expect(settled).not.toHaveBeenCalled();
    await act(async () => finish());
    expect(settled).toHaveBeenCalledTimes(1);
  });

  it("Count clears its tick when the new number matches the tick's own key (leaving 2 for 1)", async () => {
    animating(".ui-swap-out");
    const { container, rerender } = render(<Count value={2} play />);
    rerender(<Count value={1} play />);
    rerender(<Count value={2} play />);
    rerender(<Count value={1} play />);
    expect(container.querySelectorAll(".ui-swap-out")).toHaveLength(1);
    await act(async () => finish());
    expect(container.querySelector(".ui-swap-out")).toBeNull();
    expect(container.querySelector(".ui-swap")).toHaveTextContent(/^1$/);
  });

  it("Swap plays on arrival from what showed before the page opened", () => {
    animating(".ui-swap-out");
    const { container } = render(<Swap id="Rabble" from="Problem" play>Rabble</Swap>);
    expect(container.querySelector(".ui-swap-out")).toHaveTextContent("Problem");
    expect(container.querySelector(".ui-swap-in")).toHaveClass("is-entering");
  });

  it("Count ticks up on a join and down on a leave", () => {
    animating(".ui-swap-out");
    const { container, rerender } = render(<Count value={4} play />);
    rerender(<Count value={5} play />);
    expect(container.querySelector(".ui-swap")).not.toHaveClass("is-down");
    rerender(<Count value={4} play afterSheet />);
    expect(container.querySelector(".ui-swap")).toHaveClass("is-down", "is-after-sheet");
    expect(container.querySelector(".ui-swap-in")).toHaveTextContent("4");
  });

  it("Count ticks from the number before when its page was opened by the join", () => {
    const { container } = render(<Count value={5} from={4} play />);
    expect(container.querySelector(".ui-swap-in")).toHaveClass("is-entering");
    expect(container.querySelector(".ui-swap")).not.toHaveClass("is-down");
  });
});

describe("haptics", () => {
  const ALL: Cue[] = ["join", "found", "sent", "fail"];

  it.each([true, false])("each cue gives its haptic once, with Sounds on: %s", (on) => {
    const audio = fakeAudio();
    const haptics = fakeHaptics();
    setSoundsOn(on);
    // Sounds off is kept on the device; put it back for the next test.
    onTestFinished(() => setSoundsOn(true));
    fireEvent.click(document.body);
    for (const cue of ALL) playCue(cue);
    expect(haptics.felt()).toEqual(ALL.map((cue) => CUES[cue].buzz));
    expect(audio.played()).toEqual(on ? ALL : []);
  });

  it("fail buzzes twice, and the positive cues once", () => {
    expect(CUES.fail.buzz).toHaveLength(3);
    for (const cue of ["join", "found", "sent"] as const) expect(CUES[cue].buzz).toHaveLength(1);
  });

  it("gives the haptic before any tap has unlocked sound", () => {
    resetChimeForTests();
    const haptics = fakeHaptics();
    playCue("sent");
    expect(haptics.felt()).toEqual([CUES.sent.buzz]);
  });

  it("the same cue twice in a moment buzzes once, but a different cue still buzzes", () => {
    resetChimeForTests();
    const haptics = fakeHaptics();
    playCue("fail");
    playCue("fail");
    playCue("join");
    expect(haptics.felt()).toEqual([CUES.fail.buzz, CUES.join.buzz]);
  });

  it("does nothing, and nothing breaks, without the vibration API (iPhone, desktop)", () => {
    resetChimeForTests();
    expect("vibrate" in navigator).toBe(false);
    for (const cue of ALL) expect(() => playCue(cue)).not.toThrow();
  });

  it("the cue buttons on /parts give the haptic too", () => {
    resetChimeForTests();
    const haptics = fakeHaptics();
    render(
      <MemoryRouter initialEntries={["/parts"]}>
        <PartsPage />
      </MemoryRouter>,
    );
    const sounds = screen.getByRole("region", { name: "Sounds" });
    fireEvent.click(within(sounds).getByRole("button", { name: "fail" }));
    expect(haptics.felt()).toEqual([CUES.fail.buzz]);
  });
});

// Sent and Resolved play the same beat as Joined (#92): the mark pops in while its check draws on, and what the user
// just added rises into place. Without CSS nothing plays, so these check what each part asks ui.css to play.
describe("the wins", () => {
  it("draws Sent's big green check only when the report was just sent", () => {
    const { container, rerender } = render(<BigMark tone="ok" fresh />);
    const mark = container.querySelector(".ui-bigmark");
    expect(mark).toHaveClass("is-ok", "is-fresh");
    expect(mark?.querySelector(".ui-drawn-check")).not.toBeNull();
    rerender(<BigMark tone="ok" />);
    expect(container.querySelector(".ui-bigmark")).not.toHaveClass("is-fresh");
    expect(container.querySelector(".ui-drawn-check")).toBeNull();
    expect(container.querySelector(".ui-bigmark .ui-icon")).not.toBeNull();
  });

  it("keeps the amber big mark as it was", () => {
    const { container } = render(<BigMark icon="pinOff" />);
    expect(container.querySelector(".ui-bigmark")).not.toHaveClass("is-ok");
    expect(container.querySelector(".ui-bigmark")).not.toHaveClass("is-fresh");
  });

  it("plays the small green check's beat only when fresh, and names it when asked", () => {
    const { container, rerender } = render(<CheckBadge fresh label="Reported resolved" />);
    expect(screen.getByRole("img", { name: "Reported resolved" })).toHaveClass("ui-resolved-check", "is-fresh");
    expect(container.querySelector(".ui-drawn-check")).not.toBeNull();
    rerender(<CheckBadge />);
    expect(container.querySelector(".ui-resolved-check")).not.toHaveClass("is-fresh");
    expect(container.querySelector(".ui-drawn-check")).toBeNull();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("raises a fresh update into Report status after the sheet, with a resolved one's check drawing on", () => {
    const resolved = { text: "Resolved", byline: "Dec 5", resolved: true };
    const { container, rerender } = render(<ReportStatus sent="Sent to Berkeley Public Works · Nov 12" update={resolved} fresh afterSheet />);
    const item = screen.getByText("Resolved").closest(".ui-status-item");
    expect(item).toHaveClass("ui-rise", "is-after-sheet");
    expect(screen.getByRole("img", { name: "Reported resolved" })).toHaveClass("is-fresh");
    expect(container.querySelector(".ui-drawn-check")).not.toBeNull();
    // The sent line doesn't move: only the update arrived.
    expect(screen.getByText("Sent to Berkeley Public Works · Nov 12").closest(".ui-status-item")).not.toHaveClass("ui-rise");
    rerender(<ReportStatus sent="Sent to Berkeley Public Works · Nov 12" update={resolved} />);
    expect(screen.getByText("Resolved").closest(".ui-status-item")).not.toHaveClass("ui-rise");
    expect(screen.getByRole("img", { name: "Reported resolved" })).not.toHaveClass("is-fresh");
  });

  it("raises a fresh report card into its place", () => {
    render(
      <>
        <ReportCard title="Pothole" place="Shattuck Ave" sent="Sent to Berkeley Public Works" fresh />
        <ReportCard title="Streetlight" place="Telegraph Ave" sent="Sent to Berkeley Public Works" />
      </>,
    );
    expect(screen.getByRole("button", { name: /Pothole/ })).toHaveClass("ui-card", "ui-rise");
    expect(screen.getByRole("button", { name: /Streetlight/ })).not.toHaveClass("ui-rise");
  });
});

describe("the toast slot", () => {
  function Leave() {
    const say = useToast();
    return <Button onClick={() => say("You left the rabble")}>Leave</Button>;
  }

  it("shows what a screen says, in the one slot", () => {
    render(<ToastProvider><Leave /></ToastProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Leave" }));
    fireEvent.click(screen.getByRole("button", { name: "Leave" }));
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(screen.getByRole("status")).toHaveTextContent("You left the rabble");
  });

  it("goes away by itself", () => {
    vi.useFakeTimers();
    render(<ToastProvider><Leave /></ToastProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Leave" }));
    act(() => vi.advanceTimersByTime(3000));
    expect(screen.queryByRole("status")).toBeNull();
    vi.useRealTimers();
  });

  it("a toast without an action has no button and goes after 3 s", () => {
    vi.useFakeTimers();
    render(<ToastProvider><Leave /></ToastProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Leave" }));
    const toast = screen.getByRole("status");
    expect(toast).not.toHaveClass("has-action");
    expect(within(toast).queryByRole("button")).toBeNull();
    act(() => vi.advanceTimersByTime(3000));
    expect(screen.queryByRole("status")).toBeNull();
    vi.useRealTimers();
  });

  it("a toast with an action stays up longer, and its button runs the action and closes it", () => {
    vi.useFakeTimers();
    const undo = vi.fn();
    function LeaveWithUndo() {
      const say = useToast();
      return <Button onClick={() => say("You left the rabble", { label: "Undo", onClick: undo })}>Leave</Button>;
    }
    render(<ToastProvider><LeaveWithUndo /></ToastProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Leave" }));
    act(() => vi.advanceTimersByTime(3000));
    const toast = screen.getByRole("status");
    expect(toast).toHaveClass("has-action");
    fireEvent.click(within(toast).getByRole("button", { name: "Undo" }));
    expect(undo).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("status")).toBeNull();
    vi.useRealTimers();
  });

  it("a toast with an action waits while the pointer is over it or focus is inside it, then goes on from there", () => {
    vi.useFakeTimers();
    function LeaveWithUndo() {
      const say = useToast();
      return <Button onClick={() => say("You left the rabble", { label: "Undo", onClick: () => {} })}>Leave</Button>;
    }
    render(<ToastProvider><LeaveWithUndo /></ToastProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Leave" }));
    act(() => vi.advanceTimersByTime(2000));
    const toast = screen.getByRole("status");
    fireEvent.pointerEnter(toast);
    act(() => vi.advanceTimersByTime(10000));
    expect(screen.getByRole("status")).toBeInTheDocument();
    fireEvent.pointerLeave(toast);
    // Focus inside holds it too, until it leaves the toast.
    fireEvent.focus(within(toast).getByRole("button", { name: "Undo" }));
    act(() => vi.advanceTimersByTime(10000));
    expect(screen.getByRole("status")).toBeInTheDocument();
    fireEvent.blur(within(toast).getByRole("button", { name: "Undo" }));
    // 4 s were left when the pointer came over it.
    act(() => vi.advanceTimersByTime(3999));
    expect(screen.getByRole("status")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByRole("status")).toBeNull();
    vi.useRealTimers();
  });

  it("say returns a close for that toast, which leaves a newer one alone", () => {
    let close = () => {};
    function Two() {
      const say = useToast();
      return (
        <>
          <Button onClick={() => { close = say("You left the rabble", { label: "Undo", onClick: () => {} }); }}>Leave</Button>
          <Button onClick={() => say("Report text copied")}>Copy</Button>
        </>
      );
    }
    render(<ToastProvider><Two /></ToastProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Leave" }));
    act(() => close());
    expect(screen.queryByRole("status")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Leave" }));
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    act(() => close());
    expect(screen.getByRole("status")).toHaveTextContent("Report text copied");
  });

  it("a toast with an action still goes away by itself, after 6 s", () => {
    vi.useFakeTimers();
    function LeaveWithUndo() {
      const say = useToast();
      return <Button onClick={() => say("You left the rabble", { label: "Undo", onClick: () => {} })}>Leave</Button>;
    }
    render(<ToastProvider><LeaveWithUndo /></ToastProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Leave" }));
    act(() => vi.advanceTimersByTime(6000));
    expect(screen.queryByRole("status")).toBeNull();
    vi.useRealTimers();
  });

  it("needs a ToastProvider", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Leave />)).toThrow(/ToastProvider/);
  });
});
