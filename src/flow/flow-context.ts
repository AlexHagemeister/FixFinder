import { createContext, useContext } from "react";
import type { FoundLocation } from "../location/location-detail.ts";
import type { LookupResponse } from "../lookup/lookup.ts";

/** The three steps Result fills in, in order: one row each for the description, the location, and the responsible party. */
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

/**
 * Builds the initial fill-in-the-blanks report text from the current description and location. Pass
 * `photoAttached: false` when FixFinder can't attach the photo itself (email, or an online portal's form), so the
 * text doesn't claim an attachment the user may forget to add.
 */
export function buildDefaultReportText(
  description: string,
  location: FoundLocation | null,
  { photoAttached = true }: { photoAttached?: boolean } = {},
): string {
  const place = location?.location ?? "the reported location";
  // A location that opens with its own preposition ("In front of 2274 Shattuck Avenue", "Near Shattuck Avenue") joins
  // on without "at", so the sentence doesn't read "at In front of".
  const where = /^(In front of|Near) /.test(place) ? `${place[0].toLowerCase()}${place.slice(1)}` : `at ${place}`;
  return photoAttached ? `${description} ${where}. Photo attached.` : `${description} ${where}.`;
}

/**
 * Where FixFinder's AI draft of the report text stands (issue #150). `key` names the description, location, and
 * answer it was written for, so a draft for an earlier answer is never shown for a later one. Unset when the report
 * gets no draft: no answer yet, or a reporting channel that takes no written text.
 */
export type ReportDraft =
  | { status: "writing"; key: string }
  | { status: "done"; key: string; reportText: string; sample: boolean }
  | { status: "failed"; key: string };

/**
 * The report text Check the report shows and sends: the user's own edit first, then FixFinder's AI draft once it is
 * in, then the simple sentence. A draft never replaces text the user has edited.
 */
export function resolveReportText(
  reportText: string | null,
  draft: ReportDraft | undefined,
  description: string,
  location: FoundLocation | null,
  options: { photoAttached?: boolean } = {},
): string {
  if (reportText !== null) return reportText;
  if (draft?.status === "done") return draft.reportText;
  return buildDefaultReportText(description, location, options);
}

/** The description FixFinder suggests from the photo, like "Overflowing trash can". */
export interface PhotoDescription {
  text: string;
  /** True when it came from the stand-in (`bun run dev`), not from reading this photo. Result says so. */
  sample: boolean;
  /** True when the user typed it on Describe it yourself, so Result does not mark it as FixFinder's sample output. */
  byUser?: boolean;
  /** True when the user changed FixFinder's suggestion on Result, so Result marks it as their edit. */
  edited?: boolean;
}

export interface RabbleReport {
  rabbleId: string;
  reportId: string;
  location: FoundLocation;
  description: string;
  usesRabblePhoto?: boolean;
}

export interface FlowState {
  rabbleReport?: RabbleReport;
  /**
   * The photo for the report in progress, held in memory. `url` is an object URL for showing it. While the Location
   * needed screen is open, a copy is also saved on the phone (see saved-photo.ts) so a reload can pick the report up.
   */
  photo: { file: File; url: string } | null;
  steps: Record<StepId, StepStatus>;
  /** What the location step found: the location to show, and the location detail for the lookup. */
  location: FoundLocation | null;
  /** The location the user confirmed on the map. Once the lookup has started, picking one looks the party up again there. */
  correctedLocation?: FoundLocation;
    /** What the photo step found, or what the user typed in Describe it yourself. */
  description: PhotoDescription | null;
  /** The user-edited report text on Check the report, or null until the user edits it. */
  reportText: string | null;
  /** FixFinder's AI draft of the report text, written once the lookup answers. See `resolveReportText`. */
  draft?: ReportDraft;
  /** Set when the photo step did not work. Result then offers next steps instead of carrying on. */
  photoProblem: PhotoProblem | null;
  result: LookupResponse | null;
  /**
   * Where the lookup again stands after the user edits the description once there is an answer: running, failed, or
   * answered that the location is outside Berkeley. Unset when there is none. A failed or outside answer keeps the
   * previous result. The first lookup shows in `steps.responsibleParty` instead.
   */
  recheck?: "running" | "failed" | "outsideBerkeley";
  /** True when the first lookup found the location is outside Berkeley. The Responsible party row says so. */
  outsideBerkeley?: boolean;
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
  /** Opens Result with a photo and optionally the problem and location from a rabble. */
  startReport: (file: File, rabbleReport?: RabbleReport) => void;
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
   * Updates the description from Result. Before the lookup starts it only changes the text the lookup will use. Once it
   * has started, it also looks up the responsible party again with it, the same photo, and the location the report uses now.
   * Empty or unchanged text leaves it as it was and looks nothing up.
   */
  editDescription: (text: string) => void;
  /** Try again on Result, after a lookup failed: looks up the responsible party again with what Result shows. */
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
