import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { routes } from "../routes.tsx";
import { mayOpenHomeScreenSteps } from "../screens/Home.tsx";
import { fakeWorker } from "../test/fake-worker.ts";
import { BROWSER_STEPS, detectDevice, isStandalone, stepsFor, type BrowserKind } from "./device.ts";
import { HomeScreenSteps } from "./HomeScreenSteps.tsx";
import { canPromptInstall, listenForInstallPrompt, resetInstallPrompt, type BeforeInstallPromptEvent } from "./install-prompt.ts";

// The Home Screen steps (issue #58): which steps each browser gets, the once-per-device sheet on Home, Chrome's Install
// button, and Settings' Add to Home Screen row.

const UA = {
  iosSafari: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  iosChrome: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
  iosFirefox: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/133.0 Mobile/15E148 Safari/605.1.15",
  iosInstagram: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.25.101",
  iosWebView: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
  iPadDesktopMode: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
  androidChrome: "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  androidWebView: "Mozilla/5.0 (Linux; Android 10; K; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36",
  androidFacebook: "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 [FBAN/EMA;FBLC/en_US;FBAV/444.0.0.0.0;]",
  samsung: "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36",
  androidEdge: "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 EdgA/131.0.0.0",
  androidFirefox: "Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0",
  macChrome: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  windowsEdge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
};

function useUserAgent(userAgent: string, maxTouchPoints = 5) {
  vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue(userAgent);
  // jsdom has no maxTouchPoints, so it is defined here and removed after each test.
  Object.defineProperty(window.navigator, "maxTouchPoints", { value: maxTouchPoints, configurable: true });
}

function useStandalone(mode: "media" | "navigator") {
  if (mode === "media") {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query === "(display-mode: standalone)", media: query }) as MediaQueryList);
  } else {
    Object.defineProperty(window.navigator, "standalone", { value: true, configurable: true });
  }
}

function fireInstallPrompt(outcome: "accepted" | "dismissed" = "dismissed") {
  const event = new Event("beforeinstallprompt", { cancelable: true }) as BeforeInstallPromptEvent;
  const prompt = vi.fn(() => Promise.resolve());
  Object.assign(event, { prompt, userChoice: Promise.resolve({ outcome, platform: "web" }) });
  act(() => {
    window.dispatchEvent(event);
  });
  return { event, prompt };
}

async function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  await screen.findByRole("main");
  if (path === "/") await screen.findByRole("region", { name: /^(Near you|Can’t reach FixFinder)$/ });
  return router;
}

const stepsSheet = () => screen.queryByRole("dialog", { name: "Add FixFinder to your Home Screen" });

beforeEach(() => {
  fakeWorker();
  listenForInstallPrompt();
});

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  resetInstallPrompt();
  delete (window.navigator as { standalone?: boolean }).standalone;
  delete (window.navigator as { maxTouchPoints?: number }).maxTouchPoints;
});

describe("detectDevice", () => {
  const cases: [string, keyof typeof UA, BrowserKind, boolean][] = [
    ["Safari on iPhone", "iosSafari", "ios-safari", true],
    ["Chrome on iPhone", "iosChrome", "ios-chrome", true],
    ["Firefox on iPhone", "iosFirefox", "ios-other", true],
    ["Instagram on iPhone", "iosInstagram", "in-app", true],
    ["a web view inside an iPhone app", "iosWebView", "in-app", true],
    ["Chrome on Android", "androidChrome", "android-chrome", false],
    ["an Android web view", "androidWebView", "in-app", false],
    ["Facebook on Android", "androidFacebook", "in-app", false],
    ["Samsung Internet", "samsung", "other-phone", false],
    ["Edge on Android", "androidEdge", "other-phone", false],
    ["Firefox on Android", "androidFirefox", "other-phone", false],
    ["Chrome on a Mac", "macChrome", "computer", false],
    ["Edge on Windows", "windowsEdge", "computer", false],
  ];
  it.each(cases)("reads %s", (_name, ua, browser, ios) => {
    expect(detectDevice(UA[ua], ua === "macChrome" || ua === "windowsEdge" ? 0 : 5)).toEqual({ browser, ios });
  });

  it("tells an iPad asking for desktop sites from a Mac by its touch points", () => {
    expect(detectDevice(UA.iPadDesktopMode, 5)).toEqual({ browser: "ios-safari", ios: true });
    expect(detectDevice(UA.iPadDesktopMode, 0)).toEqual({ browser: "computer", ios: false });
  });
});

