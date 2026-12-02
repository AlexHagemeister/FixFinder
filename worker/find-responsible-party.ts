// The responsible-party lookup (issue #26): POST /api/find-responsible-party with the photo, its description, and the
// location detail, and the answer is who is responsible, as ids from the routing table only.
//
// The model gets the whole party table (each party's id, public name, what it handles, its channels, and its
// emergency lines) and the general routing decisions from docs/berkeley-test-cases.md. It never sees the test cases
// or the routes, so the test cases stay a fair check. It answers with a party id, the ids of that party's channels
// that fit, and an emergency flag. The route checks every id against the table before it answers (see
// src/routing/responsible-party.ts), and the app picks the channel. Nothing the model writes reaches the screen.
//
// Like the photo reader, the route is open to the internet and spends the team's OpenRouter credit, so it guards
// itself before it calls the model: a size cap on the request, a per-minute limit, and the shared daily spend cap.

import { generateText, Output, type LanguageModel } from "ai";
import { z } from "zod";
import { PARTIES, type ChannelKind, type Party } from "../src/routing/berkeley-routing.ts";
import { checkAnswer, NONE_FITS, type CheckedAnswer } from "../src/routing/responsible-party.ts";
import { DAILY_SPEND_CAP_USD, MAX_PHOTO_BYTES, READABLE_PHOTO_TYPES, spendTodayUsd, type DescribePhotoEnv } from "./describe-photo.ts";
import { openRouterModel } from "./model-calls.ts";
import { MODELS } from "./models.ts";

/** The photo reader's env: this route shares its rate limiter binding, under its own key, and its spend record. */
export type FindResponsiblePartyEnv = DescribePhotoEnv;

/** What the route answers with a 200: ids checked against the routing table. Every other status means unreachable. */
export type FindResponsiblePartyAnswer = CheckedAnswer;

export const OPERATION = "findResponsibleParty";

/** The photo plus a little text. Anything bigger is refused before it is read. */
export const MAX_REQUEST_BYTES = MAX_PHOTO_BYTES + 100_000;

/** The description is a short phrase (the app caps it at 60 characters). This leaves room and refuses an essay. */
export const MAX_DESCRIPTION_CHARS = 200;

/** The location detail as JSON: a position, a few address parts, a few landmarks. */
export const MAX_LOCATION_CHARS = 4_000;

/** How long the model gets to answer. It reads a photo and the whole party table, so it gets longer than the photo reader. */
export const MODEL_TIMEOUT_MS = 20_000;

/** The location detail the app sends (src/location/location-detail.ts), checked. */
const locationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracyMeters: z.number().nonnegative().nullable(),
  address: z.record(z.string().max(100), z.string().max(200)).nullable(),
  landmarks: z.array(z.string().max(200)).max(10),
});
export type LookupLocation = z.infer<typeof locationSchema>;

const KIND_WORDS: Record<ChannelKind, string> = {
  email: "email",
  form: "online form",
  app: "app",
  text: "text message",
  phone: "phone",
};

/** One party as the model reads it: id, public name, what it handles, its channels, and its emergency lines. */
function describeParty(party: Party): string {
  const lines = [`Party ${party.id}: ${party.name}`, `  Handles: ${party.handles}`];
  const channels = party.channels.filter((c) => !c.unverified && !c.emergencyLine);
  lines.push("  Channels:", ...channels.map((c) => `    - ${c.id} (${KIND_WORDS[c.kind]}): ${c.for}`));
  const emergencyLines = party.channels.filter((c) => c.emergencyLine && !c.unverified);
  if (emergencyLines.length > 0) lines.push("  Emergency lines:", ...emergencyLines.map((c) => `    - ${c.for}`));
  return lines.join("\n");
}

export const INSTRUCTIONS = `You work out who is responsible for fixing a problem in a public space in Berkeley, California, so FixFinder can send the user's report to the right place. You get a photo of the problem, a short description of it, where it is, and FixFinder's table of responsible parties below. You answer with ids from the table only.

How to decide:
- Pick the party that owns this problem at this location and takes public reports for it. Never pick a party that does not own the problem just because its channel looks easier.
- Who owns the ground matters as much as what is broken. Read each party's "Handles" text for where it works, and use the location's address parts, landmarks, and position to tell, for example, a state highway from a City street, the UC Berkeley campus from the city around it, or a BART station from the sidewalk outside.
- Look at the photo for details the description leaves out: a transit agency's or utility's markings, a campus building, a highway sign, what exactly is damaged.
- The City of Berkeley appears as several parties, one per division. When a division's "Handles" text covers the problem, pick that division, not 311. 311 takes the problems its forms name, and City problems no division covers.
- If the problem could be routine or an emergency, take the routine reading. Set emergency to true only for immediate danger: a crime in progress, a fire, a crash, someone hurt, downed power lines, a gas leak, a water main break.
- If no party in the table owns this problem here, or the photo and description do not show a problem in a public space, set partyId to "${NONE_FITS}".

Channels:
- channelIds lists the ids of the chosen party's channels whose description fits this problem. List every one that fits, and never a channel named for a different problem (a pothole form for graffiti, say). A general channel, for any request, fits any problem the party handles. FixFinder picks among the ones you list. Leave channelIds empty when partyId is "${NONE_FITS}".
- Emergency lines are not channels. FixFinder picks one itself when emergency is true.

The table of responsible parties:

${PARTIES.map(describeParty).join("\n\n")}`;

