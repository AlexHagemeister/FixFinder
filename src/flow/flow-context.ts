import { createContext, useContext } from "react";
import type { FoundLocation } from "../location/location-detail.ts";
import type { LookupResponse } from "../lookup/lookup.ts";

/** The three steps the Working screen shows, in order. */
export type StepId = "photo" | "location" | "responsibleParty";
export const STEP_ORDER: readonly StepId[] = ["photo", "location", "responsibleParty"];

export type StepStatus = "waiting" | "current" | "done" | "failed";

/** Why the photo step did not work: the photo reader could not tell what the problem is, or could not be reached. */
export type PhotoProblem = "unclear" | "unreachable";

/** The longest description the user can type. The photo reader's own descriptions stay under this too. */
export const MAX_DESCRIPTION_CHARS = 60;

/** Collapses internal whitespace and trims ends so blank or spaced-out edits compare cleanly. */
export function normalizeDescription(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** Builds the initial fill-in-the-blanks report text from the current description and location. */
export function buildDefaultReportText(description: string, location: FoundLocation | null): string {
  const place = location?.location ?? "the reported location";
  return `${description} at ${place}. Photo attached.`;
}

/** The description FixFinder suggests from the photo, like "Overflowing trash can". */
export interface PhotoDescription {
  text: string;
  /** True when it came from the stand-in (`bun run dev`), not from reading this photo. Result says so. */
  sample: boolean;
  /** True when the user typed it on Describe it yourself, so Working does not credit FixFinder with it. */
  byUser?: boolean;
  /** True when the user changed FixFinder's suggestion, on Working's check or on Result, so Result marks it as their edit. */
  edited?: boolean;
  /**
   * True once the user has checked the description on Working. The lookup waits for that check, so a misread photo
   * does not send the report to the wrong place. A description typed on Describe it yourself needs no check.
   */
  confirmed?: boolean;
}

/** True when Working should ask the user to check the description before the lookup runs. */
export function needsCheck(description: PhotoDescription): boolean {
  return !description.byUser && !description.confirmed;
}

export interface FlowState {
  /**
   * The photo for the report in progress, held in memory. `url` is an object URL for showing it. While the Location
   * needed screen is open, a copy is also saved on the phone (see saved-photo.ts) so a reload can pick the report up.
   */
  photo: { file: File; url: string } | null;
  steps: Record<StepId, StepStatus>;
  /** What the location step found: the location to show, and the location detail for the lookup. */
  location: FoundLocation | null;
  /** The location the user confirmed on the map. The original location remains associated with the lookup. */
  correctedLocation?: FoundLocation;
    /** What the photo step found, or what the user typed in Describe it yourself. */
  description: PhotoDescription | null;
  /** The user-edited report text on Check the report, or null until the user edits it. */
  reportText: string | null;
  /** Set when the photo step did not work. Working then offers next steps instead of carrying on. */
  photoProblem: PhotoProblem | null;
  result: LookupResponse | null;
  /** The location `result` was looked up with: the one the location step found, or Change location's pick after a lookup again. */
  lookupLocation?: FoundLocation;
  /**
   * Where the lookup again stands after the user edits the description on Result: running, failed, or answered that
   * the location is outside Berkeley. Unset when there is none. A failed or outside answer keeps the previous result.
   */
  recheck?: "running" | "failed" | "outsideBerkeley";
  /** A short message for Home when a run stopped early, such as when the location could not be found. */
  notice: string | null;
  /**
   * Set when the user denied location, which opens the Location needed screen. `phoneWillNotAsk` is true when the
   * phone likely will not show its prompt again, so the screen lists the steps for turning location on in Settings.
   * `stillOff` is true when the denial answered an Ask again, so the screen says location is still off.
   */
  locationNeeded: { phoneWillNotAsk: boolean; stillOff: boolean } | null;
}

export interface FlowActions {
  /** Starts a report from a photo the user just took. Opens the Working screen and runs the steps. */
  startReport: (file: File) => void;
  /**
   * Asks for location again after a denial. The report in progress carries on from the location step, same photo.
   * It saves the photo and reloads the page, since Safari keeps a denial for the life of the page.
   */
  askAgain: () => void;
  setCorrectedLocation: (location: FoundLocation) => void;
  /** Try again: reads the same photo again, after FixFinder could not reach the photo reader. */
  retryPhoto: () => void;
  /** Describe it yourself: carries on with the description the user typed, with the same photo. */
  describeItYourself: (text: string) => void;
  /**
   * Confirms the description on Working's check, with any change the user made, and lets the lookup start with it.
   * Empty text does nothing.
   */
  confirmDescription: (text: string) => void;
  /**
   * Updates the description from Result and looks up the responsible party again with it, the same photo, and the
   * location the report uses now. Empty or unchanged text leaves it as it was and looks nothing up.
   */
  editDescription: (text: string) => void;
  /** Try again on Result, after a lookup again failed: looks up the responsible party again with what Result shows. */
  tryLookupAgain: () => void;
  /** Saves the user's edited report text on Check the report. */
  setReportText: (text: string) => void;
}

export type FlowValue = FlowState & FlowActions;

export const FlowContext = createContext<FlowValue | null>(null);

export function useReportFlow(): FlowValue {
  const value = useContext(FlowContext);
  if (!value) throw new Error("useReportFlow must be used inside ReportFlow (see src/routes.tsx).");
  return value;
}