describe("the steps for each browser", () => {
  it("gives Safari on iPhone Apple's menu labels, in order", () => {
    const steps = stepsFor({ browser: "ios-safari", ios: true });
    expect(steps.kind).toBe("steps");
    const text = steps.kind === "steps" ? steps.steps.join(" ") : "";
    expect(text).toMatch(/Share.*Add to Home Screen.*Open as Web App.*Add\./);
  });

  it("gives Chrome on Android Google's menu labels", () => {
    const steps = stepsFor({ browser: "android-chrome", ios: false });
    const text = steps.kind === "steps" ? steps.steps.join(" ") : "";
    expect(text).toMatch(/More \(⋮\).*Install and create shortcut.*Install/);
  });

  it("sends a page inside another app to Safari on iPhone and Chrome on Android", () => {
    const ios = stepsFor({ browser: "in-app", ios: true });
    const android = stepsFor({ browser: "in-app", ios: false });
    expect(ios.kind).toBe("open-elsewhere");
    expect(ios.kind === "open-elsewhere" && ios.intro).toMatch(/open it in Safari/);
    expect(android.kind === "open-elsewhere" && android.intro).toMatch(/open it in Chrome/);
  });

  it("sends other iPhone browsers to Safari, and gives other phone browsers general steps", () => {
    expect(stepsFor({ browser: "ios-other", ios: true })).toMatchObject({ kind: "open-elsewhere", intro: expect.stringMatching(/Safari/) });
    expect(stepsFor({ browser: "other-phone", ios: false })).toMatchObject({ kind: "steps", intro: "In your browser:" });
  });

  it("never says Home where it means the phone's Home Screen", () => {
    for (const make of Object.values(BROWSER_STEPS)) {
      for (const ios of [true, false]) {
        const content = make(ios);
        if (content.kind === "computer") continue;
        for (const line of [content.intro, ...content.steps]) expect(line).not.toMatch(/\bHome\b(?! Screen)/);
      }
    }
  });
});

describe("isStandalone", () => {
  it("is false in a browser tab", () => {
    expect(isStandalone()).toBe(false);
  });
  it("is true when display-mode is standalone (Android, and iPhone web apps)", () => {
    useStandalone("media");
    expect(isStandalone()).toBe(true);
  });
  it("is true when Safari says navigator.standalone", () => {
    useStandalone("navigator");
    expect(isStandalone()).toBe(true);
  });
});