const answerSchema = z.object({
  partyId: z.string().describe(`The chosen party's id from the table, or "${NONE_FITS}" when no party fits.`),
  channelIds: z.array(z.string()).describe("The ids of the chosen party's channels that fit this problem."),
  emergency: z.boolean().describe("True only for immediate danger."),
});

/** The problem as the model reads it: the description and the location detail, in plain lines. */
export function describeProblem(description: string, location: LookupLocation): string {
  const accuracy = location.accuracyMeters === null ? "" : ` (accurate to about ${Math.round(location.accuracyMeters)} m)`;
  const address = location.address
    ? Object.entries(location.address)
        .map(([key, value]) => `${key}: ${value}`)
        .join("; ")
    : "unknown";
  return [
    `Description: ${description}`,
    `Position: ${location.latitude.toFixed(6)}, ${location.longitude.toFixed(6)}${accuracy}`,
    `Address parts: ${address}`,
    `Landmarks: ${location.landmarks.length > 0 ? location.landmarks.join("; ") : "none"}`,
  ].join("\n");
}

/** Asks `model` who is responsible. Throws when the model fails or runs out of time. */
export async function findResponsibleParty(
  model: LanguageModel,
  photo: Uint8Array,
  mediaType: string,
  description: string,
  location: LookupLocation,
): Promise<FindResponsiblePartyAnswer> {
  const { output } = await generateText({
    model,
    system: INSTRUCTIONS,
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: describeProblem(description, location) },
          { type: "file", data: photo, mediaType },
        ],
      },
    ],
    output: Output.object({ schema: answerSchema }),
    // A retry doubles the wait and the cost.
    maxRetries: 0,
    abortSignal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
  });
  return checkAnswer(output);
}

const refuse = (status: number, reason: string) => Response.json({ error: reason }, { status });

/** The request's parts, checked, or the response that refuses it. */
async function readRequest(
  request: Request,
): Promise<{ photo: Uint8Array; mediaType: string; description: string; location: LookupLocation } | Response> {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return refuse(400, "Send the photo, description, and location as a form.");
  }
  const photo = form.get("photo");
  const description = form.get("description");
  const location = form.get("location");
  if (!(photo instanceof File) || photo.size === 0) return refuse(400, "Send a photo.");
  if (photo.size > MAX_PHOTO_BYTES) return refuse(413, "That photo is too big.");
  // A photo with no type is taken as a JPEG, as the photo reader does.
  const mediaType = (photo.type || "image/jpeg").split(";")[0]!.trim().toLowerCase();
  if (!READABLE_PHOTO_TYPES.includes(mediaType)) return refuse(415, "Send a JPEG, PNG, WebP, or GIF photo.");
  if (typeof description !== "string" || !description.trim()) return refuse(400, "Send a description.");
  if (description.length > MAX_DESCRIPTION_CHARS) return refuse(413, "That description is too long.");
  if (typeof location !== "string" || location.length > MAX_LOCATION_CHARS) return refuse(400, "Send the location.");
  let parsed: LookupLocation;
  try {
    parsed = locationSchema.parse(JSON.parse(location));
  } catch {
    return refuse(400, "Send the location.");
  }
  return { photo: new Uint8Array(await photo.arrayBuffer()), mediaType, description: description.trim(), location: parsed };
}

export async function handleFindResponsibleParty(request: Request, env: FindResponsiblePartyEnv): Promise<Response> {
  if (!(request.headers.get("Content-Type") ?? "").toLowerCase().startsWith("multipart/form-data")) {
    return refuse(415, "Send the photo, description, and location as a form.");
  }
  const declared = Number(request.headers.get("Content-Length") ?? 0);
  if (declared > MAX_REQUEST_BYTES) return refuse(413, "That photo is too big.");

  // Its own key on the photo reader's limiter: its own count of 20 a minute, with no new binding to set up.
  const { success } = await env.DESCRIBE_PHOTO_LIMITER.limit({ key: OPERATION });
  if (!success) return refuse(429, "The lookup is busy. Try again in a minute.");
  // The daily cap counts every model call, so the photo reader and the lookup share one budget.
  if ((await spendTodayUsd(env.MODEL_CALLS_DB)) >= DAILY_SPEND_CAP_USD) {
    return refuse(503, "The lookup has reached today's spending cap.");
  }

  const parts = await readRequest(request);
  if (parts instanceof Response) return parts;

  try {
    const { id, settings } = MODELS.findResponsibleParty;
    const model = openRouterModel(env, OPERATION, id, settings);
    const answer = await findResponsibleParty(model, parts.photo, parts.mediaType, parts.description, parts.location);
    return Response.json(answer satisfies FindResponsiblePartyAnswer);
  } catch (error) {
    console.error("FixFinder's responsible-party lookup failed", error);
    return refuse(502, "The lookup did not answer.");
  }
}
