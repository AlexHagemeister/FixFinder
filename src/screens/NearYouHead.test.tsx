import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reloadPage } from "../flow/reload.ts";
import { reverseGeocode, type ReverseGeocode } from "../location/nominatim.ts";
import { routes } from "../routes.tsx";
import { fakeWorker } from "../test/fake-worker.ts";

// The line under Home's Near you heading (issue #103): roughly where the user is, or that the feed is newest first and
// how to turn location on. Home against the seed-data stand-in Worker, with the phone's location stubbed.

vi.mock("../location/nominatim.ts", () => ({ reverseGeocode: vi.fn() }));
vi.mock("../flow/reload.ts", () => ({ reloadPage: vi.fn() }));

const STATION: ReverseGeocode = {
  name: "Downtown Berkeley",
  category: "railway",
  type: "station",
  address: { railway: "Downtown Berkeley", house_number: "2160", road: "Shattuck Avenue", city: "Berkeley" },
  latitude: 37.8701,
  longitude: -122.2681,
};

type Success = (position: { coords: { latitude: number; longitude: number; accuracy: number } }) => void;
type Failure = (error: { code: number; message: string }) => void;

/** Stands in for navigator.geolocation. Each call waits until the test answers it. */
function stubGeolocation() {
  const pending: { success: Success; failure: Failure }[] = [];
  const getCurrentPosition = vi.fn((success: Success, failure: Failure) => pending.push({ success, failure }));
  Object.defineProperty(navigator, "geolocation", { value: { getCurrentPosition }, configurable: true });
  return {
    getCurrentPosition,
    allow: () => pending.shift()!.success({ coords: { latitude: 37.870_12, longitude: -122.268_12, accuracy: 10 } }),
    deny: () => pending.shift()!.failure({ code: 1, message: "" }),
    fail: () => pending.shift()!.failure({ code: 2, message: "" }),
    timeOut: () => pending.shift()!.failure({ code: 3, message: "" }),
  };
}

function stubPermission(state: PermissionState) {
  Object.defineProperty(navigator, "permissions", { value: { query: vi.fn(async () => ({ state })) }, configurable: true });
}

/** The settings steps don't open: the sheet would open within a render or two, so give it that long. */
async function expectNoSheet() {
  await expect(screen.findByRole("dialog", { name: "Turn on location" }, { timeout: 300 })).rejects.toThrow();
}

async function renderHome() {
  const router = createMemoryRouter(routes, { initialEntries: ["/"] });
  render(<RouterProvider router={router} />);
  const region = await screen.findByRole("region", { name: "Near you" });
  return { router, nearYou: within(region) };
}

beforeEach(() => {
  fakeWorker();
  vi.mocked(reverseGeocode).mockResolvedValue(STATION);
  // Only Date is faked, so a denial can be timed as the phone's own (instant) or a person's (seconds later).
  vi.useFakeTimers({ toFake: ["Date"] });
});

afterEach(() => {
  vi.useRealTimers();
  vi.mocked(reverseGeocode).mockReset();
  vi.mocked(reloadPage).mockReset();
  sessionStorage.clear();
  Reflect.deleteProperty(navigator, "geolocation");
  Reflect.deleteProperty(navigator, "permissions");
  // The phone-browser test's user agent, touch points, and Home Screen steps seen.
  vi.restoreAllMocks();
  Reflect.deleteProperty(window.navigator, "maxTouchPoints");
  localStorage.clear();
});

