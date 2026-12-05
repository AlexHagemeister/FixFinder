export type ProblemUpdateKind = "still-there" | "gone" | "note" | "fixed";

export interface ProblemUpdate {
  id: string;
  kind: ProblemUpdateKind;
  updatedAt: string;
  /** Problem updates carry no author (issue #74): what was seen and the date. */
  text?: string;
  /** A photo taken after the fix. Only seeded updates have one for now; a fixed report shows it beside the first photo. */
  photo?: string;
}

export function formatDate(value: string) {
  return new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function updateText(update: ProblemUpdate) {
  if (update.text) return update.text;
  if (update.kind === "still-there") return "Still there";
  if (update.kind === "gone") return "It’s gone";
  return update.kind === "fixed" ? "Reported fixed" : "";
}

/** Report status is Reported fixed while the newest problem update is marked fixed (GLOSSARY.md, Report status). */
export function reportedFixed(history: ProblemUpdate[]): boolean {
  return history[0]?.kind === "fixed";
}

/** The after photo to show beside the first one, while the newest update reports the problem fixed with a photo. */
export function afterPhoto(history: ProblemUpdate[]): string | undefined {
  return reportedFixed(history) ? history[0].photo : undefined;
}
