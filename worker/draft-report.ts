// The report drafter (issue #150): POST /api/draft-report with the photo and what FixFinder found (the description, the
// location as Result names it, the responsible party, and how the report goes out), and the answer is the report text,
// or word that FixFinder could not write one. The app then shows its simple sentence instead.
//
// The draft makes the user's case: what they saw, why a problem like it matters to the people who live with it (it is
// unpleasant, makes the place look uncared for, keeps people from getting around), and a sincere ask to fix it. The model gets the same shrunk photo as the other steps, for at most one detail that helps
// someone find the problem, and invents nothing: no incidents, injuries, dates, or how long it has been there.
// Its answer is checked before it reaches the screen: a draft with a placeholder, a subject line, a sign-off name, an
// "attached" claim, or the location reworded is refused, and the app falls back.
//
// Like the other AI steps, the route is open to the internet and spends the team's OpenRouter credit, so it guards
// itself before it calls the model: a size cap on the request, a per-minute limit, and the shared daily spend cap.

import { generateText, Output, type LanguageModel } from "ai";
import { z } from "zod";
import { DAILY_SPEND_CAP_USD, MAX_PHOTO_BYTES, READABLE_PHOTO_TYPES, spendTodayUsd, type DescribePhotoEnv } from "./describe-photo.ts";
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

/** The photo plus a few short fields of text. Anything bigger is refused before it is read. */
export const MAX_REQUEST_BYTES = MAX_PHOTO_BYTES + 10_000;

/** How long the model gets to answer. It reads a photo, so it gets as long as the photo reader. */
export const MODEL_TIMEOUT_MS = 15_000;

/**
 * The longest draft FixFinder shows. A few short sentences fit well under it, and it keeps an email's `mailto:` link
 * short enough for phones' mail apps.
 */
export const MAX_REPORT_CHARS = 1_000;
const MIN_REPORT_CHARS = 30;

const requestSchema = z.object({
  description: z.string().trim().min(1).max(200),
  location: z.string().trim().min(1).max(300).nullable(),
  responsibleParty: z.string().trim().min(1).max(200),
  channel: z.enum(DRAFTED_CHANNELS),
});
export type DraftReportRequest = z.infer<typeof requestSchema>;

