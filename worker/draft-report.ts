// The report drafter (issue #150): POST /api/draft-report with what FixFinder found (the description, the location as
// Result names it, the responsible party, and how the report goes out), and the answer is the report text, or word
// that FixFinder could not write one. The app then shows its simple sentence instead.
//
// The model gets text only, no photo: everything it may say is in what FixFinder already found, and the draft must claim
// nothing more (no made-up sizes, dates, or hazards). Its answer is checked before it reaches the screen: a draft with a
// placeholder, a subject line, a sign-off name, an "attached" claim, or the location reworded is refused, and the app
// falls back.
//
// Like the other AI steps, the route is open to the internet and spends the team's OpenRouter credit, so it guards
// itself before it calls the model: a size cap on the request, a per-minute limit, and the shared daily spend cap.

import { generateText, Output, type LanguageModel } from "ai";
import { z } from "zod";
import { DAILY_SPEND_CAP_USD, spendTodayUsd, type DescribePhotoEnv } from "./describe-photo.ts";
import { openRouterModel } from "./model-calls.ts";
import { MODELS } from "./models.ts";

/** The photo reader's env: this route shares its rate limiter binding, under its own key, and its spend record. */
export type DraftReportEnv = DescribePhotoEnv;

/** What the route answers with a 200. Every other status means the drafter could not be reached. */
export type DraftReportAnswer = { outcome: "drafted"; reportText: string } | { outcome: "unwritten" };

export const OPERATION = "draftReport";

/** The reporting channels that take written report text. Phone, text, app, and emergency lines get no draft. */
export const DRAFTED_CHANNELS = ["email", "form"] as const;
export type DraftedChannel = (typeof DRAFTED_CHANNELS)[number];

/** A few short fields of text. Anything bigger is refused before it is read. */
export const MAX_REQUEST_BYTES = 4_000;

/** How long the model gets to answer. The app gives up a little after this and shows its simple sentence. */
export const MODEL_TIMEOUT_MS = 12_000;

/**
 * The longest draft FixFinder shows. A few short sentences fit well under it, and it keeps an email's `mailto:` link
 * short enough for phones' mail apps.
 */
export const MAX_REPORT_CHARS = 700;
const MIN_REPORT_CHARS = 30;

const requestSchema = z.object({
  description: z.string().trim().min(1).max(200),
  location: z.string().trim().min(1).max(300).nullable(),
  responsibleParty: z.string().trim().min(1).max(200),
  channel: z.enum(DRAFTED_CHANNELS),
});
export type DraftReportRequest = z.infer<typeof requestSchema>;

export const INSTRUCTIONS = `You write the text of a short report that a member of the public sends to the party responsible for fixing a problem in a public space in Berkeley, California. FixFinder has already worked out what the problem is, where it is, and who is responsible. The user checks and edits your text before sending it.

- Write in the first person, as the user, in plain, polite, everyday words. Three or four short sentences.
- Say what the problem is and exactly where it is, then ask the party to fix it.
- Write the location exactly as you are given it, word for word, so the party can find the problem.
- Use only the facts you are given. Never add sizes, dates, how long it has been there, causes, injuries, or hazards that you were not told about.
- You may say the user has a photo of the problem. Never say a photo is attached or included.
- For an email: start with "Hello," on its own line and end with "Thank you." Add no sign-off, name, or contact details.
- For an online form: no greeting and no sign-off, just the report.
- No subject line, no headings, no lists, no placeholders like [Your Name], and no markdown.
- If you cannot write the report from what you are given, set written to false and leave reportText empty.`;

const answerSchema = z.object({
  written: z.boolean().describe("True when you wrote the report."),
  reportText: z.string().describe("The report text, or empty when written is false."),
});

/** What the model reads: the facts FixFinder found, in plain lines. */
export function describeFindings(request: DraftReportRequest): string {
  return [
    `Problem: ${request.description}`,
    `Location: ${request.location ?? "unknown (do not guess one)"}`,
    `Responsible party: ${request.responsibleParty}`,
    `Sent as: ${request.channel === "email" ? "an email" : "text pasted into the party's online form"}`,
  ].join("\n");
}

