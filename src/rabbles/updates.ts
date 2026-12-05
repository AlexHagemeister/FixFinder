import type { ReportStatusName } from "../ui/index.ts";
import streetSignFixedPhoto from "../ui/parts/street-sign-fixed.webp";

export type ProblemUpdateKind = "still-there" | "gone" | "note" | "fixed";

export interface ProblemUpdate {
  id: string;
  kind: ProblemUpdateKind;
  updatedAt: string;
  /** Who saw it. Only the samples have one: problem updates carry no author (issue #74). */
  author?: string;
  text?: string;
  sample?: boolean;
  /** A photo taken after the fix. Only sample updates have one for now; a fixed report shows it beside the first photo. */
  photo?: string;
}

function sample(id: string, kind: ProblemUpdateKind, updatedAt: string, author: string, text: string): ProblemUpdate {
  return { id, kind, updatedAt, author, text, sample: true };
}

export const SAMPLE_UPDATES: Record<string, ProblemUpdate[]> = {
  "shattuck-pothole": [sample("pothole-1", "still-there", "2026-11-16T20:00:00Z", "Aisha B.", "The pothole still fills with water after rain.")],
  "hearst-street-sign": [{ ...sample("sign-1", "fixed", "2026-11-06T20:00:00Z", "Lena O.", "The street sign is back on its post."), photo: streetSignFixedPhoto }],
  "university-bus-shelter": [sample("shelter-1", "still-there", "2026-12-01T20:00:00Z", "Daniel K.", "Broken glass is still on the bench.")],
  "telegraph-streetlight": [sample("light-1", "still-there", "2026-11-20T20:00:00Z", "Marcus T.", "The streetlight was out again last night.")],
  "shattuck-rose-pothole": [sample("rose-1", "still-there", "2026-12-01T20:00:00Z", "Tom H.", "Someone put a cone beside the pothole.")],
  "vine-sidewalk": [sample("vine-1", "still-there", "2026-11-26T20:00:00Z", "Sam P.", "The raised slab is still hard to see at night.")],
  "milvia-graffiti": [
    sample("graffiti-2", "still-there", "2026-11-21T20:00:00Z", "Maya R.", "The tags are still visible on the wall beside the stop."),
    sample("graffiti-1", "note", "2026-11-15T20:00:00Z", "Daniel K.", "Someone washed part of the wall."),
  ],
};

export function formatDate(value: string) {
  return new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function updateText(update: ProblemUpdate) {
  if (update.text) return update.text;
  if (update.kind === "still-there") return "Still there";
  if (update.kind === "gone") return "It’s gone";
  return update.kind === "fixed" ? "Reported fixed" : "";
}

export function updateStages(history: ProblemUpdate[]) {
  const update = history.find((entry) => entry.kind !== "fixed");
  const latest = history[0];
  return { update, fixed: latest?.kind === "fixed" ? latest : undefined };
}

/** Fixed while the newest update reports it fixed, Submitted otherwise (GLOSSARY.md, Report status). */
export function reportStatus(history: ProblemUpdate[]): ReportStatusName {
  return updateStages(history).fixed ? "Fixed" : "Submitted";
}

/** The after photo to show beside the first one, while the newest update reports the problem fixed with a photo. */
export function afterPhoto(history: ProblemUpdate[]): string | undefined {
  return updateStages(history).fixed?.photo;
}