describe("the Home Screen steps on Home", () => {
  it("opens the first time FixFinder is opened in Safari on iPhone, with Safari's steps", async () => {
    useUserAgent(UA.iosSafari);
    await renderAt("/");

    const sheet = await screen.findByRole("dialog", { name: "Add FixFinder to your Home Screen" });
    expect(within(sheet).getByText("In Safari:")).toBeInTheDocument();
    expect(within(sheet).getByText(/tap Add to Home Screen/)).toBeInTheDocument();
  });

  it("opens with Chrome's steps on Android", async () => {
    useUserAgent(UA.androidChrome);
    await renderAt("/");

    const sheet = await screen.findByRole("dialog", { name: "Add FixFinder to your Home Screen" });
    expect(within(sheet).getByText(/Install and create shortcut/)).toBeInTheDocument();
  });

  it("tells a page inside another app how to open it in a browser that can add it, with Copy link", async () => {
    useUserAgent(UA.iosInstagram);
    await renderAt("/");

    const sheet = await screen.findByRole("dialog", { name: "Add FixFinder to your Home Screen" });
    expect(within(sheet).getByText(/open it in Safari/)).toBeInTheDocument();
    expect(within(sheet).getByRole("button", { name: "Copy link" })).toBeInTheDocument();
  });

  it("closes with one tap and never opens by itself again on that device", async () => {
    useUserAgent(UA.iosSafari);
    await renderAt("/");

    const sheet = await screen.findByRole("dialog", { name: "Add FixFinder to your Home Screen" });
    fireEvent.click(within(sheet).getByRole("button", { name: "Got it" }));
    expect(stepsSheet()).not.toBeInTheDocument();

    // A new visit on the same device.
    cleanup();
    await renderAt("/");
    expect(stepsSheet()).not.toBeInTheDocument();
  });

  it("counts a tap outside the sheet as closing it", async () => {
    useUserAgent(UA.androidChrome);
    await renderAt("/");
    await screen.findByRole("dialog", { name: "Add FixFinder to your Home Screen" });

    fireEvent.click(document.querySelector(".ui-backdrop")!);
    expect(stepsSheet()).not.toBeInTheDocument();
    expect(mayOpenHomeScreenSteps(false)).toBe(false);
  });

  it("counts leaving Home while it's open (the back gesture) as closing it", async () => {
    useUserAgent(UA.androidChrome);
    await renderAt("/");
    await screen.findByRole("dialog", { name: "Add FixFinder to your Home Screen" });

    // Gone without a tap on the sheet, then a new visit on the same device.
    cleanup();
    await renderAt("/");
    expect(stepsSheet()).not.toBeInTheDocument();
  });

  it("shows the address to copy by hand when the browser blocks Copy link", async () => {
    useUserAgent(UA.iosInstagram);
    Object.defineProperty(window.navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("blocked")) }, configurable: true });
    try {
      await renderAt("/");
      const sheet = await screen.findByRole("dialog", { name: "Add FixFinder to your Home Screen" });
      await act(async () => {
        fireEvent.click(within(sheet).getByRole("button", { name: "Copy link" }));
      });
      const address = within(sheet).getByRole("textbox", { name: "Copy this address" });
      expect(address).toHaveValue(window.location.origin + "/");
      expect(address).toHaveAttribute("readonly");
      expect(address).toHaveFocus();
      expect(within(sheet).getByText(/copy the link below/)).toBeInTheDocument();
      expect(within(sheet).queryByRole("button", { name: "Copy link" })).not.toBeInTheDocument();
    } finally {
      delete (window.navigator as { clipboard?: unknown }).clipboard;
    }
  });

  it("never opens when FixFinder was launched from the phone's Home Screen", async () => {
    useUserAgent(UA.iosSafari);
    useStandalone("navigator");
    await renderAt("/");
    expect(stepsSheet()).not.toBeInTheDocument();
  });

  it("never opens by itself on a computer", async () => {
    useUserAgent(UA.macChrome, 0);
    await renderAt("/");
    expect(stepsSheet()).not.toBeInTheDocument();
  });

  it("waits when something else is on screen, and saves nothing, so it can open on a later visit", () => {
    useUserAgent(UA.iosSafari);
    // A notice, a report in progress, a sign-in being picked back up, or Add update.
    expect(mayOpenHomeScreenSteps(true)).toBe(false);
    // Another sheet.
    const other = document.createElement("div");
    other.setAttribute("role", "dialog");
    other.setAttribute("aria-modal", "true");
    document.body.append(other);
    expect(mayOpenHomeScreenSteps(false)).toBe(false);
    other.remove();
    // Nothing was saved, so with nothing in the way it opens.
    expect(mayOpenHomeScreenSteps(false)).toBe(true);
  });

  it("never opens over Home's can't-reach notice, and saves nothing, so it can open on a later visit", async () => {
    useUserAgent(UA.iosSafari);
    fakeWorker().setDown(true);
    await renderAt("/");
    expect(screen.getByRole("region", { name: "Can’t reach FixFinder" })).toBeInTheDocument();
    expect(stepsSheet()).not.toBeInTheDocument();
    expect(mayOpenHomeScreenSteps(false)).toBe(true);
  });
});