// A placeholder, a markdown mark, a subject or heading line, or a claim that a photo is attached or included.
const PLACEHOLDER = /[[\]{}<>]|\b(your name|your (phone|email|address)|insert)\b/i;
const MARKDOWN = /(^|\n)\s*(#|[-*•]\s|\d+\.\s)|\*\*|__/;
const SUBJECT_LINE = /(^|\n)\s*(subject|re|title)\s*:/i;
const ATTACHED = /\battach|\b(photo|picture|image)s? (is |are )?(included|enclosed|below|above)\b|\bincluded (a |the )?(photo|picture|image)/i;
// The model talking about itself or the task instead of writing the report.
const SELF_TALK = /\b(as an ai|language model|i can(not|'t) (write|help)|here is|here's (the|a|your) (report|draft))\b/i;
// A closing line that would carry a name: "Sincerely,", "Best regards,", "Thanks,". "Thank you." is the one allowed close.
const SIGN_OFF = /(^|\n)\s*(sincerely|regards|best regards|kind regards|best|cheers|thanks|respectfully|warmly)\s*,?\s*(\n.*)?$/i;

/**
 * The draft to show, tidied, or null when the model's text is not a report FixFinder can show: too short or long, a
 * placeholder, markdown, a subject line, a sign-off, a photo it claims is attached, the model talking about itself, or
 * (when FixFinder knows the location) the location not written word for word.
 */
export function cleanReport(text: string, location: string | null): string | null {
  const cleaned = text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .replace(/^["“]+|["”]+$/g, "")
    .trim();
  if (cleaned.length < MIN_REPORT_CHARS || cleaned.length > MAX_REPORT_CHARS) return null;
  if ([PLACEHOLDER, MARKDOWN, SUBJECT_LINE, ATTACHED, SELF_TALK, SIGN_OFF].some((pattern) => pattern.test(cleaned))) {
    return null;
  }
  if (location && !cleaned.toLowerCase().includes(location.toLowerCase())) return null;
  return cleaned;
}

/** Asks `model` to write the report. Throws when the model fails or runs out of time. */
export async function draftReport(model: LanguageModel, request: DraftReportRequest): Promise<DraftReportAnswer> {
  const { output } = await generateText({
    model,
    system: INSTRUCTIONS,
    messages: [{ role: "user", content: [{ type: "text", text: describeFindings(request) }] }],
    output: Output.object({ schema: answerSchema }),
    // A retry doubles the wait and the cost. The app shows its simple sentence instead.
    maxRetries: 0,
    abortSignal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
  });
  const reportText = output.written ? cleanReport(output.reportText, request.location) : null;
  return reportText ? { outcome: "drafted", reportText } : { outcome: "unwritten" };
}

const refuse = (status: number, reason: string) => Response.json({ error: reason }, { status });

export async function handleDraftReport(request: Request, env: DraftReportEnv): Promise<Response> {
  if (!(request.headers.get("Content-Type") ?? "").toLowerCase().startsWith("application/json")) {
    return refuse(415, "Send what FixFinder found as JSON.");
  }
  const declared = Number(request.headers.get("Content-Length") ?? 0);
  if (declared > MAX_REQUEST_BYTES) return refuse(413, "That request is too big.");

  // Its own key on the photo reader's limiter: its own count of 20 a minute, with no new binding to set up.
  const { success } = await env.DESCRIBE_PHOTO_LIMITER.limit({ key: OPERATION });
  if (!success) return refuse(429, "The drafter is busy. Try again in a minute.");
  // The daily cap counts every model call, so all of FixFinder's AI steps share one budget.
  if ((await spendTodayUsd(env.MODEL_CALLS_DB)) >= DAILY_SPEND_CAP_USD) {
    return refuse(503, "The drafter has reached today's spending cap.");
  }

  const body = await request.text();
  if (body.length > MAX_REQUEST_BYTES) return refuse(413, "That request is too big.");
  let parsed: DraftReportRequest;
  try {
    parsed = requestSchema.parse(JSON.parse(body));
  } catch {
    return refuse(400, "Send the description, location, responsible party, and channel.");
  }

  try {
    const { id, settings } = MODELS.draftReport;
    const model = openRouterModel(env, OPERATION, id, settings);
    return Response.json((await draftReport(model, parsed)) satisfies DraftReportAnswer);
  } catch (error) {
    console.error("FixFinder's report drafter failed", error);
    return refuse(502, "The drafter did not answer.");
  }
}
