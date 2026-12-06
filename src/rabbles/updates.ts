import { isResolved, isSettled, type ProblemUpdateKind } from "../data/types.ts";

export type { ProblemUpdateKind };

export interface ProblemUpdate {
  id: string;
  kind: ProblemUpdateKind;
  updatedAt: string;
  /** Problem updates carry no author (issue #74): what was seen and the date. */
  text?: string;
  /** A photo taken after the fix. Only seeded updates have one for now; a resolved one shows beside the first photo. */
  photo?: string;
}

export function formatDate(value: string) {
  return new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function updateText(update: ProblemUpdate) {
  if (update.text) return update.text;
  if (update.kind === "still-there") return "Still there";
  return isResolved(update) ? "Reported resolved" : "";
}

/** The after photo to show beside the first one, while the problem is settled by a Resolved update with a photo. */
export function afterPhoto(history: ProblemUpdate[]): string | undefined {
  return isSettled(history[0]) ? history[0].photo : undefined;
}
