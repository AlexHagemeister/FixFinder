import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openMailto } from "../flow/email-report.ts";
import { NOTICES } from "../flow/notices.ts";
import { copyText } from "../flow/portal-handoff.ts";
import { reloadPage } from "../flow/reload.ts";
import { clearPhoto, loadPhoto, SAVED_PHOTO_MAX_AGE_MS, savePhoto, type SavedPhoto } from "../flow/saved-photo.ts";
import { reverseGeocode, type ReverseGeocode } from "../location/nominatim.ts";
import { describePhoto } from "../lookup/describe-photo.ts";
import { draftReport } from "../lookup/draft-report.ts";
import { lookup, type LookupResponse } from "../lookup/lookup.ts";
import { routes } from "../routes.tsx";
import { fakeAudio } from "../test/fake-audio.ts";
import { setSoundsOn } from "../ui/chime.ts";

const mapEvents = vi.hoisted(() => ({
  moveStart: () => {},
  moveEnd: () => {},
  tilesLoaded: () => {},
}));
vi.mock("leaflet", () => ({
  latLng: vi.fn(),
  map: () => ({
    setView() { return this; },
    on(event: string, callback: () => void) {
      if (event === "movestart") mapEvents.moveStart = callback;
      if (event === "moveend") mapEvents.moveEnd = callback;
    },
    getCenter: () => ({ wrap: () => ({ lat: 37.87, lng: -122.27, distanceTo: () => 100 }) }),
    remove: vi.fn(),
  }),
  tileLayer: () => {
    const listeners = new Map<string, () => void>();
    mapEvents.tilesLoaded = () => {
      listeners.get("tileload")?.();
      listeners.get("load")?.();
    };
    return {
      on: (event: string, callback: () => void) => listeners.set(event, callback),
      addTo: vi.fn(),
    };
  },
}));

// The real lookup waits on purpose, and the step pacing holds each step on screen. Neither belongs in a test.
vi.mock("../lookup/lookup.ts", () => ({ lookup: vi.fn() }));
// The photo reader is a paid AI call, so tests answer for it.
vi.mock("../lookup/describe-photo.ts", () => ({ describePhoto: vi.fn() }));
vi.mock("../lookup/draft-report.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lookup/draft-report.ts")>()),
  draftReport: vi.fn(),
}));
vi.mock("../flow/timing.ts", () => ({ STEP_MIN_MS: 0, FOUND_HOLD_MS: 0 }));
// Place names come from Nominatim over the network, so tests answer for it.
vi.mock("../location/nominatim.ts", () => ({ reverseGeocode: vi.fn() }));
// jsdom has no IndexedDB and cannot reload a page, so the saved photo and the reload are stand-ins too.
vi.mock("../flow/saved-photo.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../flow/saved-photo.ts")>()),
  savePhoto: vi.fn(),
  loadPhoto: vi.fn(),
  clearPhoto: vi.fn(),
}));
vi.mock("../flow/reload.ts", () => ({ reloadPage: vi.fn() }));
vi.mock("../flow/email-report.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../flow/email-report.ts")>()),
  openMailto: vi.fn(),
  // The "Opening your mail app…" toast still shows; the sheet just doesn't wait for it in tests.
  MAIL_APP_PAUSE_MS: 0,
}));

// jsdom has no clipboard, so the portal handoff's copy is a stand-in.
vi.mock("../flow/portal-handoff.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../flow/portal-handoff.ts")>()),
  copyText: vi.fn(),
}));

const SAMPLE: LookupResponse = {
  responsibleParty: "Berkeley Public Works",
  source: { name: "City of Berkeley, Street Repair page", url: "https://berkeleyca.gov/street-repair" },
  channel: { id: "berkeley-311-pothole-form", kind: "form", value: "https://berkeleyca.qscend.com/311/request/add?typeId=631" },
  emergency: false,
  generalRoute: false,
  placeholder: true,
};

// The same party over an email channel from the routing table, for the email path on Check the report.
const EMAIL_SAMPLE: LookupResponse = {
  ...SAMPLE,
  channel: { id: "berkeley-public-works-streets-email", kind: "email", value: "pwworks@berkeleyca.gov" },
};

const DESCRIPTION = { text: "Overflowing trash can", sample: false };

const BERKELEY = { latitude: 37.8716, longitude: -122.2727 };

// What Nominatim says about the position: a street address in Berkeley.
const SHATTUCK: ReverseGeocode = {
  name: "",
  category: "building",
  type: "yes",
  address: { house_number: "2160", road: "Shattuck Avenue", city: "Berkeley", postcode: "94704" },
  latitude: null,
  longitude: null,
};

type Success = (position: { coords: { latitude: number; longitude: number } }) => void;
type Failure = (error: { code: number; message: string }) => void;

// Stands in for navigator.geolocation. Each call waits until the test answers it.
function stubGeolocation() {
  const pending: { success: Success; failure: Failure }[] = [];
  const getCurrentPosition = vi.fn((success: Success, failure: Failure) => pending.push({ success, failure }));
  Object.defineProperty(navigator, "geolocation", { value: { getCurrentPosition }, configurable: true });
  return {
    getCurrentPosition,
    allow: () => pending.shift()!.success({ coords: BERKELEY }),
    fail: (code: number) => pending.shift()!.failure({ code, message: "" }),
  };
}

// The geolocation stub answers within milliseconds, which reads as the phone denying on its own. Tests that need a
// person's answer move the clock forward first. Only Date is faked, so timers and promises run as usual.
function answerAfter(ms: number) {
  vi.setSystemTime(Date.now() + ms);
}

const A_PERSON_ANSWERING_MS = 3000;

const ANDROID_CHROME =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";

// Renders the app at `path` and waits out app start's look for a saved photo, until a screen shows.
async function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  await screen.findByRole("main");
  return router;
}

function photoFile() {
  return new File(["photo bytes"], "pothole.jpg", { type: "image/jpeg" });
}

// Takes a photo on the screen showing now: from the phone's own menu behind Home's camera button, or Result's Retake
// photo, whichever file input the screen has. A screen that just appeared can still have an effect waiting to run, and
// Home's effect ends any report in progress. Fired before it runs, the photo would start a report that the effect then
// ends, which no person can do: picking a photo takes far longer than the effect. Awaiting an empty act() first lets
// React run what it has queued, since act() yields one task behind it, so the photo arrives after Home has settled.
async function takePhoto() {
  await act(async () => {});
  const file = photoFile();
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
  expect(input).toHaveAttribute("accept", "image/*");
  fireEvent.change(input, { target: { files: [file] } });
  return file;
}

// Picks a photo already on the phone through the phone's own menu behind Home's camera button, settling React first as takePhoto does.
// `files` empty stands for backing out of the photo picker without choosing.
async function choosePhoto(files: File[] = [photoFile()]) {
  await act(async () => {});
  const input = document.querySelector<HTMLInputElement>('input[type="file"][data-source="library"]')!;
  expect(input).toHaveAttribute("accept", "image/*");
  expect(input).not.toHaveAttribute("capture");
  fireEvent.change(input, { target: { files } });
  return files[0];
}

// Waits for the lookup to start. It starts on its own once the description and location are done.
async function lookupStarts() {
  await vi.waitFor(() => expect(lookup).toHaveBeenCalled());
}

// Waits for the responsible party's answer on Result. Result's heading stays the same through every stage, so the
// answer's arrival shows in its step forward, which appears only then.
function findAnswer() {
  return screen.findByRole("button", { name: "Draft the report" });
}

// Each step's name in Working on your report, by the name of the answer's field it fills.
const STEP_TITLES: Record<string, string> = {
  Description: "Reading the photo",
  Location: "Pinning down the location",
  "Responsible party": "Finding who is responsible",
};

// Where the step behind the Result field named `name` stands: waiting, current (a spinner), done, or failed. While
// FixFinder works, that's the step's mark in the step list. Once there is an answer, a field without a mark is done.
function markOf(name: string) {
  const stepList = screen.queryByRole("list", { name: "Steps" });
  if (stepList) {
    const step = within(stepList).getByText(STEP_TITLES[name]).closest("li")!;
    return (["waiting", "current", "done", "failed"] as const).find((status) => step.classList.contains(`is-${status}`));
  }
  const mark = screen.getByText(name).closest(".ui-field")!.querySelector(".mark");
  if (!mark || mark.classList.contains("done")) return "done";
  if (mark.classList.contains("failed")) return "failed";
  return mark.querySelector(".spin") ? "current" : "waiting";
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  // jsdom has no object URLs.
  URL.createObjectURL = vi.fn(() => "blob:photo");
  URL.revokeObjectURL = vi.fn();
  vi.mocked(lookup).mockReset();
  vi.mocked(lookup).mockResolvedValue(SAMPLE);
  vi.mocked(describePhoto).mockReset();
  vi.mocked(describePhoto).mockResolvedValue({ outcome: "described", description: DESCRIPTION.text, sample: false });
  // Most tests check the screens around the report text, so FixFinder's AI can't write a draft and the simple sentence
  // shows. The "AI draft" tests set what it writes.
  vi.mocked(draftReport).mockReset();
  vi.mocked(draftReport).mockResolvedValue(null);
  vi.mocked(reverseGeocode).mockReset();
  vi.mocked(reverseGeocode).mockResolvedValue(SHATTUCK);
  vi.mocked(savePhoto).mockReset();
  vi.mocked(savePhoto).mockResolvedValue(true);
  vi.mocked(loadPhoto).mockReset();
  vi.mocked(loadPhoto).mockResolvedValue(null);
  vi.mocked(clearPhoto).mockReset();
  vi.mocked(clearPhoto).mockResolvedValue(undefined);
  vi.mocked(reloadPage).mockReset();
  vi.mocked(openMailto).mockReset();
  vi.mocked(copyText).mockReset();
  vi.mocked(copyText).mockResolvedValue(true);
});

afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(navigator, "geolocation");
  Reflect.deleteProperty(navigator, "permissions");
  Reflect.deleteProperty(navigator, "userAgent");
});