export const INSTRUCTIONS = `You write the text of a report that a member of the public sends to the party responsible for fixing a problem in a public space in Berkeley, California. FixFinder has already worked out what the problem is, where it is, and who is responsible, and you get the user's photo of it. The user checks and edits your text before sending it.

The report makes the user's case, warmly and briefly, the way a neighbor who cares about this place would: here is what I saw, here is why it matters to us, and I would really appreciate you fixing it.

- Write in the first person, as the user, in plain, polite, everyday words, addressed to the party as "you". One short paragraph of four or five sentences.
- First, what the problem is and exactly where it is. Write the location exactly as you are given it, word for word, so the party can find it.
- Add at most one short detail from the photo, and only if it helps someone find or size up the problem. Describe the scene directly; never write "the photo shows". Leave out passing things like cars, people, or weather.
- Then, in a sentence or two, say why it matters: the human stakes, not a description of the scene. Reach for the reasons a person actually cares about a problem like this, and pick the one or two that fit it best: it is unpleasant or unhealthy to live next to; it makes the neighborhood look neglected and uncared for; people take pride in their streets and want a city that feels looked after; it keeps people (older neighbors, parents with strollers, people in wheelchairs, kids on the way to school) from getting around safely and with dignity; it hurts nearby businesses or the creek and its wildlife; left alone, it gets worse and invites more of the same. Say it with feeling, in the user's own voice. A sentence that only restates the problem ("this leaves litter on the sidewalk") is not a reason.
- The reasons and people listed above show the spirit, not words to copy. Put the feeling in your own fresh words each time, so no two reports read like a template.
- These reasons speak to what a problem like this means, never to events. Never invent an incident, an injury, a complaint, a date, how long it has been there, or anything else you were not told.
- End with the ask: sincerely ask for it to be fixed, and in the same breath offer the photo, for example that the user has one if it would help. Vary the wording; don't always end on "I'd really appreciate it". Mention the photo only there, never earlier in the paragraph, and never say it is attached or included.
- For an email: start with "Hello," then a blank line, and end with a blank line and "Thank you." Add no sign-off, name, or contact details.
- For an online form: no greeting and no sign-off, just the report.
- No subject line, no headings, no lists, no placeholders like [Your Name], and no markdown.
- If the photo does not clearly show the problem, write from the description and location alone.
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
// "Attached" counts only near a photo word, so "a sign attached to the pole" is fine.
const ATTACHED = /\b(attach(ed|ing)?|enclos(ed|ing))\b[^.!?\n]{0,30}\b(photo|picture|image)s?\b|\b(photo|picture|image)s?\b[^.!?\n]{0,20}\b(attached|enclosed)\b|\b(the|my|this) (photo|picture|image) (i have |i took )?shows\b|\b(photo|picture|image)s? (is |are )?(included|enclosed|below|above)\b|\bincluded (a |the )?(photo|picture|image)/i;
// The model talking about itself or the task instead of writing the report. A report may say "here is why this
// matters" or "I can't help but worry", so only an opening line that introduces the draft counts.
const SELF_TALK = /\b(as an ai|language model|i can(not|['’]t) (write|help with|help you)\b)|^(here is|here['’]s)\b[^\n]*:|\bhere['’]?s? (is )?(the|a|your) (report|draft)\b/i;
// A closing that would carry a name: "Sincerely,", "Best wishes,", "Thank you,\nA concerned neighbor", or a closing
// word alone on the last line. "Thank you." is the one allowed close.
const SIGN_OFF = /(^|\n)\s*(sincerely|regards|best regards|kind regards|best wishes|best|cheers|thanks|respectfully|warmly)\s*,?\s*(\n.*)?$|\n[^\n.!?]{1,40},[ \t]*(\n[^\n]*)?$/i;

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
    .trim()
    // An email's greeting and closing each stand apart with a blank line, as the instructions ask, even when the model
    // leaves one out.
    .replace(/^(Hello,)\n(?!\n)/, "$1\n\n")
    // The location is written word for word, so one that opens with its own preposition ("In front of 1300 Shattuck
    // Avenue") keeps its capital mid-sentence. It reads as a typo, so it gets a small letter there.
    .replace(/([^.!?\n]) (In front of|Near) /g, (_match, before: string, opening: string) => `${before} ${opening.toLowerCase()} `)
    .replace(/([^\n])\n(Thank you\.)$/, "$1\n\n$2");
  if (cleaned.length < MIN_REPORT_CHARS || cleaned.length > MAX_REPORT_CHARS) return null;
  if ([PLACEHOLDER, MARKDOWN, SUBJECT_LINE, ATTACHED, SELF_TALK, SIGN_OFF].some((pattern) => pattern.test(cleaned))) {
    return null;
  }
  if (location && !cleaned.toLowerCase().includes(location.toLowerCase())) return null;
  return cleaned;
}

/** Asks `model` to write the report. Throws when the model fails or runs out of time. */
export async function draftReport(
  model: LanguageModel,
  photo: Uint8Array,
  mediaType: string,
  request: DraftReportRequest,
): Promise<DraftReportAnswer> {
  const { output } = await generateText({
    model,
    system: INSTRUCTIONS,
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: describeFindings(request) },
          { type: "file", data: photo, mediaType },
        ],
      },
    ],
    output: Output.object({ schema: answerSchema }),
    // A retry doubles the wait and the cost. The app shows its simple sentence instead.
    maxRetries: 0,
    abortSignal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
  });
  const reportText = output.written ? cleanReport(output.reportText, request.location) : null;
  return reportText ? { outcome: "drafted", reportText } : { outcome: "unwritten" };
}

const refuse = (status: number, reason: string) => Response.json({ error: reason }, { status });

/** The request's parts, checked, or the response that refuses it. */
async function readRequest(
  request: Request,
): Promise<{ photo: Uint8Array; mediaType: string; findings: DraftReportRequest } | Response> {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return refuse(400, "Send the photo and what FixFinder found as a form.");
  }
  const photo = form.get("photo");
  if (!(photo instanceof File) || photo.size === 0) return refuse(400, "Send a photo.");
  if (photo.size > MAX_PHOTO_BYTES) return refuse(413, "That photo is too big.");
  // A photo with no type is taken as a JPEG, as the photo reader does.
  const mediaType = (photo.type || "image/jpeg").split(";")[0]!.trim().toLowerCase();
  if (!READABLE_PHOTO_TYPES.includes(mediaType)) return refuse(415, "Send a JPEG, PNG, WebP, or GIF photo.");
  const findings = form.get("findings");
  if (typeof findings !== "string" || findings.length > 2_000) {
    return refuse(400, "Send the description, location, responsible party, and channel.");
  }
  let parsed: DraftReportRequest;
  try {
    parsed = requestSchema.parse(JSON.parse(findings));
  } catch {
    return refuse(400, "Send the description, location, responsible party, and channel.");
  }
  return { photo: new Uint8Array(await photo.arrayBuffer()), mediaType, findings: parsed };
}

export async function handleDraftReport(request: Request, env: DraftReportEnv): Promise<Response> {
  if (!(request.headers.get("Content-Type") ?? "").toLowerCase().startsWith("multipart/form-data")) {
    return refuse(415, "Send the photo and what FixFinder found as a form.");
  }
  const declared = Number(request.headers.get("Content-Length") ?? 0);
  if (declared > MAX_REQUEST_BYTES) return refuse(413, "That photo is too big.");

  // Its own key on the photo reader's limiter: its own count of 20 a minute, with no new binding to set up.
  const { success } = await env.DESCRIBE_PHOTO_LIMITER.limit({ key: OPERATION });
  if (!success) return refuse(429, "The drafter is busy. Try again in a minute.");
  // The daily cap counts every model call, so all of FixFinder's AI steps share one budget.
  if ((await spendTodayUsd(env.MODEL_CALLS_DB)) >= DAILY_SPEND_CAP_USD) {
    return refuse(503, "The drafter has reached today's spending cap.");
  }

  const parts = await readRequest(request);
  if (parts instanceof Response) return parts;

  try {
    const { id, settings } = MODELS.draftReport;
    const model = openRouterModel(env, OPERATION, id, settings);
    const answer = await draftReport(model, parts.photo, parts.mediaType, parts.findings);
    return Response.json(answer satisfies DraftReportAnswer);
  } catch (error) {
    console.error("FixFinder's report drafter failed", error);
    return refuse(502, "The drafter did not answer.");
  }
}
