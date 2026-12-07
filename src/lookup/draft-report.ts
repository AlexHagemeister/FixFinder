// Writes the report text (issue #150), through the Worker's report drafter at /api/draft-report, from the photo and what
// FixFinder found: the description, the location as Result names it, the responsible party, and how the report goes out.
//
// Real or stand-in, like the photo reader and the lookup: the live app, branch previews, and `bun run dev:real-ai` use
// the real drafter, which spends the team's OpenRouter credit. `bun run dev` uses a stand-in that writes a sample draft
// from the same facts and spends nothing. `askDrafter` has no browser-only code, so scripts/try-draft.ts runs it under
// Bun; `draftReport` shrinks the photo first, as the lookup does.

import type { ChannelKind } from "../routing/berkeley-routing.ts";
import { shrinkPhoto } from "./shrink-photo.ts";

/** What the app sends to the drafter. */
export interface DraftRequest {
  /** The photo the report goes with, so the draft can say what it plainly shows. */
  photo: Blob;
  /** The description as Result shows it, like "Overflowing trash can". */
  description: string;
  /** The location as Result names it, like "In front of 2274 Shattuck Avenue", or null when it has no name. */
  location: string | null;
  /** The responsible party by its public name. */
  responsibleParty: string;
  /** How the report goes out. Only email and online portals take written report text. */
  channel: "email" | "form";
}

/** What drafting gave: report text, `sample` when it came from the stand-in. Null means FixFinder couldn't write one. */
export type Draft = { reportText: string; sample: boolean } | null;

// The same switch as the photo reader's (src/lookup/describe-photo.ts), written out here so a test that replaces that
// module still gets this one's switch.
export const USE_REAL_DRAFTER = import.meta.env.PROD || import.meta.env.VITE_REAL_PHOTO_READER === "1";

/** How long FixFinder waits for a draft before it shows its simple sentence. The Worker gives the model less than this. */
export const DRAFT_TIMEOUT_MS = 20_000;

/** How long the stand-in pretends to write, so Check the report shows its writing step. */
const STAND_IN_DELAY_MS = 1500;

/** Whether a report going out by `kind` gets a written draft: email and online portals, and never an emergency line. */
export function takesDraft(kind: ChannelKind, emergency: boolean): kind is "email" | "form" {
  return !emergency && (kind === "email" || kind === "form");
}

/** The stand-in's sample draft, built from the same facts the real drafter gets, so it reads true to the report. */
export function standInDraft(request: DraftRequest): string {
  const place = request.location;
  // A location that opens with its own preposition joins on without "at", as the simple sentence does.
  const where = !place ? "" : /^(In front of|Near) /.test(place) ? ` ${place[0]!.toLowerCase()}${place.slice(1)}` : ` at ${place}`;
  const body =
    `I'd like to report a problem: ${request.description.toLowerCase()}${where}. ` +
    "Could you please send someone to fix it? I have a photo of it if that helps.";
  return request.channel === "email" ? `Hello,\n\n${body}\n\nThank you.` : body;
}

/** Asks the Worker to write the report. Null when it can't be reached, refuses, runs out of time, or wrote nothing. */
export async function askDrafter(
  request: DraftRequest,
  { baseUrl = "", fetchImpl = fetch }: { baseUrl?: string; fetchImpl?: typeof fetch } = {},
): Promise<string | null> {
  try {
    const { photo, ...findings } = request;
    const form = new FormData();
    form.append("photo", photo, "photo");
    form.append("findings", JSON.stringify(findings));
    const response = await fetchImpl(`${baseUrl}/api/draft-report`, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(DRAFT_TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const answer = (await response.json()) as { outcome?: unknown; reportText?: unknown };
    if (answer.outcome === "drafted" && typeof answer.reportText === "string" && answer.reportText.trim()) {
      return answer.reportText.trim();
    }
    return null;
  } catch {
    return null;
  }
}

export async function draftReport(request: DraftRequest): Promise<Draft> {
  if (!USE_REAL_DRAFTER) {
    await new Promise((resolve) => setTimeout(resolve, STAND_IN_DELAY_MS));
    return { reportText: standInDraft(request), sample: true };
  }
  // The same shrunk photo the photo reader and the lookup get: 1024 px on its long side.
  const photo = await shrinkPhoto(request.photo);
  const reportText = await askDrafter({ ...request, photo });
  return reportText ? { reportText, sample: false } : null;
}