describe("Report flow", () => {
  it("keeps the old location on Back and preserves the edited description when confirming a pin", async () => {
    // jsdom exposes the dialog element without implementing its modal methods.
    Object.defineProperties(HTMLDialogElement.prototype, {
      showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
      close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; } },
    });
    const geo = stubGeolocation();
    const router = await renderAt("/");
    await takePhoto();
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1));
    geo.allow();
    await lookupStarts();
    await findAnswer();
    const edit = screen.getByRole("button", { name: "Change location" });

    fireEvent.click(screen.getByRole("button", { name: "Edit description" }));
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Broken curb" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    fireEvent.click(edit);
    const picker = within(await screen.findByRole("dialog", { name: "Change location" }));
    act(() => mapEvents.tilesLoaded());
    expect(picker.getByRole("status")).toHaveTextContent("Current location: 2160 Shattuck Avenue, Berkeley");
    act(() => mapEvents.moveStart());
    expect(picker.getByRole("status")).toHaveTextContent("Adjusting the pin");
    expect(picker.getByRole("status")).not.toHaveTextContent("Shattuck");
    expect(picker.getByRole("button", { name: "Use this location" })).toBeDisabled();
    act(() => mapEvents.moveEnd());
    expect(picker.getByRole("status")).toHaveTextContent("confirm the pin and look up its name");
    expect(reverseGeocode).toHaveBeenCalledTimes(1);
    await act(async () => { await router.navigate(-1); });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("2160 Shattuck Avenue, Berkeley")).toBeInTheDocument();

    vi.mocked(reverseGeocode).mockResolvedValueOnce({
      ...SHATTUCK,
      address: { house_number: "2000", road: "Oxford Street", city: "Berkeley" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Change location on the map" }));
    await screen.findByRole("dialog", { name: "Change location" });
    act(() => {
      mapEvents.tilesLoaded();
      mapEvents.moveEnd();
    });
    fireEvent.click(screen.getByRole("button", { name: "Use this location" }));
    expect(await screen.findByText("Your pick")).toBeInTheDocument();
    expect(screen.getByText("2000 Oxford Street, Berkeley")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Description" })).toHaveTextContent(/Broken curb.*Your edit/);
    expect(screen.getByRole("button", { name: "Change location on the map" }))
      .toHaveAccessibleDescription("2000 Oxford Street, Berkeley");
    expect(reverseGeocode).toHaveBeenLastCalledWith(37.87, -122.27);
    // The edit looked the responsible party up again, and so did the pick, with the edited description.
    await vi.waitFor(() => expect(lookup).toHaveBeenCalledTimes(3));
    expect(lookup).toHaveBeenLastCalledWith(expect.objectContaining({ description: "Broken curb" }));
  });

  it("goes from Home to Result, which fills in the description, location, responsible party, and source", async () => {
    const geo = stubGeolocation();
    const router = await renderAt("/");

    const file = await takePhoto();

    expect(await screen.findByRole("main", { name: "Result" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/result");
    expect(screen.getByRole("img", { name: "Your photo" })).toHaveAttribute("src", "blob:photo");
    const steps = within(screen.getByRole("list", { name: "Steps" }));
    for (const title of Object.values(STEP_TITLES)) expect(steps.getByText(title)).toBeInTheDocument();

    // Location is asked for after the photo is read, on the location step. The Description row shows what it found.
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1));
    expect(describePhoto).toHaveBeenCalledWith(file);
    // The ask goes out in the same moment the step changes, so the screen can show it a moment after the ask.
    expect(await screen.findByText("Getting your location")).toBeInTheDocument();
    expect(screen.getByText("Overflowing trash can")).toBeInTheDocument();
    geo.allow();
    await lookupStarts();

    expect(await findAnswer()).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/result");
    expect(lookup).toHaveBeenCalledWith({ photo: file, description: DESCRIPTION.text, location: expect.objectContaining(BERKELEY) });
    // Result was the same screen all along, so the back gesture goes Home.
    expect(router.state.historyAction).toBe("PUSH");

    expect(screen.getByRole("img", { name: "Your photo" })).toHaveAttribute("src", "blob:photo");
    expect(screen.getByRole("group", { name: "Description" })).toHaveTextContent("Overflowing trash can");
    expect(screen.getByText("Berkeley Public Works")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Source: City of Berkeley, Street Repair page/ })).toHaveAttribute(
      "href",
      "https://berkeleyca.gov/street-repair",
    );
  });

  it("slides the answer's sheet up when the answer arrives on Result, and not when Result opens on it again", async () => {
    const geo = stubGeolocation();
    const router = await renderAt("/");
    await takePhoto();
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1));
    geo.allow();
    await lookupStarts();
    await findAnswer();
    const sheet = () => screen.getByText("Here is what FixFinder found").closest(".result-sheet");
    expect(sheet()).toHaveClass("is-arriving");

    fireEvent.click(screen.getByRole("button", { name: "Draft the report" }));
    await vi.waitFor(() => expect(router.state.location.pathname).toBe("/report"));
    await act(() => router.navigate(-1));
    expect(await screen.findByText("Here is what FixFinder found")).toBeInTheDocument();
    expect(sheet()).not.toHaveClass("is-arriving");
  });

  it("takes a photo chosen from the phone to Result, the same as a taken one", async () => {
    const geo = stubGeolocation();
    const router = await renderAt("/");

    const file = await choosePhoto();

    expect(await screen.findByRole("main", { name: "Result" })).toBeInTheDocument();
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1));
    geo.allow();
    await lookupStarts();

    expect(await findAnswer()).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/result");
    expect(lookup).toHaveBeenCalledWith({ photo: file, description: DESCRIPTION.text, location: expect.objectContaining(BERKELEY) });
    expect(screen.getByRole("img", { name: "Your photo" })).toHaveAttribute("src", "blob:photo");
  });

  it("shows the empty photo box on Result, not a broken image, when the browser can't show the photo", async () => {
    stubGeolocation();
    await renderAt("/");

    await choosePhoto();

    fireEvent.error(await screen.findByRole("img", { name: "Your photo" }));
    const box = screen.getByRole("img", { name: "Your photo" });
    expect(box.tagName).toBe("DIV");
    expect(box).toHaveClass("ui-detail-photo");
  });

  it("opens Location needed for a chosen photo when the user denies location", async () => {
    const geo = stubGeolocation();
    const router = await renderAt("/");

    await choosePhoto();
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1));
    answerAfter(A_PERSON_ANSWERING_MS);
    geo.fail(1);

    await vi.waitFor(() => expect(router.state.location.pathname).toBe("/location-needed"));
    expect(lookup).not.toHaveBeenCalled();
  });

  it("stays on Home with nothing changed when the user backs out of the photo picker", async () => {
    const geo = stubGeolocation();
    const router = await renderAt("/");

    await choosePhoto([]);
    await act(async () => {});

    expect(router.state.location.pathname).toBe("/");
    expect(screen.getByRole("heading", { level: 1, name: "See something broken?" })).toBeInTheDocument();
    expect(geo.getCurrentPosition).not.toHaveBeenCalled();
    expect(lookup).not.toHaveBeenCalled();
  });

  it("shows the location it found on Result once the location step is done", async () => {
    const geo = stubGeolocation();
    await renderAt("/");
    await takePhoto();
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalled());
    geo.allow();

    expect(await screen.findByText("2160 Shattuck Avenue, Berkeley")).toBeInTheDocument();
    expect(reverseGeocode).toHaveBeenCalledWith(BERKELEY.latitude, BERKELEY.longitude);
  });

  it("shows the location on Result with OpenStreetMap's credit, and sends the location detail to the lookup", async () => {
    const geo = stubGeolocation();
    await renderAt("/");
    const file = await takePhoto();
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalled());
    geo.allow();
    await lookupStarts();

    await findAnswer();
    expect(screen.getByText("Location")).toBeInTheDocument();
    expect(screen.getByText("2160 Shattuck Avenue, Berkeley")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /© OpenStreetMap contributors/ })).toHaveAttribute(
      "href",
      "https://www.openstreetmap.org/copyright",
    );
    expect(lookup).toHaveBeenCalledWith({
      photo: file,
      description: DESCRIPTION.text,
      location: {
        ...BERKELEY,
        accuracyMeters: null,
        address: SHATTUCK.address,
        landmarks: [],
      },
    });
  });

  it("carries on when it cannot put the location into words, and the lookup still gets the exact position", async () => {
    vi.mocked(reverseGeocode).mockRejectedValue(new TypeError("Failed to fetch"));
    const geo = stubGeolocation();
    await renderAt("/");
    await takePhoto();
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalled());
    geo.allow();
    await lookupStarts();

    await findAnswer();
    expect(screen.getByText(/couldn't put this location into words/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Change location on the map" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /OpenStreetMap/ })).toBeInTheDocument();
    expect(lookup).toHaveBeenCalledWith(
      expect.objectContaining({
        location: { ...BERKELEY, accuracyMeters: null, address: null, landmarks: [] },
      }),
    );
  });

  it("marks the responsible party as sample output, and not the description read from the photo", async () => {
    const geo = stubGeolocation();
    await renderAt("/");
    await takePhoto();
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalled());
    geo.allow();
    await lookupStarts();

    await findAnswer();
    expect(screen.getAllByText("Sample")).toHaveLength(1);
    expect(screen.getByText("Responsible party").parentElement).toHaveTextContent("Sample");
    expect(screen.getByRole("group", { name: "Description" })).not.toHaveTextContent("Sample");
  });

  it("marks only the responsible party as sample output, not the description, when the stand-in photo reader answered", async () => {
    vi.mocked(describePhoto).mockResolvedValue({ outcome: "described", description: "Pothole", sample: true });
    const geo = stubGeolocation();
    await renderAt("/");
    await takePhoto();
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalled());
    geo.allow();
    await lookupStarts();

    await findAnswer();
    expect(screen.getByRole("group", { name: "Description" })).not.toHaveTextContent("Sample");
    expect(screen.getAllByText("Sample")).toHaveLength(1);
  });

  it("stops on Result with Retake photo and Describe it yourself when FixFinder can't tell what the problem is", async () => {
    vi.mocked(describePhoto).mockResolvedValue({ outcome: "unclear" });
    const geo = stubGeolocation();
    const router = await renderAt("/");
    await takePhoto();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "FixFinder couldn't tell what the problem is from this photo.",
    );
    expect(router.state.location.pathname).toBe("/result");
    expect(screen.getByText("Couldn't tell what the problem is")).toBeInTheDocument();
    expect(markOf("Description")).toBe("failed");
    expect(markOf("Location")).toBe("waiting");
    expect(screen.getByRole("button", { name: "Describe it yourself" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(geo.getCurrentPosition).not.toHaveBeenCalled();
    expect(lookup).not.toHaveBeenCalled();

    // Retake photo opens the camera, and the new photo starts a new report.
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    // Retake photo goes straight to the rear camera, unlike Home's camera button, which opens the phone's own menu.
    expect(input).toHaveAttribute("capture", "environment");
    const click = vi.spyOn(input, "click");
    fireEvent.click(screen.getByRole("button", { name: "Retake photo" }));
    expect(click).toHaveBeenCalledTimes(1);
    vi.mocked(describePhoto).mockResolvedValue({ outcome: "described", description: DESCRIPTION.text, sample: false });
    const retake = new File(["new photo"], "retake.jpg", { type: "image/jpeg" });
    fireEvent.change(input, { target: { files: [retake] } });
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1));
    expect(describePhoto).toHaveBeenLastCalledWith(retake);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("stops on Result with Try again when FixFinder can't reach the photo reader, and Try again reads the same photo", async () => {
    vi.mocked(describePhoto).mockResolvedValue({ outcome: "unreachable" });
    const geo = stubGeolocation();
    const router = await renderAt("/");
    const file = await takePhoto();

    expect(await screen.findByRole("alert")).toHaveTextContent("FixFinder couldn't reach its photo reader.");
    expect(screen.getByText("Couldn't reach the photo reader")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Describe it yourself" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retake photo" })).not.toBeInTheDocument();

    vi.mocked(describePhoto).mockResolvedValue({ outcome: "described", description: DESCRIPTION.text, sample: false });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1));
    expect(describePhoto).toHaveBeenCalledTimes(2);
    expect(describePhoto).toHaveBeenLastCalledWith(file);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    geo.allow();
    await lookupStarts();
    expect(await findAnswer()).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/result");
    expect(screen.getByText("Overflowing trash can")).toBeInTheDocument();
  });

  it("carries a description the user typed to Result, with the same photo and location", async () => {
    vi.mocked(describePhoto).mockResolvedValue({ outcome: "unreachable" });
    const geo = stubGeolocation();
    const router = await renderAt("/");
    const file = await takePhoto();
    await screen.findByRole("alert");

    fireEvent.click(screen.getByRole("button", { name: "Describe it yourself" }));
    expect(await screen.findByRole("heading", { name: "Describe the problem" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/describe");
    const field = screen.getByLabelText("What is wrong?");
    const go = screen.getByRole("button", { name: "Continue" });
    // Nothing to send yet, so Continue is off. Spaces alone are nothing too.
    expect(go).toBeDisabled();
    fireEvent.change(field, { target: { value: "   " } });
    expect(go).toBeDisabled();
    fireEvent.change(field, { target: { value: "  Broken   bench " } });
    fireEvent.click(go);

    expect(await screen.findByRole("main", { name: "Result" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/result");
    expect(screen.getByText("Broken bench")).toBeInTheDocument();
    expect(markOf("Description")).toBe("done");
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1));
    geo.allow();

    // The lookup starts on its own once the location is in.
    await lookupStarts();

    expect(await findAnswer()).toBeInTheDocument();
    expect(screen.getByText("Broken bench")).toBeInTheDocument();
    // The user's own description is not sample output.
    expect(screen.getByRole("group", { name: "Description" })).not.toHaveTextContent("Sample");
    expect(lookup).toHaveBeenCalledWith({ photo: file, description: "Broken bench", location: expect.objectContaining(BERKELEY) });
    expect(describePhoto).toHaveBeenCalledTimes(1);
  });

  it("goes back from Describe it yourself to Result, where the next steps still wait", async () => {
    vi.mocked(describePhoto).mockResolvedValue({ outcome: "unclear" });
    stubGeolocation();
    const router = await renderAt("/");
    await takePhoto();
    await screen.findByRole("alert");

    fireEvent.click(screen.getByRole("button", { name: "Describe it yourself" }));
    await screen.findByRole("heading", { name: "Describe the problem" });
    fireEvent.click(screen.getByRole("button", { name: "Back" }));

    expect(await screen.findByRole("main", { name: "Result" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/result");
    expect(screen.getByRole("button", { name: "Retake photo" })).toBeInTheDocument();
  });

  it("opens the camera from Result's Retake photo, and a new photo starts a new report", async () => {
    const geo = stubGeolocation();
    const router = await renderAt("/");
    await takePhoto();
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1));
    geo.allow();
    await lookupStarts();
    await findAnswer();

    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    const click = vi.spyOn(input, "click");
    fireEvent.click(screen.getByRole("button", { name: "Retake photo" }));
    expect(click).toHaveBeenCalledTimes(1);
    // Closing the camera without a photo leaves Result in place.
    expect(router.state.location.pathname).toBe("/result");

    const retake = new File(["new photo"], "retake.jpg", { type: "image/jpeg" });
    fireEvent.change(input, { target: { files: [retake] } });
    expect(await screen.findByRole("main", { name: "Result" })).toBeInTheDocument();
    // The new report replaces the old one in history, so the back gesture goes Home.
    expect(router.state.location.pathname).toBe("/result");
    expect(router.state.historyAction).toBe("REPLACE");
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalledTimes(2));
    geo.allow();
    await lookupStarts();
    await findAnswer();
    expect(vi.mocked(lookup).mock.calls[1]![0].photo).toBe(retake);
  });

  it("returns to Home with a message when location times out", async () => {
    const geo = stubGeolocation();
    const router = await renderAt("/");
    await takePhoto();
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalled());

    geo.fail(3); // TIMEOUT

    expect(await screen.findByRole("alert")).toHaveTextContent(NOTICES.locationFailed);
    expect(router.state.location.pathname).toBe("/");
    expect(lookup).not.toHaveBeenCalled();
  });

  it("clears the message when the user leaves Home for another tab, so it does not come back", async () => {
    const geo = stubGeolocation();
    await renderAt("/");
    await takePhoto();
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalled());
    geo.fail(3); // TIMEOUT
    expect(await screen.findByRole("alert")).toHaveTextContent(NOTICES.locationFailed);

    const tabBar = screen.getByRole("navigation", { name: "Main" });
    fireEvent.click(within(tabBar).getByRole("link", { name: "My activity" }));
    expect(await screen.findByRole("heading", { level: 1, name: "My activity" })).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "Home" }));

    expect(await screen.findByRole("heading", { level: 1, name: "See something broken?" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("returns to Home with a message when the browser has no location support", async () => {
    await renderAt("/");
    await takePhoto();

    expect(await screen.findByRole("alert")).toHaveTextContent(NOTICES.locationUnsupported);
    expect(lookup).not.toHaveBeenCalled();
  });

  it("clears the message when the user takes another photo", async () => {
    const geo = stubGeolocation();
    await renderAt("/");
    await takePhoto();
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1));
    geo.fail(3); // TIMEOUT. A denial no longer shows a message on Home.
    expect(await screen.findByRole("alert")).toBeInTheDocument();

    await takePhoto();

    expect(await screen.findByRole("main", { name: "Result" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("stops the run when the user cancels, and never opens Result", async () => {
    const geo = stubGeolocation();
    const router = await renderAt("/");
    await takePhoto();
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(await screen.findByRole("heading", { name: "See something broken?" })).toBeInTheDocument();

    geo.allow();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(router.state.location.pathname).toBe("/");
    expect(lookup).not.toHaveBeenCalled();
  });

  it("hides the tab bar from the photo through Result, and brings it back on Done", async () => {
    const geo = stubGeolocation();
    await renderAt("/");
    expect(screen.getByRole("navigation", { name: "Main" })).toBeInTheDocument();

    await takePhoto();
    expect(await screen.findByRole("main", { name: "Result" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Main" })).not.toBeInTheDocument();

    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalled());
    geo.allow();
    await lookupStarts();
    expect(await findAnswer()).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Main" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Done for now" }));
    expect(await screen.findByRole("heading", { name: "See something broken?" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Main" })).toBeInTheDocument();
  });

  it("brings the tab bar back when the user cancels", async () => {
    const geo = stubGeolocation();
    await renderAt("/");
    await takePhoto();
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalled());
    expect(screen.queryByRole("navigation", { name: "Main" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(await screen.findByRole("heading", { name: "See something broken?" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Main" })).toBeInTheDocument();
  });

  it.each(["/location-needed", "/result", "/report", "/sent"])("sends a direct visit to %s with no photo back to Home", async (path) => {
    const router = await renderAt(path);

    expect(await screen.findByRole("heading", { level: 1, name: "See something broken?" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/");
  });
});

describe("Filling in Result", () => {
  // A photo reading the test answers when it chooses.
  function heldReading() {
    let answer!: () => void;
    vi.mocked(describePhoto).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          answer = () => resolve({ outcome: "described", description: DESCRIPTION.text, sample: false });
        }),
    );
    return { answer: () => answer() };
  }

  // Takes a photo and finds the location, so the lookup starts.
  async function reachLookup() {
    const geo = stubGeolocation();
    const router = await renderAt("/");
    const file = await takePhoto();
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1));
    geo.allow();
    await lookupStarts();
    return { file, router, geo };
  }

  it("fills in each row in order, with its mark: waiting, a spinner, then a green check", async () => {
    const reading = heldReading();
    // The answer waits until the spinner has been seen, so the test never races it.
    let answer: (value: typeof SAMPLE) => void = () => {};
    vi.mocked(lookup).mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    const geo = stubGeolocation();
    await renderAt("/");
    await takePhoto();

    await screen.findByText("Looking at what the photo shows");
    expect(markOf("Description")).toBe("current");
    expect(markOf("Location")).toBe("waiting");
    expect(markOf("Responsible party")).toBe("waiting");

    await act(async () => reading.answer());
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("Getting your location")).toBeInTheDocument();
    expect(markOf("Description")).toBe("done");
    expect(markOf("Location")).toBe("current");
    expect(markOf("Responsible party")).toBe("waiting");
    // Edit is there as soon as the description is, while the location step carries on.
    expect(screen.getByRole("button", { name: "Edit description" })).toBeInTheDocument();
    expect(lookup).not.toHaveBeenCalled();

    geo.allow();
    expect(await screen.findByText("2160 Shattuck Avenue, Berkeley")).toBeInTheDocument();
    expect(markOf("Location")).toBe("done");
    // The lookup starts on its own, so the row spins without anything to tap.
    await lookupStarts();
    await vi.waitFor(() => expect(markOf("Responsible party")).toBe("current"));
    await act(async () => answer(SAMPLE));
    expect(await findAnswer()).toBeInTheDocument();
    expect(markOf("Responsible party")).toBe("done");
  });

  it("starts the lookup on its own once the description and location are in, with nothing to tap first", async () => {
    const { file } = await reachLookup();

    expect(screen.queryByRole("button", { name: "Next" })).not.toBeInTheDocument();
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(lookup).toHaveBeenCalledWith({ photo: file, description: DESCRIPTION.text, location: expect.objectContaining(BERKELEY) });
    expect(await findAnswer()).toBeInTheDocument();
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Done for now" })).toBeInTheDocument();
  });

  it("shows the photo whole on a tap, and closing it, or going back, stays on Result", async () => {
    Object.defineProperties(HTMLDialogElement.prototype, {
      showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
      close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; } },
    });
    const { router } = await reachLookup();

    fireEvent.click(screen.getByRole("button", { name: "Show the whole photo" }));
    const viewer = within(await screen.findByRole("dialog", { name: "Your photo" }));
    expect(viewer.getByRole("img", { name: "Your photo, whole" })).toHaveAttribute("src", "blob:photo");
    fireEvent.click(viewer.getByRole("button", { name: "Close" }));
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(router.state.location.pathname).toBe("/result");

    // The back gesture closes it too, instead of leaving Result.
    fireEvent.click(screen.getByRole("button", { name: "Show the whole photo" }));
    await screen.findByRole("dialog", { name: "Your photo" });
    await act(() => router.navigate(-1));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/result");
    expect(screen.getByRole("main", { name: "Result" })).toBeInTheDocument();
  });

  it("sends an edit made while the location step ran to the first lookup, without a lookup for the edit itself", async () => {
    vi.mocked(describePhoto).mockResolvedValue({ outcome: "described", description: "Fallen street sign pole", sample: true });
    const geo = stubGeolocation();
    await renderAt("/");
    const file = await takePhoto();
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole("button", { name: "Edit description" }));
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "  Downed   streetlight " } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    const descriptionStep = screen.getByText(STEP_TITLES.Description).closest("li")!;
    expect(descriptionStep).toHaveTextContent("Downed streetlight");
    expect(descriptionStep).toHaveTextContent("Your edit");
    expect(descriptionStep).not.toHaveTextContent("Sample");
    expect(lookup).not.toHaveBeenCalled();

    geo.allow();
    expect(await findAnswer()).toBeInTheDocument();
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(lookup).toHaveBeenCalledWith({ photo: file, description: "Downed streetlight", location: expect.objectContaining(BERKELEY) });
  });

  it("shows a failed lookup in the Responsible party row with Try again, which looks it up again", async () => {
    vi.mocked(lookup).mockRejectedValueOnce(new Error("offline"));
    const { router } = await reachLookup();

    await lookupStarts();
    expect(await screen.findByRole("alert")).toHaveTextContent("FixFinder couldn't look up who is responsible. Try again.");
    expect(markOf("Responsible party")).toBe("failed");
    expect(screen.getByText("Couldn't finish the lookup")).toBeInTheDocument();
    // The report stays on Result with what was found so far.
    expect(router.state.location.pathname).toBe("/result");
    expect(screen.getByText("Overflowing trash can")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Draft the report" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await findAnswer()).toBeInTheDocument();
    expect(lookup).toHaveBeenCalledTimes(2);
    expect(lookup).toHaveBeenLastCalledWith(expect.objectContaining({ description: DESCRIPTION.text }));
    expect(screen.getByText("Berkeley Public Works")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows the answer for an edit made while the first lookup is on its way, not the older answer", async () => {
    let answerFirst!: (response: LookupResponse) => void;
    vi.mocked(lookup).mockImplementationOnce(() => new Promise((resolve) => (answerFirst = resolve)));
    await reachLookup();
    await lookupStarts();
    expect(markOf("Responsible party")).toBe("current");

    vi.mocked(lookup).mockResolvedValueOnce({ ...SAMPLE, responsibleParty: "Berkeley Public Works Electrical" });
    fireEvent.click(screen.getByRole("button", { name: "Edit description" }));
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Downed streetlight" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Berkeley Public Works Electrical")).toBeInTheDocument();
    expect(lookup).toHaveBeenLastCalledWith(expect.objectContaining({ description: "Downed streetlight" }));
    await act(async () => answerFirst({ ...SAMPLE, responsibleParty: "Wrong party from before the edit" }));
    expect(screen.queryByText("Wrong party from before the edit")).not.toBeInTheDocument();
  });

  it("saves an edit made while the location step ran when location is then denied", async () => {
    const geo = stubGeolocation();
    await renderAt("/");
    const file = await takePhoto();
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: "Edit description" }));
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Broken bench" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    answerAfter(A_PERSON_ANSWERING_MS);
    geo.fail(1);

    await screen.findByRole("heading", { level: 1, name: "FixFinder needs your location" });
    expect(savePhoto).toHaveBeenCalledWith(file, {
      phoneWillNotAsk: false,
      resumeAtLocation: false,
      description: { text: "Broken bench", sample: false, edited: true },
    });
    expect(lookup).not.toHaveBeenCalled();
  });

  it("drops the first lookup when the user cancels while it is on its way", async () => {
    let answerFirst!: (response: LookupResponse) => void;
    vi.mocked(lookup).mockImplementationOnce(() => new Promise((resolve) => (answerFirst = resolve)));
    const { router } = await reachLookup();
    await lookupStarts();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(await screen.findByRole("heading", { name: "See something broken?" })).toBeInTheDocument();
    await act(async () => answerFirst(SAMPLE));
    expect(router.state.location.pathname).toBe("/");
    expect(screen.getByRole("heading", { name: "See something broken?" })).toBeInTheDocument();
  });
});

describe("Location needed", () => {
  // Takes a photo and denies the first ask for location, answering after `ms`.
  async function takePhotoAndDeny(geo: ReturnType<typeof stubGeolocation>, ms: number) {
    const file = await takePhoto();
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1));
    answerAfter(ms);
    geo.fail(1); // PERMISSION_DENIED
    await screen.findByRole("heading", { level: 1, name: "FixFinder needs your location" });
    return file;
  }

  it("opens when location is denied, says why, and does not continue", async () => {
    const geo = stubGeolocation();
    const router = await renderAt("/");
    await takePhotoAndDeny(geo, A_PERSON_ANSWERING_MS);

    expect(router.state.location.pathname).toBe("/location-needed");
    expect(screen.getByText(/Without your location, FixFinder cannot find the responsible party/)).toBeInTheDocument();
    expect(screen.getByText(/so it stops here/)).toBeInTheDocument();
    expect(screen.getByText(/Tap Ask again, then choose Allow when your phone asks/)).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Steps to turn location on" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ask again" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Not now" })).toBeEnabled();
    // A first denial does not say location is "still" off.
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    // It stays put: no lookup, no Result, and the photo is kept for Ask again.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(router.state.location.pathname).toBe("/location-needed");
    expect(lookup).not.toHaveBeenCalled();
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
  });

  it("saves the photo when it opens, in case the phone closes FixFinder", async () => {
    const geo = stubGeolocation();
    await renderAt("/");
    const file = await takePhotoAndDeny(geo, A_PERSON_ANSWERING_MS);

    expect(savePhoto).toHaveBeenCalledWith(file, { phoneWillNotAsk: false, resumeAtLocation: false, description: DESCRIPTION });
    expect(reloadPage).not.toHaveBeenCalled();
  });

  it("saves the photo marked to resume at the location step, then reloads, when the user taps Ask again", async () => {
    const geo = stubGeolocation();
    const router = await renderAt("/");
    const file = await takePhotoAndDeny(geo, A_PERSON_ANSWERING_MS);

    fireEvent.click(screen.getByRole("button", { name: "Ask again" }));

    await vi.waitFor(() => expect(reloadPage).toHaveBeenCalledTimes(1));
    expect(savePhoto).toHaveBeenLastCalledWith(file, { phoneWillNotAsk: false, resumeAtLocation: true, description: DESCRIPTION });
    // The ask happens after the reload, not on this page.
    expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(router.state.location.pathname).toBe("/location-needed");

    // A second tap while the first is still on its way does nothing more.
    fireEvent.click(screen.getByRole("button", { name: "Ask again" }));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(reloadPage).toHaveBeenCalledTimes(1);
  });

  it("plays the fail cue once when location is denied, and once more only when Ask again is denied again", async () => {
    vi.mocked(savePhoto).mockResolvedValue(false); // Ask again carries on in memory, with no reload.
    const audio = fakeAudio();
    fireEvent.click(document.body);
    const geo = stubGeolocation();
    await renderAt("/");
    await takePhotoAndDeny(geo, A_PERSON_ANSWERING_MS);
    expect(audio.played()).toEqual(["fail"]);
    // Location needed showing again (a re-render) plays nothing more.
    audio.advance(1);
    await act(async () => {});
    expect(audio.played()).toEqual(["fail"]);

    fireEvent.click(screen.getByRole("button", { name: "Ask again" }));
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalledTimes(2));
    answerAfter(A_PERSON_ANSWERING_MS);
    geo.fail(1);
    expect(await screen.findByRole("alert")).toHaveTextContent("Location is still off for FixFinder.");
    expect(audio.played()).toEqual(["fail", "fail"]);
  });

  it("carries on with the same photo back to Result when the photo cannot be saved and Ask again succeeds", async () => {
    vi.mocked(savePhoto).mockResolvedValue(false); // No IndexedDB, as in private mode: the report stays in memory.
    const geo = stubGeolocation();
    const router = await renderAt("/");
    const file = await takePhotoAndDeny(geo, A_PERSON_ANSWERING_MS);

    fireEvent.click(screen.getByRole("button", { name: "Ask again" }));

    // Back on Result, at the location step: the photo step is already done, and the photo is not read again.
    expect(await screen.findByRole("main", { name: "Result" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/result");
    expect(screen.getByText("Overflowing trash can")).toBeInTheDocument();
    expect(describePhoto).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Getting your location")).toBeInTheDocument();
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalledTimes(2));
    expect(reloadPage).not.toHaveBeenCalled();
    answerAfter(A_PERSON_ANSWERING_MS);
    geo.allow();
    await lookupStarts();

    expect(await findAnswer()).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/result");
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(vi.mocked(lookup).mock.calls[0]![0].photo).toBe(file);
    expect(lookup).toHaveBeenCalledWith({ photo: file, description: DESCRIPTION.text, location: expect.objectContaining(BERKELEY) });
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    expect(screen.getByRole("img", { name: "Your photo" })).toHaveAttribute("src", "blob:photo");
  });

  it("shows the steps for turning location on when a second denial comes back instantly, without a saved photo", async () => {
    vi.mocked(savePhoto).mockResolvedValue(false);
    const geo = stubGeolocation();
    const router = await renderAt("/");
    await takePhotoAndDeny(geo, A_PERSON_ANSWERING_MS);
    expect(screen.queryByRole("list", { name: "Steps to turn location on" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Ask again" }));
    await screen.findByRole("main", { name: "Result" });
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalledTimes(2));
    geo.fail(1); // The phone denies on its own, with no time for a person to answer.

    const steps = await screen.findByRole("list", { name: "Steps to turn location on" });
    expect(router.state.location.pathname).toBe("/location-needed");
    expect(screen.getByText(/If your phone does not ask, turn location on in its settings/)).toBeInTheDocument();
    // jsdom is no known phone, so it gets the prototype's general wording.
    expect(steps).toHaveTextContent("Turn on location for this site in your browser settings.");
    expect(steps).toHaveTextContent("Come back to FixFinder and tap Ask again.");
    expect(screen.getByRole("alert")).toHaveTextContent("Location is still off for FixFinder.");
    expect(lookup).not.toHaveBeenCalled();
  });

  it("shows the Android Chrome steps on Android Chrome", async () => {
    Object.defineProperty(navigator, "userAgent", { value: ANDROID_CHROME, configurable: true });
    const geo = stubGeolocation();
    await renderAt("/");
    await takePhotoAndDeny(geo, 0); // Denied before any prompt, as when the site is already blocked.

    const steps = screen.getByRole("list", { name: "Steps to turn location on" });
    expect(steps).toHaveTextContent("Open the Settings app, tap Location, and turn on Use location.");
    expect(steps).toHaveTextContent("then Site controls, then Permissions.");
    expect(steps).toHaveTextContent("Tap Location and change it so FixFinder can use your location.");
  });

  it("shows the steps when the browser reports location as blocked, even after a slow answer", async () => {
    const query = vi.fn(async () => ({ state: "denied" }));
    Object.defineProperty(navigator, "permissions", { value: { query }, configurable: true });
    const geo = stubGeolocation();
    await renderAt("/");
    await takePhotoAndDeny(geo, A_PERSON_ANSWERING_MS);

    expect(query).toHaveBeenCalledWith({ name: "geolocation" });
    expect(screen.getByRole("list", { name: "Steps to turn location on" })).toHaveTextContent("Come back to FixFinder and tap Ask again.");
  });

  it("has no tab bar, and Not now brings it back on Home", async () => {
    const geo = stubGeolocation();
    await renderAt("/");
    await takePhotoAndDeny(geo, A_PERSON_ANSWERING_MS);
    expect(screen.queryByRole("navigation", { name: "Main" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    expect(await screen.findByRole("heading", { level: 1, name: "See something broken?" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Main" })).toBeInTheDocument();
  });

  it("goes to Home and ends the report when the user taps Not now", async () => {
    const geo = stubGeolocation();
    const router = await renderAt("/");
    await takePhotoAndDeny(geo, A_PERSON_ANSWERING_MS);
    vi.mocked(clearPhoto).mockClear();

    fireEvent.click(screen.getByRole("button", { name: "Not now" }));

    expect(await screen.findByRole("heading", { level: 1, name: "See something broken?" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:photo");
    expect(clearPhoto).toHaveBeenCalledTimes(1);
    expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(lookup).not.toHaveBeenCalled();
  });

  it("goes to Home on the back gesture", async () => {
    const geo = stubGeolocation();
    const router = await renderAt("/");
    await takePhotoAndDeny(geo, A_PERSON_ANSWERING_MS);

    await router.navigate(-1);

    expect(await screen.findByRole("heading", { level: 1, name: "See something broken?" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/");
  });
});

describe("App start with a saved photo", () => {
  function saved(overrides: Partial<SavedPhoto> = {}): SavedPhoto {
    return {
      photo: photoFile(),
      savedAt: Date.now(),
      phoneWillNotAsk: true,
      resumeAtLocation: true,
      description: DESCRIPTION,
      ...overrides,
    };
  }

  // "/location-needed" is Ask again's reload in place. "/" is a home-screen app opening at its start page.
  it.each(["/location-needed", "/"])(
    "after Ask again's reload at %s, runs the location step with the saved photo on Result",
    async (path) => {
      const record = saved();
      vi.mocked(loadPhoto).mockResolvedValue(record);
      const geo = stubGeolocation();
      const router = await renderAt(path);

      expect(await screen.findByRole("main", { name: "Result" })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe("/result");
      // The saved description comes back, so the photo is not read (and paid for) again.
      expect(screen.getByText("Overflowing trash can")).toBeInTheDocument();
      expect(screen.getByText("Getting your location")).toBeInTheDocument();
      // The resume is used up, so another reload before the step ends opens Location needed instead.
      expect(savePhoto).toHaveBeenCalledWith(record.photo, {
        phoneWillNotAsk: true,
        resumeAtLocation: false,
        description: DESCRIPTION,
      });

      await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1));
      vi.mocked(clearPhoto).mockClear();
      answerAfter(A_PERSON_ANSWERING_MS);
      geo.allow();
      // The finished location step no longer needs a saved photo.
      await vi.waitFor(() => expect(clearPhoto).toHaveBeenCalledTimes(1));
      await lookupStarts();

      expect(await findAnswer()).toBeInTheDocument();
      expect(router.state.location.pathname).toBe("/result");
      expect(lookup).toHaveBeenCalledWith({ photo: record.photo, description: DESCRIPTION.text, location: expect.objectContaining(BERKELEY) });
      expect(describePhoto).not.toHaveBeenCalled();
      expect(screen.getByText("Overflowing trash can")).toBeInTheDocument();
    },
  );

  it("says location is still off when the location step after the reload is denied again", async () => {
    vi.mocked(loadPhoto).mockResolvedValue(saved());
    const geo = stubGeolocation();
    const router = await renderAt("/location-needed");
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1));

    geo.fail(1); // Location is still blocked for the site.

    expect(await screen.findByRole("alert")).toHaveTextContent("Location is still off for FixFinder.");
    expect(router.state.location.pathname).toBe("/location-needed");
    expect(screen.getByRole("heading", { level: 1, name: "FixFinder needs your location" })).toBeInTheDocument();
    // The steps for turning location on stay.
    expect(screen.getByRole("list", { name: "Steps to turn location on" })).toHaveTextContent(
      "Come back to FixFinder and tap Ask again.",
    );
    expect(lookup).not.toHaveBeenCalled();
  });

  it("goes back to Location needed with the photo when the app was closed and opened again", async () => {
    vi.mocked(loadPhoto).mockResolvedValue(saved({ resumeAtLocation: false }));
    const geo = stubGeolocation();
    const router = await renderAt("/");

    expect(await screen.findByRole("heading", { level: 1, name: "FixFinder needs your location" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/location-needed");
    // The saved answer to "will the phone ask again" brings back the same steps.
    expect(screen.getByRole("list", { name: "Steps to turn location on" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(geo.getCurrentPosition).not.toHaveBeenCalled();
    expect(clearPhoto).not.toHaveBeenCalled();

    // Ask again from here saves and reloads as usual.
    fireEvent.click(screen.getByRole("button", { name: "Ask again" }));
    await vi.waitFor(() => expect(reloadPage).toHaveBeenCalledTimes(1));
    expect(savePhoto).toHaveBeenLastCalledWith(expect.any(File), {
      phoneWillNotAsk: true,
      resumeAtLocation: true,
      description: DESCRIPTION,
    });
  });

  it("removes a stale saved photo and starts on Home", async () => {
    vi.mocked(loadPhoto).mockResolvedValue(saved({ savedAt: Date.now() - SAVED_PHOTO_MAX_AGE_MS - 1 }));
    const geo = stubGeolocation();
    const router = await renderAt("/location-needed");

    expect(await screen.findByRole("heading", { level: 1, name: "See something broken?" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/");
    expect(clearPhoto).toHaveBeenCalled();
    expect(geo.getCurrentPosition).not.toHaveBeenCalled();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });
});

describe("Editing the description on Result", () => {
  async function reachResult() {
    const geo = stubGeolocation();
    await renderAt("/");
    await takePhoto();
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1));
    geo.allow();
    await lookupStarts();
    await findAnswer();
  }

  it("lets the user edit FixFinder's pre-filled suggestion and marks the new description as their edit", async () => {
    await reachResult();

    const row = screen.getByRole("button", { name: "Edit description" });
    expect(row).toHaveTextContent("Edit");
    expect(screen.getByRole("group", { name: "Description" })).toHaveTextContent("Overflowing trash can");
    expect(screen.queryByText("Your edit")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Done for now" })).toBeInTheDocument();

    fireEvent.click(row);
    const input = screen.getByLabelText("Description");
    expect(input).toHaveValue("Overflowing trash can");
    // Done hides while the editor is open so Save is the sole primary button.
    expect(screen.queryByRole("button", { name: "Done for now" })).not.toBeInTheDocument();

    fireEvent.change(input, { target: { value: "  Smashed   bus shelter glass " } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.queryByRole("textbox", { name: "Description" })).not.toBeInTheDocument();
    expect(screen.getByText("Smashed bus shelter glass")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Description" })).toHaveTextContent("Your edit");
    expect(screen.getByRole("button", { name: "Done for now" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit description" })).toHaveFocus();
  });

  it("marks Your edit when the user edits a stand-in description", async () => {
    vi.mocked(describePhoto).mockResolvedValue({ outcome: "described", description: "Pothole", sample: true });
    await reachResult();

    expect(screen.getByRole("group", { name: "Description" })).not.toHaveTextContent("Your edit");
    fireEvent.click(screen.getByRole("button", { name: "Edit description" }));
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Deep pothole in bike lane" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    const descriptionHead = screen.getByRole("group", { name: "Description" })!;
    expect(descriptionHead).not.toHaveTextContent("Sample");
    expect(descriptionHead).toHaveTextContent("Your edit");
    expect(screen.getByText("Deep pothole in bike lane")).toBeInTheDocument();
  });

  it("keeps the description as it was when backing out with Cancel or Escape", async () => {
    vi.mocked(describePhoto).mockResolvedValue({ outcome: "described", description: "Pothole", sample: true });
    await reachResult();

    fireEvent.click(screen.getByRole("button", { name: "Edit description" }));
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Something else" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("textbox", { name: "Description" })).not.toBeInTheDocument();
    expect(screen.getByText("Pothole")).toBeInTheDocument();
    expect(screen.queryByText("Your edit")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit description" })).toHaveFocus();

    fireEvent.click(screen.getByRole("button", { name: "Edit description" }));
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Another draft" } });
    fireEvent.keyDown(screen.getByLabelText("Description"), { key: "Escape" });

    expect(screen.queryByRole("textbox", { name: "Description" })).not.toBeInTheDocument();
    expect(screen.getByText("Pothole")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit description" })).toHaveFocus();
  });

  it("keeps the description as it was when left empty or unchanged", async () => {
    await reachResult();

    fireEvent.click(screen.getByRole("button", { name: "Edit description" }));
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.queryByRole("textbox", { name: "Description" })).not.toBeInTheDocument();
    expect(screen.getByText("Overflowing trash can")).toBeInTheDocument();
    expect(screen.queryByText("Your edit")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Edit description" }));
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "  Overflowing trash can " } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByText("Overflowing trash can")).toBeInTheDocument();
    expect(screen.queryByText("Your edit")).not.toBeInTheDocument();
    // Nothing changed, so nothing is looked up again.
    await act(async () => {});
    expect(lookup).toHaveBeenCalledTimes(1);
  });

  // A lookup the test answers when it chooses.
  function heldLookup() {
    let answer!: (response: LookupResponse | { outsideBerkeley: true }) => void;
    let fail!: (error: Error) => void;
    vi.mocked(lookup).mockImplementationOnce(
      () =>
        new Promise((resolve, reject) => {
          answer = resolve;
          fail = reject;
        }),
    );
    return { answer: (response: LookupResponse | { outsideBerkeley: true }) => answer(response), fail: (error: Error) => fail(error) };
  }

  function editTo(text: string) {
    fireEvent.click(screen.getByRole("button", { name: "Edit description" }));
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: text } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
  }

  const STREETLIGHT: LookupResponse = {
    responsibleParty: "Berkeley Public Works Electrical",
    source: { name: "berkeleyca.gov", url: "https://berkeleyca.gov/streetlights" },
    channel: { id: "berkeley-311-streetlight-form", kind: "form", value: "https://berkeleyca.qscend.com/311/request/add?typeId=1" },
    emergency: false,
    generalRoute: false,
    placeholder: false,
  };

  it("looks up the responsible party again with the edited description, and drafting waits for it", async () => {
    await reachResult();
    const held = heldLookup();

    editTo("Downed streetlight");

    expect(lookup).toHaveBeenCalledTimes(2);
    expect(lookup).toHaveBeenLastCalledWith({
      photo: expect.any(File),
      description: "Downed streetlight",
      location: expect.objectContaining(BERKELEY),
    });
    expect(screen.getByText("Checking again with your edit")).toBeInTheDocument();
    expect(screen.queryByText("Berkeley Public Works")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Draft the report" })).toBeDisabled();

    await act(async () => held.answer(STREETLIGHT));

    expect(screen.getByText("Berkeley Public Works Electrical")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Source: berkeleyca\.gov/ })).toHaveAttribute("href", "https://berkeleyca.gov/streetlights");
    expect(screen.getByText("Responsible party").parentElement).not.toHaveTextContent("Sample");
    expect(screen.getByRole("button", { name: "Draft the report" })).toBeEnabled();
  });

  it("keeps the earlier answer with a notice and Try again when the lookup again fails", async () => {
    await reachResult();
    const held = heldLookup();
    editTo("Downed streetlight");
    await act(async () => held.fail(new Error("offline")));

    expect(screen.getByRole("alert")).toHaveTextContent("FixFinder couldn't update who is responsible for your edit.");
    expect(screen.getByText("Berkeley Public Works")).toBeInTheDocument();
    expect(screen.getByText("Downed streetlight")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Draft the report" })).toBeEnabled();

    vi.mocked(lookup).mockResolvedValueOnce(STREETLIGHT);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Berkeley Public Works Electrical")).toBeInTheDocument();
    expect(lookup).toHaveBeenLastCalledWith(expect.objectContaining({ description: "Downed streetlight" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps the earlier answer with the Berkeley-only notice when the lookup again says outside Berkeley", async () => {
    await reachResult();
    const held = heldLookup();
    editTo("Downed streetlight");
    await act(async () => held.answer({ outsideBerkeley: true }));

    expect(screen.getByRole("alert")).toHaveTextContent("this location is outside Berkeley. This is still its earlier answer.");
    expect(screen.getByText("Berkeley Public Works")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Draft the report" })).toBeInTheDocument();
  });

  it("looks up again from scratch at the location the user picked on Change location", async () => {
    Object.defineProperties(HTMLDialogElement.prototype, {
      showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
      close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; } },
    });
    await reachResult();
    vi.mocked(reverseGeocode).mockResolvedValueOnce({
      ...SHATTUCK,
      address: { house_number: "2000", road: "Oxford Street", city: "Berkeley" },
    });
    const held = heldLookup();
    fireEvent.click(screen.getByRole("button", { name: "Change location" }));
    await screen.findByRole("dialog", { name: "Change location" });
    act(() => {
      mapEvents.tilesLoaded();
      mapEvents.moveEnd();
    });
    fireEvent.click(screen.getByRole("button", { name: "Use this location" }));
    await screen.findByText("2000 Oxford Street, Berkeley");

    // The answer was for the old place, so it goes, and the row spins until the new one comes.
    await vi.waitFor(() => expect(lookup).toHaveBeenCalledTimes(2));
    expect(lookup).toHaveBeenLastCalledWith(
      expect.objectContaining({ location: expect.objectContaining({ latitude: 37.87, longitude: -122.27 }) }),
    );
    await vi.waitFor(() => expect(markOf("Responsible party")).toBe("current"));
    expect(screen.queryByText("Berkeley Public Works")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Draft the report" })).not.toBeInTheDocument();

    await act(async () => held.answer(STREETLIGHT));
    expect(await screen.findByText("Berkeley Public Works Electrical")).toBeInTheDocument();
    expect(markOf("Responsible party")).toBe("done");
  });

  it("drops a lookup again when the user leaves Result before it answers", async () => {
    await reachResult();
    const held = heldLookup();
    editTo("Downed streetlight");

    fireEvent.click(screen.getByRole("button", { name: "Done for now" }));
    expect(await screen.findByRole("heading", { name: "See something broken?" })).toBeInTheDocument();
    await act(async () => held.answer(STREETLIGHT));

    expect(screen.getByRole("heading", { name: "See something broken?" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows the answer for the latest edit when the user edits again before the first lookup again answers", async () => {
    await reachResult();
    const first = heldLookup();
    editTo("Fallen street sign pole");
    const second = heldLookup();
    editTo("Downed streetlight");

    await act(async () => second.answer(STREETLIGHT));
    await act(async () => first.answer({ ...STREETLIGHT, responsibleParty: "Wrong party from the first edit" }));

    expect(screen.getByText("Berkeley Public Works Electrical")).toBeInTheDocument();
    expect(screen.queryByText("Wrong party from the first edit")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Draft the report" })).toBeEnabled();
  });
});

describe("Check the report", () => {
  async function reachResult() {
    const geo = stubGeolocation();
    const router = await renderAt("/");
    await takePhoto();
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1));
    geo.allow();
    await lookupStarts();
    await findAnswer();
    return router;
  }

  it("opens from Result with destination, source, photo, description, location, drafted text, and no tab bar", async () => {
    const router = await reachResult();

    fireEvent.click(screen.getByRole("button", { name: "Draft the report" }));

    expect(await screen.findByRole("heading", { name: "Check the report" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/report");
    expect(screen.queryByRole("navigation", { name: "Main" })).not.toBeInTheDocument();
    expect(screen.getByText("Berkeley Public Works")).toBeInTheDocument();
    expect(screen.getByText("Goes to").parentElement).not.toHaveTextContent("Sample");
    expect(screen.getByText("Online portal")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Source: City of Berkeley, Street Repair page/ })).toHaveAttribute(
      "href",
      "https://berkeleyca.gov/street-repair",
    );
    expect(screen.getByRole("img", { name: "Your photo" })).toHaveAttribute("src", "blob:photo");
    expect(screen.getByText("Overflowing trash can")).toBeInTheDocument();
    expect(screen.getByText("2160 Shattuck Avenue, Berkeley")).toBeInTheDocument();
    // FixFinder can't put the photo in the party's form, so nothing claims it is attached.
    expect(screen.queryByText("Photo attached")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Report text")).toHaveValue("Overflowing trash can at 2160 Shattuck Avenue, Berkeley.");
  });

  it("shows the email steps and the agency's address, with no test-mode line, when the reporting channel is email", async () => {
    vi.mocked(lookup).mockResolvedValue(EMAIL_SAMPLE);
    await reachResult();

    fireEvent.click(screen.getByRole("button", { name: "Draft the report" }));
    await screen.findByRole("heading", { name: "Check the report" });

    expect(screen.queryByText("Photo attached")).not.toBeInTheDocument();
    expect(screen.getByText("FixFinder can't attach your photo to the email.")).toBeInTheDocument();
    const steps = within(screen.getByRole("list", { name: "Sending your photo" })).getAllByRole("listitem");
    expect(steps.map((step) => step.textContent)).toEqual([
      "Save photo if it isn't on your phone yet.",
      "Tap Submit by email.",
      "In your mail app, add the photo as an attachment before you send.",
    ]);
    expect(within(steps[0]).getByRole("link", { name: "Save photo" })).toHaveAttribute("href", "blob:photo");
    expect(screen.queryByText(/paperclip/i)).not.toBeInTheDocument();
    // The email draft doesn't claim an attachment FixFinder can't add.
    expect(screen.getByLabelText("Report text")).toHaveValue("Overflowing trash can at 2160 Shattuck Avenue, Berkeley.");
    expect(screen.getByText("Email, from your own mail app")).toBeInTheDocument();
    // The agency's real address shows as the channel's value, as text and not a link.
    expect(screen.getByText("pwworks@berkeleyca.gov")).toBeInTheDocument();
    expect(screen.queryByText(/Test mode/)).not.toBeInTheDocument();
    expect(screen.getByText("Email, from your own mail app")).toBeInTheDocument();
  });

  it("matches description and location corrected on Result", async () => {
    Object.defineProperties(HTMLDialogElement.prototype, {
      showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
      close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; } },
    });
    await reachResult();

    fireEvent.click(screen.getByRole("button", { name: "Edit description" }));
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Broken curb" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    vi.mocked(reverseGeocode).mockResolvedValueOnce({
      ...SHATTUCK,
      address: { house_number: "2000", road: "Oxford Street", city: "Berkeley" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Change location" }));
    await screen.findByRole("dialog", { name: "Change location" });
    act(() => {
      mapEvents.tilesLoaded();
      mapEvents.moveEnd();
    });
    fireEvent.click(screen.getByRole("button", { name: "Use this location" }));
    await screen.findByText("2000 Oxford Street, Berkeley");

    fireEvent.click(screen.getByRole("button", { name: "Draft the report" }));

    expect(await screen.findByRole("heading", { name: "Check the report" })).toBeInTheDocument();
    expect(screen.getByText("Broken curb")).toBeInTheDocument();
    expect(screen.getByText("2000 Oxford Street, Berkeley")).toBeInTheDocument();
    expect(screen.getByLabelText("Report text")).toHaveValue(
      "Broken curb at 2000 Oxford Street, Berkeley.",
    );
  });

  it("keeps user-edited report text across Back and return without overwriting it on later Result edits", async () => {
    const router = await reachResult();

    fireEvent.click(screen.getByRole("button", { name: "Draft the report" }));
    const field = await screen.findByLabelText("Report text");
    fireEvent.change(field, { target: { value: "Custom wording from user." } });

    fireEvent.click(screen.getByRole("button", { name: "Back to the guess" }));
    expect(await findAnswer()).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/result");

    fireEvent.click(screen.getByRole("button", { name: "Edit description" }));
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Damaged trash bin" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    // The edit looks the responsible party up again, and drafting waits for that.
    const draft = screen.getByRole("button", { name: "Draft the report" });
    await vi.waitFor(() => expect(draft).toBeEnabled());
    fireEvent.click(draft);
    expect(await screen.findByRole("heading", { name: "Check the report" })).toBeInTheDocument();
    expect(screen.getByText("Damaged trash bin")).toBeInTheDocument();
    expect(screen.getByLabelText("Report text")).toHaveValue("Custom wording from user.");
  });

  it("opens a mailto draft to the real address, lets Not yet keep edits, and Yes open Sent", async () => {
    vi.mocked(lookup).mockResolvedValue(EMAIL_SAMPLE);
    const router = await reachResult();

    fireEvent.click(screen.getByRole("button", { name: "Draft the report" }));
    const field = await screen.findByLabelText("Report text");
    fireEvent.change(field, { target: { value: "Edited email body before submit." } });

    fireEvent.click(screen.getByRole("button", { name: "Submit by email" }));

    // The mail app opens inside the tap; a toast says so before FixFinder asks how it went.
    expect(openMailto).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).toHaveTextContent("Opening your mail app…");
    expect(screen.queryByRole("dialog", { name: "Did you send the email?" })).not.toBeInTheDocument();
    // A second tap while the mail app is opening doesn't open a second email.
    fireEvent.click(screen.getByRole("button", { name: "Submit by email" }));
    expect(openMailto).toHaveBeenCalledTimes(1);

    const mailtoUrl = vi.mocked(openMailto).mock.calls[0][0];
    expect(mailtoUrl.startsWith("mailto:pwworks@berkeleyca.gov?")).toBe(true);
    expect(mailtoUrl).not.toContain("example.com");
    const decoded = decodeURIComponent(mailtoUrl);
    expect(decoded).toContain("Overflowing trash can — 2160 Shattuck Avenue, Berkeley");
    expect(decoded).toContain("Edited email body before submit.");
    // The body is the report text alone, with no "Responsible party:" line naming the agency it goes to (issue #150).
    expect(decoded).not.toContain("Responsible party:");

    const sheet = await screen.findByRole("dialog", { name: "Did you send the email?" });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(within(sheet).getByText("Did you attach your photo? If not, add it in your mail app before you send.")).toBeInTheDocument();
    // Focus is inside the sheet, so Enter or Space can't reach Submit by email behind it.
    expect(sheet).toHaveFocus();
    fireEvent.click(within(sheet).getByRole("button", { name: "Not yet" }));

    expect(screen.queryByRole("dialog", { name: "Did you send the email?" })).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/report");
    expect(screen.getByLabelText("Report text")).toHaveValue("Edited email body before submit.");

    fireEvent.click(screen.getByRole("button", { name: "Submit by email" }));
    const sheetAgain = await screen.findByRole("dialog", { name: "Did you send the email?" });
    fireEvent.click(within(sheetAgain).getByRole("button", { name: "Yes, I sent it" }));

    expect(await screen.findByRole("heading", { name: "Sent to Berkeley Public Works" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/sent");
    expect(screen.queryByRole("navigation", { name: "Main" })).not.toBeInTheDocument();
    // Sent opens on the big green check drawing itself on (#92); Done is there and works at once.
    const mark = screen.getByRole("main", { name: "Sent" }).querySelector(".ui-title-head > .ui-bigmark");
    expect(mark).toHaveClass("is-ok", "is-fresh");
    expect(mark?.querySelector(".ui-drawn-check")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Done" })).toBeEnabled();
    expect(screen.getByText("It went by email, from your own address.")).toBeInTheDocument();
    expect(screen.queryByText(/Test mode/)).not.toBeInTheDocument();

    // Nothing answers for the shared data here, so Sent says the report couldn't be saved, never a sample preview.
    const saved = screen.getByRole("region", { name: "Saved report" });
    expect(within(saved).getByRole("heading", { name: "Not saved to My activity" })).toBeInTheDocument();
    expect(within(saved).getByRole("alert")).toHaveTextContent("FixFinder can’t reach its data right now");
    expect(within(saved).queryByText("Sample")).not.toBeInTheDocument();
    expect(within(saved).getByRole("img", { name: "Your photo" })).toHaveAttribute("src", "blob:photo");
    expect(within(saved).getByText("Overflowing trash can")).toBeInTheDocument();
    expect(within(saved).getByText("2160 Shattuck Avenue, Berkeley")).toBeInTheDocument();
    // It can't be saved, so Sent offers only Done.
    expect(screen.queryByRole("button", { name: /My activity/ })).not.toBeInTheDocument();

    // Sent replaced Check the report in history, so Back can't reopen a live Submit for a report already sent.
    await act(() => router.navigate(-1));
    expect(router.state.location.pathname).not.toBe("/report");
    expect(await screen.findByRole("main", { name: "Result" })).toBeInTheDocument();
    await act(() => router.navigate(1));
    expect(await screen.findByRole("heading", { name: "Sent to Berkeley Public Works" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(await screen.findByRole("heading", { name: "See something broken?" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/");
  });

  it("says what's left to do on the form, with no test-mode line, when the reporting channel is an online portal", async () => {
    await reachResult();

    fireEvent.click(screen.getByRole("button", { name: "Draft the report" }));
    await screen.findByRole("heading", { name: "Check the report" });

    expect(screen.getByText("Online portal")).toBeInTheDocument();
    // The form opens from the button at the bottom, which copies first, so no loose link opens it without the text.
    expect(screen.queryByRole("link", { name: "Open the online portal" })).not.toBeInTheDocument();
    expect(screen.getByText("FixFinder can't fill in the form for you.")).toBeInTheDocument();
    const steps = within(screen.getByRole("list", { name: "Finishing on the form" })).getAllByRole("listitem");
    expect(steps.map((step) => step.textContent)).toEqual([
      "Save photo if it isn't on your phone yet.",
      "Tap Copy and open the form.",
      "Find the form on the page. It may be further down.",
      "Paste the report text, and add your photo if the form takes one.",
      "Submit it there, then come back here.",
    ]);
    expect(within(steps[0]).getByRole("link", { name: "Save photo" })).toHaveAttribute("href", "blob:photo");
    expect(screen.queryByText(/Test mode/)).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Sending your photo" })).not.toBeInTheDocument();
    expect(screen.queryByText(/the email goes to/)).not.toBeInTheDocument();
  });

  it("says what this responsible party's own page needs, in place of the general step", async () => {
    vi.mocked(lookup).mockResolvedValue({
      ...SAMPLE,
      responsibleParty: "UC Berkeley Facilities Services",
      channel: {
        id: "uc-facilities-request-form",
        kind: "form",
        value: "https://facilities.berkeley.edu/operating-units/customer-service-center/maintenance-requests",
        onThePage: "Scroll down and tap “Submit a service request”. It may ask for a Google sign-in.",
      },
    });
    await reachResult();

    fireEvent.click(screen.getByRole("button", { name: "Draft the report" }));
    await screen.findByRole("heading", { name: "Check the report" });

    const steps = within(screen.getByRole("list", { name: "Finishing on the form" })).getAllByRole("listitem");
    expect(steps.map((step) => step.textContent)).toEqual([
      "Save photo if it isn't on your phone yet.",
      "Tap Copy and open the form.",
      "Scroll down and tap “Submit a service request”. It may ask for a Google sign-in.",
      "Paste the report text, and add your photo if the form takes one.",
      "Submit it there, then come back here.",
    ]);
    expect(screen.queryByText(/Find the form on the page/)).not.toBeInTheDocument();
  });

  it("copies the report text and opens the form, lets Not yet keep edits, and Yes open Sent", async () => {
    const router = await reachResult();

    fireEvent.click(screen.getByRole("button", { name: "Draft the report" }));
    const field = await screen.findByLabelText("Report text");
    fireEvent.change(field, { target: { value: "Edited report text before the form." } });

    // The act lets the copy's answer land, so the toast can say the text was copied.
    await act(async () => {
      fireEvent.click(screen.getByRole("link", { name: "Copy and open the form" }));
    });

    // Both happen inside the tap. The user's edit is what gets copied, with the location written in since they cut it.
    expect(copyText).toHaveBeenCalledWith("Edited report text before the form.\nLocation: 2160 Shattuck Avenue, Berkeley");
    // The button is a real link to the form in a new tab, so a phone never blocks it as a pop-up.
    const openForm = screen.getByRole("link", { name: "Copy and open the form" });
    expect(openForm).toHaveAttribute("href", "https://berkeleyca.qscend.com/311/request/add?typeId=631");
    expect(openForm).toHaveAttribute("target", "_blank");
    expect(copyText).toHaveBeenCalledTimes(1);
    expect(openMailto).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("Report text copied. Opening the form…");
    // A second tap while the form is opening doesn't open a second tab.
    // (fireEvent.click answers false when the tap was cancelled.)
    expect(fireEvent.click(openForm)).toBe(false);
    expect(copyText).toHaveBeenCalledTimes(1);

    const sheet = await screen.findByRole("dialog", { name: "Did you submit the form?" });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(sheet).toHaveFocus();
    expect(within(sheet).queryByText(/mail app/)).not.toBeInTheDocument();
    fireEvent.click(within(sheet).getByRole("button", { name: "Not yet" }));

    expect(screen.queryByRole("dialog", { name: "Did you submit the form?" })).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/report");
    expect(screen.getByLabelText("Report text")).toHaveValue("Edited report text before the form.");

    // The form can be opened again, and the text is copied again.
    expect(fireEvent.click(screen.getByRole("link", { name: "Copy and open the form" }))).toBe(true);
    expect(copyText).toHaveBeenCalledTimes(2);
    const sheetAgain = await screen.findByRole("dialog", { name: "Did you submit the form?" });
    fireEvent.click(within(sheetAgain).getByRole("button", { name: "Yes, I submitted it" }));

    expect(await screen.findByRole("heading", { name: "Sent to Berkeley Public Works" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/sent");
    expect(screen.getByText("You submitted it on their online portal.")).toBeInTheDocument();
    expect(screen.queryByText(/by email/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Test mode/)).not.toBeInTheDocument();
    expect(screen.queryByText(/example\.com/)).not.toBeInTheDocument();

    // Sent replaced Check the report in history, as it does for email.
    await act(() => router.navigate(-1));
    expect(router.state.location.pathname).not.toBe("/report");
  });

  it("copies the drafted text as it is, since it already names the location", async () => {
    await reachResult();
    fireEvent.click(screen.getByRole("button", { name: "Draft the report" }));
    await screen.findByRole("heading", { name: "Check the report" });

    fireEvent.click(screen.getByRole("button", { name: "Copy" }));

    expect(copyText).toHaveBeenCalledWith("Overflowing trash can at 2160 Shattuck Avenue, Berkeley.");
    expect(await screen.findByRole("status")).toHaveTextContent("Report text copied");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("still opens the form when the phone refuses the copy, and says how to copy the text by hand", async () => {
    vi.mocked(copyText).mockResolvedValue(false);
    await reachResult();
    fireEvent.click(screen.getByRole("button", { name: "Draft the report" }));
    await screen.findByRole("heading", { name: "Check the report" });

    fireEvent.click(screen.getByRole("link", { name: "Copy and open the form" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "FixFinder couldn't copy your report text. Select the text above and copy it, then paste it into the form.",
    );
    expect(screen.queryByText(/Report text copied/)).not.toBeInTheDocument();
    const sheet = await screen.findByRole("dialog", { name: "Did you submit the form?" });
    fireEvent.click(within(sheet).getByRole("button", { name: "Not yet" }));
    // The notice is still there after the sheet closes and after an edit, since the text still isn't copied.
    expect(screen.getByRole("alert")).toHaveTextContent("FixFinder couldn't copy your report text.");
    fireEvent.change(screen.getByLabelText("Report text"), { target: { value: "Edited after the refusal." } });
    expect(screen.getByRole("alert")).toHaveTextContent("FixFinder couldn't copy your report text.");
  });

  it("plainly tells the user the report was not sent when the reporting channel is neither email nor an online portal", async () => {
    vi.mocked(lookup).mockResolvedValue({
      ...SAMPLE,
      channel: { id: "berkeley-311-phone", kind: "phone", value: "(510) 981-2489" },
    });
    await reachResult();

    fireEvent.click(screen.getByRole("button", { name: "Draft the report" }));
    await screen.findByRole("heading", { name: "Check the report" });

    // A phone channel keeps its draft, label, and note; the email and portal steps and test-mode lines stay off.
    expect(screen.getByText("Photo attached")).toBeInTheDocument();
    expect(screen.getByLabelText("Report text")).toHaveValue(
      "Overflowing trash can at 2160 Shattuck Avenue, Berkeley. Photo attached.",
    );
    expect(screen.getByText("Phone")).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Sending your photo" })).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Finishing on the form" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Copy" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Copy and open the form" })).not.toBeInTheDocument();
    expect(screen.queryByText(/Test mode/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Submit report" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Your report was not sent. Sending isn't built yet, so nothing left your phone.",
    );
  });
});

// FixFinder's AI writes the report text once the lookup answers (issue #150).
describe("FixFinder's AI draft", () => {
  async function reachResult() {
    const geo = stubGeolocation();
    const router = await renderAt("/");
    await takePhoto();
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1));
    geo.allow();
    await lookupStarts();
    await findAnswer();
    return router;
  }

  const AI_TEXT =
    "Hello,\n\nThe trash can at 2160 Shattuck Avenue, Berkeley is overflowing. Could you please empty it? I have a photo of it.\n\nThank you.";

  /** A draft that waits until the test lets it through, so the test can look at the screen while FixFinder writes. */
  function heldDraft() {
    let release!: (text: string | null) => void;
    const draft = new Promise<{ reportText: string; sample: boolean } | null>((resolve) => {
      release = (text) => resolve(text === null ? null : { reportText: text, sample: false });
    });
    return { draft, release };
  }

  it("says it is writing, keeps the button off until the draft is in, then shows it labeled and sends it", async () => {
    vi.mocked(lookup).mockResolvedValue(EMAIL_SAMPLE);
    const held = heldDraft();
    vi.mocked(draftReport).mockReturnValue(held.draft);
    await reachResult();

    // It was asked with the photo and what Result shows, as soon as the lookup answered.
    expect(draftReport).toHaveBeenCalledWith({
      photo: expect.any(File),
      description: "Overflowing trash can",
      location: "2160 Shattuck Avenue, Berkeley",
      responsibleParty: "Berkeley Public Works",
      channel: "email",
    });

    fireEvent.click(screen.getByRole("button", { name: "Draft the report" }));
    await screen.findByRole("heading", { name: "Check the report" });
    expect(screen.getByRole("list", { name: "Writing the report" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Report text")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Submit by email" })).toBeDisabled();

    await act(async () => held.release(AI_TEXT));
    expect(screen.getByLabelText("Report text")).toHaveValue(AI_TEXT);
    expect(screen.getByText("Drafted by FixFinder")).toBeInTheDocument();
    expect(screen.queryByText("Sample")).not.toBeInTheDocument();
    expect(screen.queryByText(/couldn’t write a fuller draft/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Submit by email" }));
    const body = decodeURIComponent(vi.mocked(openMailto).mock.calls[0][0].split("&body=")[1]!);
    expect(body).toBe(AI_TEXT);
  });

  it("falls back to the simple sentence and says so when FixFinder can't write a draft", async () => {
    vi.mocked(lookup).mockResolvedValue(EMAIL_SAMPLE);
    await reachResult();

    fireEvent.click(screen.getByRole("button", { name: "Draft the report" }));
    expect(await screen.findByLabelText("Report text")).toHaveValue("Overflowing trash can at 2160 Shattuck Avenue, Berkeley.");
    expect(screen.getByText(/FixFinder couldn’t write a fuller draft, so this is the short version/)).toBeInTheDocument();
    expect(screen.queryByText("Drafted by FixFinder")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Submit by email" })).toBeEnabled();
  });

  it("marks a draft from the stand-in with the Sample chip", async () => {
    vi.mocked(lookup).mockResolvedValue(EMAIL_SAMPLE);
    vi.mocked(draftReport).mockResolvedValue({ reportText: AI_TEXT, sample: true });
    await reachResult();

    fireEvent.click(screen.getByRole("button", { name: "Draft the report" }));
    expect(await screen.findByLabelText("Report text")).toHaveValue(AI_TEXT);
    expect(screen.getByText("Sample")).toBeInTheDocument();
    // Once the user edits it, the words are theirs and no longer the stand-in's.
    fireEvent.change(screen.getByLabelText("Report text"), { target: { value: "My own words." } });
    expect(screen.queryByText("Sample")).not.toBeInTheDocument();
  });

  it("writes again after a description edit, drops the older draft, and never replaces the user's own text", async () => {
    vi.mocked(lookup).mockResolvedValue(EMAIL_SAMPLE);
    const first = heldDraft();
    vi.mocked(draftReport).mockReturnValueOnce(first.draft).mockResolvedValueOnce({ reportText: "Second draft about the damaged bin at 2160 Shattuck Avenue, Berkeley.", sample: false });
    await reachResult();

    // The description changes before the first draft is in, so that draft is for a report the user no longer has.
    fireEvent.click(screen.getByRole("button", { name: "Edit description" }));
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Damaged trash bin" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    const draftButton = screen.getByRole("button", { name: "Draft the report" });
    await vi.waitFor(() => expect(draftButton).toBeEnabled());
    await vi.waitFor(() => expect(draftReport).toHaveBeenCalledTimes(2));
    expect(vi.mocked(draftReport).mock.calls[1]![0].description).toBe("Damaged trash bin");
    await act(async () => first.release("First draft, for the old description."));

    fireEvent.click(draftButton);
    const field = await screen.findByLabelText("Report text");
    expect(field).toHaveValue("Second draft about the damaged bin at 2160 Shattuck Avenue, Berkeley.");

    // The user's own text stays, even when a later edit on Result writes a new draft.
    vi.mocked(draftReport).mockResolvedValue({ reportText: "Third draft at 2160 Shattuck Avenue, Berkeley.", sample: false });
    fireEvent.change(field, { target: { value: "My own words." } });
    fireEvent.click(screen.getByRole("button", { name: "Back to the guess" }));
    await findAnswer();
    fireEvent.click(screen.getByRole("button", { name: "Edit description" }));
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Broken trash bin" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(draftReport).toHaveBeenCalledTimes(3));
    await vi.waitFor(() => expect(screen.getByRole("button", { name: "Draft the report" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Draft the report" }));
    expect(await screen.findByLabelText("Report text")).toHaveValue("My own words.");
  });

  it("writes no draft for a reporting channel that takes no written text, and labels nothing as FixFinder's", async () => {
    vi.mocked(lookup).mockResolvedValue({ ...SAMPLE, channel: { id: "berkeley-311-phone", kind: "phone", value: "(510) 981-2489" } });
    await reachResult();
    expect(draftReport).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Draft the report" }));
    await screen.findByLabelText("Report text");
    expect(screen.queryByText(/Drafted by FixFinder/)).not.toBeInTheDocument();
  });

  it("never calls the short version on a portal report FixFinder's draft, even after the user edits it", async () => {
    vi.mocked(lookup).mockResolvedValue({
      ...SAMPLE,
      channel: { id: "berkeley-311-general-form", kind: "form", value: "https://berkeleyca.qscend.com/311/request/add?typeId=399" },
    });
    await reachResult();
    fireEvent.click(screen.getByRole("button", { name: "Draft the report" }));
    const field = await screen.findByLabelText("Report text");
    expect(screen.getByText(/couldn’t write a fuller draft/)).toBeInTheDocument();
    fireEvent.change(field, { target: { value: "My own words." } });
    expect(screen.queryByText(/Drafted by FixFinder/)).not.toBeInTheDocument();
    expect(screen.getByText("Edit anything before you submit.")).toBeInTheDocument();
  });
});

// The real lookup's answers (#26): a party from the routing table with its source and reporting channel.
describe("Real responsible party", () => {
  const CALTRANS: LookupResponse = {
    responsibleParty: "Caltrans (District 4)",
    source: { name: "csr.dot.ca.gov", url: "https://csr.dot.ca.gov" },
    channel: { id: "caltrans-csr-form", kind: "form", value: "https://csr.dot.ca.gov/index.php/Msrsubmit/" },
    emergency: false,
    generalRoute: false,
    placeholder: false,
  };
  const GENERAL: LookupResponse = {
    responsibleParty: "City of Berkeley 311 (Report & Pay)",
    source: { name: "berkeleyca.gov", url: "https://berkeleyca.gov/city-services/report-pay" },
    channel: { id: "berkeley-311-general-form", kind: "form", value: "https://berkeleyca.qscend.com/311/request/add?typeId=399" },
    emergency: false,
    generalRoute: true,
    placeholder: false,
  };

  async function reachResult() {
    const geo = stubGeolocation();
    const router = await renderAt("/");
    await takePhoto();
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1));
    geo.allow();
    await lookupStarts();
    return router;
  }

  it("shows the party's public name and a source link on Result, with no Sample chip", async () => {
    vi.mocked(lookup).mockResolvedValue(CALTRANS);
    await reachResult();

    await findAnswer();
    expect(screen.getByText("Caltrans (District 4)")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Source: csr\.dot\.ca\.gov/ })).toHaveAttribute("href", "https://csr.dot.ca.gov");
    expect(screen.queryByText("Sample")).not.toBeInTheDocument();
    expect(screen.queryByText(/General route/)).not.toBeInTheDocument();
  });

  it("shows the reporting channel on Check the report, with the button linking to the party's own form", async () => {
    vi.mocked(lookup).mockResolvedValue(CALTRANS);
    await reachResult();
    await findAnswer();

    fireEvent.click(screen.getByRole("button", { name: "Draft the report" }));
    await screen.findByRole("heading", { name: "Check the report" });
    expect(screen.getByText("Online portal")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Copy and open the form" })).toHaveAttribute(
      "href",
      "https://csr.dot.ca.gov/index.php/Msrsubmit/",
    );
    expect(screen.getByRole("link", { name: /Source: csr\.dot\.ca\.gov/ })).toBeInTheDocument();
    expect(screen.queryByText("Sample")).not.toBeInTheDocument();
  });

  it("shows a phone channel as its number", async () => {
    vi.mocked(lookup).mockResolvedValue({
      ...CALTRANS,
      responsibleParty: "Berkeley Animal Care Services",
      channel: { id: "berkeley-animal-services-phone", kind: "phone", value: "(510) 981-6600" },
    });
    await reachResult();
    await findAnswer();

    fireEvent.click(screen.getByRole("button", { name: "Draft the report" }));
    await screen.findByRole("heading", { name: "Check the report" });
    expect(screen.getByText("Phone")).toBeInTheDocument();
    expect(screen.getByText("(510) 981-6600")).toBeInTheDocument();
  });

  it("marks 311's general form plainly as a general route, not a specific match", async () => {
    vi.mocked(lookup).mockResolvedValue(GENERAL);
    await reachResult();

    await findAnswer();
    expect(screen.getByText("City of Berkeley 311 (Report & Pay)")).toBeInTheDocument();
    expect(screen.getByText(/General route, not a specific match/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Draft the report" }));
    await screen.findByRole("heading", { name: "Check the report" });
    expect(screen.getByText(/General route, not a specific match/)).toBeInTheDocument();
  });

  it("says in the Responsible party row that the location is outside Berkeley, with no guess and no Try again", async () => {
    vi.mocked(lookup).mockResolvedValue({ outsideBerkeley: true });
    const router = await reachResult();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "FixFinder covers Berkeley only for now, and this location is outside Berkeley. If the problem is in Berkeley, tap Change location.",
    );
    expect(router.state.location.pathname).toBe("/result");
    expect(markOf("Responsible party")).toBe("failed");
    expect(screen.getByText("Outside Berkeley")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Draft the report" })).not.toBeInTheDocument();
  });

  it("says on Result that the lookup read an emergency, with the number to call", async () => {
    vi.mocked(lookup).mockResolvedValue({
      ...SAMPLE,
      responsibleParty: "East Bay Municipal Utility District",
      channel: { id: "ebmud-emergency-phone", kind: "phone", value: "1-866-403-2683" },
      emergency: true,
    });
    await reachResult();

    expect(await screen.findByText("East Bay Municipal Utility District")).toBeInTheDocument();
    expect(screen.getByText("FixFinder read this as an emergency.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "1-866-403-2683" })).toHaveAttribute("href", "tel:18664032683");
  });

  it("finds the responsible party once the user moves an outside-Berkeley location into Berkeley on Change location", async () => {
    Object.defineProperties(HTMLDialogElement.prototype, {
      showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
      close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; } },
    });
    vi.mocked(lookup).mockResolvedValueOnce({ outsideBerkeley: true });
    await reachResult();
    expect(await screen.findByText("Outside Berkeley")).toBeInTheDocument();

    vi.mocked(reverseGeocode).mockResolvedValueOnce({
      ...SHATTUCK,
      address: { house_number: "2000", road: "Oxford Street", city: "Berkeley" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Change location" }));
    await screen.findByRole("dialog", { name: "Change location" });
    act(() => {
      mapEvents.tilesLoaded();
      mapEvents.moveEnd();
    });
    fireEvent.click(screen.getByRole("button", { name: "Use this location" }));

    expect(await findAnswer()).toBeInTheDocument();
    expect(lookup).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("Outside Berkeley")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(markOf("Responsible party")).toBe("done");
    expect(screen.getByRole("button", { name: "Draft the report" })).toBeInTheDocument();
  });
});

// The report flow's sounds (#133, #134): found as the answer lands on Result, sent with Sent's big check, and the soft
// fail cue when the report stops. Each plays once, only for what the user just did, and never on coming back.
describe("Sounds in the report flow", () => {
  // A tap anywhere unlocks sound, as the camera button's tap does on a phone.
  function unlocked() {
    const audio = fakeAudio();
    fireEvent.click(document.body);
    return audio;
  }

  async function reachAnswer() {
    const geo = stubGeolocation();
    const router = await renderAt("/");
    await takePhoto();
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1));
    geo.allow();
    await lookupStarts();
    await findAnswer();
    return router;
  }

  async function send() {
    fireEvent.click(screen.getByRole("button", { name: "Draft the report" }));
    await act(async () => {
      fireEvent.click(await screen.findByRole("link", { name: "Copy and open the form" }));
    });
    fireEvent.click(within(await screen.findByRole("dialog", { name: "Did you submit the form?" })).getByRole("button", { name: "Yes, I submitted it" }));
    await screen.findByRole("heading", { name: "Sent to Berkeley Public Works" });
  }

  it("plays found once when the answer lands, and not when Result opens on it again", async () => {
    const audio = unlocked();
    const router = await reachAnswer();
    expect(audio.played()).toEqual(["found"]);

    fireEvent.click(screen.getByRole("button", { name: "Draft the report" }));
    await vi.waitFor(() => expect(router.state.location.pathname).toBe("/report"));
    await act(() => router.navigate(-1));
    await screen.findByText("Here is what FixFinder found");
    expect(audio.played()).toEqual(["found"]);
  });

  // jsdom loads no CSS, so nothing animates and the answer follows the step at once. This stands in the step's arrival,
  // as a browser plays it from ui.css, to check the handoff (#146): the step settles with the cue, then the answer opens.
  describe("the found step hands off to the answer", () => {
    let finish: () => void;
    beforeEach(() => {
      const finished = new Promise<void>((resolve) => { finish = resolve; });
      HTMLElement.prototype.getAnimations = function (this: HTMLElement) {
        return this.matches(".ui-step.is-arriving") ? [{ playState: "running", pending: false, finished }] as unknown as Animation[] : [];
      };
    });
    afterEach(() => {
      delete (HTMLElement.prototype as Partial<HTMLElement>).getAnimations;
    });

    it("shows the step done and plays found once before the answer, then opens the answer once the step settles", async () => {
      const audio = unlocked();
      const geo = stubGeolocation();
      await renderAt("/");
      await takePhoto();
      await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1));
      geo.allow();
      await lookupStarts();
      await vi.waitFor(() => expect(markOf("Responsible party")).toBe("done"));
      const step = within(screen.getByRole("list", { name: "Steps" })).getByText("Finding who is responsible").closest("li")!;
      expect(step).toHaveClass("is-arriving");
      expect(step.querySelector(".ui-drawn-check")).not.toBeNull();
      // The stand-in's answer says so on the step too (rule 6).
      expect(within(step).getByText("Sample")).toBeInTheDocument();
      expect(audio.played()).toEqual(["found"]);
      expect(screen.queryByText("Here is what FixFinder found")).not.toBeInTheDocument();

      await act(async () => {
        finish();
      });
      expect(await screen.findByText("Here is what FixFinder found")).toBeInTheDocument();
      expect(screen.queryByRole("list", { name: "Steps" })).not.toBeInTheDocument();
      expect(audio.played()).toEqual(["found"]);
    });

    it("opens Result on an answer it already has at once, with nothing played", async () => {
      const audio = unlocked();
      const geo = stubGeolocation();
      const router = await renderAt("/");
      await takePhoto();
      await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1));
      geo.allow();
      await lookupStarts();
      await vi.waitFor(() => expect(markOf("Responsible party")).toBe("done"));
      await act(async () => {
        finish();
      });
      await findAnswer();
      fireEvent.click(screen.getByRole("button", { name: "Draft the report" }));
      await vi.waitFor(() => expect(router.state.location.pathname).toBe("/report"));

      await act(() => router.navigate(-1));
      expect(screen.getByText("Here is what FixFinder found")).toBeInTheDocument();
      expect(screen.queryByRole("list", { name: "Steps" })).not.toBeInTheDocument();
      expect(audio.played()).toEqual(["found"]);
    });
  });

  it("stays quiet for a lookup again after an edit, which keeps its answer", async () => {
    const audio = unlocked();
    await reachAnswer();
    audio.advance(1);
    fireEvent.click(screen.getByRole("button", { name: "Edit description" }));
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Broken curb" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(lookup).toHaveBeenCalledTimes(2));
    await act(async () => {});
    expect(audio.played()).toEqual(["found"]);
  });

  it("plays found again when a lookup from scratch at a picked location finds the party", async () => {
    Object.defineProperties(HTMLDialogElement.prototype, {
      showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
      close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; } },
    });
    const audio = unlocked();
    await reachAnswer();
    audio.advance(1);
    fireEvent.click(screen.getByRole("button", { name: "Change location" }));
    await screen.findByRole("dialog", { name: "Change location" });
    act(() => {
      mapEvents.tilesLoaded();
      mapEvents.moveEnd();
    });
    fireEvent.click(screen.getByRole("button", { name: "Use this location" }));
    await vi.waitFor(() => expect(lookup).toHaveBeenCalledTimes(2));
    await findAnswer();
    expect(audio.played()).toEqual(["found", "found"]);
  });

  it("plays sent and a big burst of sparks on Sent, once, and not on coming back to it", async () => {
    const audio = unlocked();
    const router = await reachAnswer();
    audio.advance(1);
    await send();
    expect(audio.played()).toEqual(["found", "sent"]);
    expect(document.querySelectorAll(".ui-bigmark .ui-sparks.is-mark .ui-spark")).toHaveLength(12);

    // Back to Result and forward to Sent again: the send already played.
    audio.advance(1);
    await act(() => router.navigate(-1));
    await act(() => router.navigate(1));
    await screen.findByRole("heading", { name: "Sent to Berkeley Public Works" });
    expect(audio.played()).toEqual(["found", "sent"]);
  });

  // On an iPhone the user leaves FixFinder for the party's form or the mail app, and sound is interrupted while they're
  // away. The tap that confirms brings it back, so Sent still plays.
  it("plays sent after the user comes back from the party's online form, where sound was interrupted", async () => {
    const audio = unlocked();
    await reachAnswer();
    audio.advance(1);
    fireEvent.click(screen.getByRole("button", { name: "Draft the report" }));
    await act(async () => {
      fireEvent.click(await screen.findByRole("link", { name: "Copy and open the form" }));
    });
    const sheet = await screen.findByRole("dialog", { name: "Did you submit the form?" });
    audio.background();
    fireEvent.click(within(sheet).getByRole("button", { name: "Yes, I submitted it" }));
    await screen.findByRole("heading", { name: "Sent to Berkeley Public Works" });
    expect(audio.played()).toEqual(["found", "sent"]);
    expect(audio.contexts().at(-1)).toBe("running");
  });

  it("plays sent after the user comes back from the mail app, where sound was interrupted", async () => {
    vi.mocked(lookup).mockResolvedValue(EMAIL_SAMPLE);
    const audio = unlocked();
    await reachAnswer();
    audio.advance(1);
    fireEvent.click(screen.getByRole("button", { name: "Draft the report" }));
    fireEvent.click(await screen.findByRole("button", { name: "Submit by email" }));
    const sheet = await screen.findByRole("dialog", { name: "Did you send the email?" });
    audio.background();
    fireEvent.click(within(sheet).getByRole("button", { name: /^Yes/ }));
    await screen.findByRole("heading", { name: "Sent to Berkeley Public Works" });
    expect(audio.played()).toEqual(["found", "sent"]);
    expect(audio.contexts().at(-1)).toBe("running");
  });

  it("plays fail when FixFinder can't tell what the problem is, and again when a retake fails too", async () => {
    vi.mocked(describePhoto).mockResolvedValue({ outcome: "unclear" });
    stubGeolocation();
    const audio = unlocked();
    await renderAt("/");
    await takePhoto();
    await screen.findByRole("alert");
    expect(audio.played()).toEqual(["fail"]);

    audio.advance(1);
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    fireEvent.change(input, { target: { files: [photoFile()] } });
    await vi.waitFor(() => expect(describePhoto).toHaveBeenCalledTimes(2));
    await act(async () => {});
    expect(audio.played()).toEqual(["fail", "fail"]);
  });

  it("plays fail when FixFinder can't reach the photo reader", async () => {
    vi.mocked(describePhoto).mockResolvedValue({ outcome: "unreachable" });
    stubGeolocation();
    const audio = unlocked();
    await renderAt("/");
    await takePhoto();
    await screen.findByRole("alert");
    expect(audio.played()).toEqual(["fail"]);
  });

  it("plays fail when the first lookup fails, and stays quiet outside Berkeley", async () => {
    vi.mocked(lookup).mockRejectedValueOnce(new Error("offline"));
    const geo = stubGeolocation();
    const audio = unlocked();
    await renderAt("/");
    await takePhoto();
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1));
    geo.allow();
    await screen.findByText("Couldn't finish the lookup");
    expect(audio.played()).toEqual(["fail"]);

    audio.advance(1);
    vi.mocked(lookup).mockResolvedValueOnce({ outsideBerkeley: true });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("Outside Berkeley");
    expect(audio.played()).toEqual(["fail"]);
  });

  it("plays fail once when a report stops on Home, and not when Home shows the notice again", async () => {
    const geo = stubGeolocation();
    const audio = unlocked();
    const router = await renderAt("/");
    await takePhoto();
    await vi.waitFor(() => expect(geo.getCurrentPosition).toHaveBeenCalled());
    geo.fail(3);
    expect(await screen.findByRole("alert")).toHaveTextContent(NOTICES.locationFailed);
    expect(router.state.location.pathname).toBe("/");
    expect(audio.played()).toEqual(["fail"]);
    audio.advance(1);
    await act(async () => {});
    expect(audio.played()).toEqual(["fail"]);
  });

  it("plays nothing with Sounds off", async () => {
    const audio = unlocked();
    setSoundsOn(false);
    await reachAnswer();
    expect(audio.played()).toEqual([]);
  });
});