describe("Near you's line", () => {
  it("with location already allowed, says roughly where the user is, from the rounded position", async () => {
    stubPermission("granted");
    const phone = stubGeolocation();
    const pending = renderHome();
    await waitFor(() => expect(phone.getCurrentPosition).toHaveBeenCalled());
    phone.allow();
    const { nearYou } = await pending;

    // Rough, as the feed's position is: the street, not the station or its house number.
    expect(await nearYou.findByText("Near Shattuck Avenue, Berkeley")).toBeInTheDocument();
    expect(reverseGeocode).toHaveBeenCalledWith(37.87, -122.268);
    expect(nearYou.queryByRole("button", { name: "Use my location" })).not.toBeInTheDocument();
  });

  it("puts each rough position into words once, not on every load of the feed", async () => {
    stubPermission("granted");
    const phone = stubGeolocation();
    const pending = renderHome();
    await waitFor(() => expect(phone.getCurrentPosition).toHaveBeenCalled());
    phone.allow();
    const { router, nearYou } = await pending;
    await nearYou.findByText("Near Shattuck Avenue, Berkeley");

    await router.navigate("/reports");
    await router.navigate("/");
    expect(await screen.findByText("Near Shattuck Avenue, Berkeley")).toBeInTheDocument();
    expect(reverseGeocode).toHaveBeenCalledTimes(1);
  });

  it("says Nearest to you first when the position can't be put into words", async () => {
    vi.mocked(reverseGeocode).mockRejectedValue(new TypeError("Failed to fetch"));
    stubPermission("granted");
    const phone = stubGeolocation();
    const pending = renderHome();
    await waitFor(() => expect(phone.getCurrentPosition).toHaveBeenCalled());
    phone.allow();
    const { nearYou } = await pending;
    expect(await nearYou.findByText("Nearest to you first")).toBeInTheDocument();
  });

  it("with location already allowed, says it is finding the location, then nearest first while the words come", async () => {
    let answer: (found: ReverseGeocode) => void = () => {};
    vi.mocked(reverseGeocode).mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    stubPermission("granted");
    const phone = stubGeolocation();
    const { nearYou } = await renderHome();

    expect(await nearYou.findByText("Finding your location…")).toBeInTheDocument();
    phone.allow();
    expect(await nearYou.findByText("Nearest to you first")).toBeInTheDocument();
    answer(STATION);
    expect(await nearYou.findByText("Near Shattuck Avenue, Berkeley")).toBeInTheDocument();
  });

  it("with location already allowed, says the location couldn't be found when the phone's reading times out", async () => {
    stubPermission("granted");
    const phone = stubGeolocation();
    const { nearYou } = await renderHome();
    await waitFor(() => expect(phone.getCurrentPosition).toHaveBeenCalledTimes(1));
    phone.timeOut();

    expect(await nearYou.findByText("Newest first. FixFinder couldn’t find your location.")).toBeInTheDocument();
    expect(nearYou.getByRole("button", { name: "Use my location" })).toBeInTheDocument();
  });

  it("with location allowed but the reading refused on opening, says location is off without opening the steps", async () => {
    stubPermission("granted");
    const phone = stubGeolocation();
    const { nearYou } = await renderHome();
    await waitFor(() => expect(phone.getCurrentPosition).toHaveBeenCalledTimes(1));
    phone.deny();

    expect(await nearYou.findByText("Newest first. Location is off for FixFinder.")).toBeInTheDocument();
    expect(nearYou.getByRole("button", { name: "How to turn it on" })).toBeInTheDocument();
    // Nobody tapped, so nothing opens on its own.
    await expectNoSheet();
  });

  it("never asks on opening when the browser can't say whether location is allowed", async () => {
    const phone = stubGeolocation();
    const { nearYou } = await renderHome();

    expect(await nearYou.findByText("Newest first")).toBeInTheDocument();
    expect(phone.getCurrentPosition).not.toHaveBeenCalled();
    expect(nearYou.getByRole("button", { name: "Use my location" })).toBeInTheDocument();
  });

  it("without a position, says newest first and asks for location only when Use my location is tapped", async () => {
    stubPermission("prompt");
    const phone = stubGeolocation();
    const { nearYou } = await renderHome();

    expect(await nearYou.findByText("Newest first")).toBeInTheDocument();
    expect(phone.getCurrentPosition).not.toHaveBeenCalled();

    fireEvent.click(nearYou.getByRole("button", { name: "Use my location" }));
    expect(await nearYou.findByText("Finding your location…")).toBeInTheDocument();
    expect(phone.getCurrentPosition).toHaveBeenCalledTimes(1);
    phone.allow();
    expect(await nearYou.findByText("Near Shattuck Avenue, Berkeley")).toBeInTheDocument();
  });

  it("when the user says no, says location is off and asks again after a reload", async () => {
    stubPermission("prompt");
    const phone = stubGeolocation();
    const { nearYou } = await renderHome();
    fireEvent.click(await nearYou.findByRole("button", { name: "Use my location" }));
    // A person reads the prompt and taps Don't Allow.
    vi.setSystemTime(Date.now() + 3000);
    phone.deny();

    expect(await nearYou.findByText("Newest first. Location is off for FixFinder.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    // Safari keeps a denial for the life of the page, so the next ask comes after a reload, as on Location needed.
    fireEvent.click(nearYou.getByRole("button", { name: "Use my location" }));
    expect(reloadPage).toHaveBeenCalledTimes(1);
    expect(phone.getCurrentPosition).toHaveBeenCalledTimes(1);
  });

  it("when the phone denies on its own, opens the settings steps, like Location needed", async () => {
    stubPermission("prompt");
    const phone = stubGeolocation();
    const { nearYou } = await renderHome();
    fireEvent.click(await nearYou.findByRole("button", { name: "Use my location" }));
    phone.deny();

    const sheet = within(await screen.findByRole("dialog", { name: "Turn on location" }));
    expect(sheet.getByText("If your phone does not ask, turn location on in its settings:")).toBeInTheDocument();
    expect(sheet.getByText("Come back to FixFinder and tap Use my location.")).toBeInTheDocument();
    expect(nearYou.getByText("Newest first. Location is off for FixFinder.")).toBeInTheDocument();

    fireEvent.click(sheet.getByRole("button", { name: "Use my location" }));
    expect(reloadPage).toHaveBeenCalledTimes(1);
  });

  it("when the phone can't find where it is, says so and offers Use my location again", async () => {
    stubPermission("prompt");
    const phone = stubGeolocation();
    const { nearYou } = await renderHome();
    fireEvent.click(await nearYou.findByRole("button", { name: "Use my location" }));
    phone.fail();

    expect(await nearYou.findByText("Newest first. FixFinder couldn’t find your location.")).toBeInTheDocument();
    fireEvent.click(nearYou.getByRole("button", { name: "Use my location" }));
    // Not a denial, so it asks again on this page, without a reload.
    expect(phone.getCurrentPosition).toHaveBeenCalledTimes(2);
    expect(reloadPage).not.toHaveBeenCalled();
  });

  it("when location is blocked on opening, points to the phone's settings without asking", async () => {
    stubPermission("denied");
    const phone = stubGeolocation();
    const { nearYou } = await renderHome();

    expect(await nearYou.findByText("Newest first. Location is off for FixFinder.")).toBeInTheDocument();
    expect(phone.getCurrentPosition).not.toHaveBeenCalled();
    fireEvent.click(nearYou.getByRole("button", { name: "How to turn it on" }));
    expect(await screen.findByRole("dialog", { name: "Turn on location" })).toBeInTheDocument();
  });

  it("asks straight away on the page that loads after Use my location's reload", async () => {
    sessionStorage.setItem("fixfinder.askLocationAfterReload", "1");
    stubPermission("prompt");
    const phone = stubGeolocation();
    const pending = renderHome();
    await waitFor(() => expect(phone.getCurrentPosition).toHaveBeenCalledTimes(1));
    phone.allow();
    const { nearYou } = await pending;
    expect(await nearYou.findByText("Near Shattuck Avenue, Berkeley")).toBeInTheDocument();
    expect(sessionStorage.getItem("fixfinder.askLocationAfterReload")).toBeNull();
  });

  it("opens the settings steps when the phone denies at once on the page that loads after the reload", async () => {
    sessionStorage.setItem("fixfinder.askLocationAfterReload", "1");
    stubPermission("prompt");
    // The phone denies before Home's data has even arrived, so Near you's heading wasn't there to see the ask.
    const getCurrentPosition = vi.fn((_success: Success, failure: Failure) => failure({ code: 1, message: "" }));
    Object.defineProperty(navigator, "geolocation", { value: { getCurrentPosition }, configurable: true });
    await renderHome();

    expect(await screen.findByRole("dialog", { name: "Turn on location" })).toBeInTheDocument();
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
  });

  it("in a phone browser, opens the settings steps after the reload's instant denial without the Home Screen steps on top", async () => {
    vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue(
      "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
    );
    Object.defineProperty(window.navigator, "maxTouchPoints", { value: 5, configurable: true });
    sessionStorage.setItem("fixfinder.askLocationAfterReload", "1");
    stubPermission("prompt");
    const getCurrentPosition = vi.fn((_success: Success, failure: Failure) => failure({ code: 1, message: "" }));
    Object.defineProperty(navigator, "geolocation", { value: { getCurrentPosition }, configurable: true });
    await renderHome();

    expect(await screen.findByRole("dialog", { name: "Turn on location" })).toBeInTheDocument();
    await expect(screen.findByRole("dialog", { name: "Add FixFinder to your Home Screen" }, { timeout: 300 })).rejects.toThrow();
  });

  it("opens the settings steps for a tap only once, not again on coming back to Home", async () => {
    stubPermission("prompt");
    const phone = stubGeolocation();
    const { router, nearYou } = await renderHome();
    fireEvent.click(await nearYou.findByRole("button", { name: "Use my location" }));
    phone.deny();
    const sheet = within(await screen.findByRole("dialog", { name: "Turn on location" }));
    fireEvent.click(sheet.getByRole("button", { name: "Not now" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await router.navigate("/reports");
    await waitFor(() => expect(screen.queryByRole("region", { name: "Near you" })).not.toBeInTheDocument());
    await router.navigate("/");
    const back = within(await screen.findByRole("region", { name: "Near you" }));
    expect(await back.findByText("Newest first. Location is off for FixFinder.")).toBeInTheDocument();
    await expectNoSheet();
  });

  it("says so when the browser can't share a location, with nothing to tap", async () => {
    const { nearYou } = await renderHome();
    expect(await nearYou.findByText("Newest first. This browser can’t share your location.")).toBeInTheDocument();
    expect(nearYou.queryByRole("button", { name: "Use my location" })).not.toBeInTheDocument();
  });
});