describe("Chrome's Install button", () => {
  const device = { browser: "android-chrome", ios: false } as const;

  it("shows only once Chrome has offered its install prompt, even if that comes after the sheet opened", () => {
    render(<HomeScreenSteps open onClose={() => {}} device={device} />);
    expect(screen.queryByRole("button", { name: "Install" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Got it" })).toBeInTheDocument();

    const { event } = fireInstallPrompt();
    expect(event.defaultPrevented).toBe(true);
    expect(screen.getByRole("button", { name: "Install" })).toBeInTheDocument();
    // The written steps stay as the fallback.
    expect(screen.getByText(/Install and create shortcut/)).toBeInTheDocument();
  });

  it("opens Chrome's prompt in one tap, then drops it and keeps the written steps when dismissed", async () => {
    const onClose = vi.fn();
    render(<HomeScreenSteps open onClose={onClose} device={device} />);
    const { prompt } = fireInstallPrompt("dismissed");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Install" }));
    });
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(canPromptInstall()).toBe(false);
    expect(screen.queryByRole("button", { name: "Install" })).not.toBeInTheDocument();
    expect(screen.getByText(/Install and create shortcut/)).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes the sheet once the user accepts", async () => {
    const onClose = vi.fn();
    render(<HomeScreenSteps open onClose={onClose} device={device} />);
    fireInstallPrompt("accepted");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Install" }));
    });
    expect(onClose).toHaveBeenCalled();
    expect(canPromptInstall()).toBe(false);
  });

  it("drops the prompt when FixFinder is installed some other way", () => {
    render(<HomeScreenSteps open onClose={() => {}} device={device} />);
    fireInstallPrompt();
    act(() => {
      window.dispatchEvent(new Event("appinstalled"));
    });
    expect(screen.queryByRole("button", { name: "Install" })).not.toBeInTheDocument();
  });

  it("doesn't show on a page inside another app, which has no prompt to open", () => {
    render(<HomeScreenSteps open onClose={() => {}} device={{ browser: "in-app", ios: false }} />);
    fireInstallPrompt();
    expect(screen.queryByRole("button", { name: "Install" })).not.toBeInTheDocument();
  });
});

describe("Settings' Add to Home Screen row", () => {
  it("is a real row on a phone that reopens the steps, even after they were closed", async () => {
    localStorage.setItem("fixfinder.homeScreenSteps.seen", "1");
    useUserAgent(UA.androidChrome);
    await renderAt("/settings");

    const group = screen.getByRole("list", { name: "On your phone" });
    const row = within(group).getByText("Add to Home Screen").closest("button")!;
    expect(row).not.toBeNull();
    fireEvent.click(row);
    const sheet = screen.getByRole("dialog", { name: "Add FixFinder to your Home Screen" });
    expect(within(sheet).getByText(/Install and create shortcut/)).toBeInTheDocument();
    fireEvent.click(within(sheet).getByRole("button", { name: "Got it" }));
    expect(stepsSheet()).not.toBeInTheDocument();
  });

  it("is hidden when FixFinder runs from the phone's Home Screen", async () => {
    useUserAgent(UA.iosSafari);
    useStandalone("media");
    await renderAt("/settings");
    expect(screen.queryByText("Add to Home Screen")).not.toBeInTheDocument();
  });

  it("on a computer says FixFinder is made for the phone, and opens nothing", async () => {
    useUserAgent(UA.macChrome, 0);
    await renderAt("/settings");

    const group = screen.getByRole("list", { name: "On your phone" });
    expect(within(group).getByText(/FixFinder is made for the phone\. Open .+ on one/)).toBeInTheDocument();
    // A plain row: no button behind it, so it doesn't look tappable when it opens nothing.
    expect(group.querySelector("button")).toBeNull();
  });
});
