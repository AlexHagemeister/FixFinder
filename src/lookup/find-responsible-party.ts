// The real lookup (issue #26): checks the location is in Berkeley, asks the Worker's /api/find-responsible-party who is
// responsible, and turns its answer (ids only) into the party, source, and reporting channel Result shows.
//
// No browser-only code and no build flags here, so scripts/try-lookup.ts runs this same path under Bun against a
// branch preview. lookup.ts decides between this and the stand-in, and shrinks the photo first.

import type { LocationDetail } from "../location/location-detail.ts";
import { PARTIES, type Party } from "../routing/berkeley-routing.ts";
import {
  checkAnswer,
  chooseResponsibleParty,
  NONE_FITS,
  type CheckedAnswer,
  type ResponsiblePartyChoice,
} from "../routing/responsible-party.ts";
import type { LookupRequest, LookupResponse, OutsideBerkeley } from "./lookup.ts";

/** How long FixFinder waits for the lookup. The Worker gives the model a little less than this. */
export const LOOKUP_TIMEOUT_MS = 25_000;

/**
 * Whether the location detail's address parts put the problem in Berkeley: true when the city is Berkeley, false when
 * they name another city (or a state other than California), and null when they don't say (no address, or no city,
 * as in some unincorporated land). Null carries on to the lookup, since FixFinder can't tell.
 */
export function inBerkeley(location: LocationDetail): boolean | null {
  const address = location.address;
  if (!address) return null;
  if (address.state && address.state.trim().toLowerCase() !== "california") return false;
  const city = address.city ?? address.town ?? address.village ?? address.hamlet;
  if (!city) return null;
  return city.trim().toLowerCase() === "berkeley";
}

/** The source's name as a person reads it: the site it is on, like "berkeleyca.gov". */
export function sourceName(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** What Result shows for a choice. */
export function toLookupResponse(choice: ResponsiblePartyChoice, placeholder = false): LookupResponse {
  const { party, channel } = choice;
  return {
    responsibleParty: party.name,
    source: { name: sourceName(party.source), url: party.source },
    channel: {
      id: channel.id,
      kind: channel.kind,
      value: channel.value,
      ...(channel.onThePage ? { onThePage: channel.onThePage } : {}),
    },
    emergency: choice.emergency,
    generalRoute: choice.generalRoute,
    placeholder,
  };
}

/** The stand-in's sample answer: City of Berkeley 311's pothole form, to go with the stand-in's "Pothole". */
export function standInAnswer(): LookupResponse {
  const party: Party = PARTIES.find((p) => p.id === "berkeley-311")!;
  const channel = party.channels.find((c) => c.id === "berkeley-311-pothole-form")!;
  return toLookupResponse({ party, channel, emergency: false, generalRoute: false }, true);
}

/** Asks the Worker who is responsible. Throws when it can't be reached, refuses, or answers in a shape it shouldn't. */
export async function askWorker(
  request: LookupRequest,
  { baseUrl = "", fetchImpl = fetch }: { baseUrl?: string; fetchImpl?: typeof fetch } = {},
): Promise<CheckedAnswer> {
  const form = new FormData();
  form.append("photo", request.photo, "photo");
  form.append("description", request.description);
  form.append("location", JSON.stringify(request.location));
  const response = await fetchImpl(`${baseUrl}/api/find-responsible-party`, {
    method: "POST",
    body: form,
    signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`The lookup answered ${response.status}`);
  const answer = (await response.json()) as { partyId?: unknown; channelIds?: unknown; emergency?: unknown };
  const partyId = answer.partyId === null ? NONE_FITS : answer.partyId;
  if (
    typeof partyId !== "string" ||
    !Array.isArray(answer.channelIds) ||
    !answer.channelIds.every((id) => typeof id === "string") ||
    typeof answer.emergency !== "boolean"
  ) {
    throw new Error("The lookup answered in an unexpected shape");
  }
  // The Worker already checked the ids. Checking again here costs nothing and keeps the app safe from an old Worker.
  return checkAnswer({ partyId, channelIds: answer.channelIds as string[], emergency: answer.emergency });
}

/**
 * The real lookup: the Berkeley check, then the Worker, then the channel rule. The photo should already be shrunk.
 * Throws when the Worker can't be reached, so the report flow says the lookup didn't work.
 */
export async function findResponsiblePartyFor(
  request: LookupRequest,
  options: { baseUrl?: string; fetchImpl?: typeof fetch } = {},
): Promise<LookupResponse | OutsideBerkeley> {
  if (inBerkeley(request.location) === false) return { outsideBerkeley: true };
  const answer = await askWorker(request, options);
  return toLookupResponse(chooseResponsibleParty(answer));
}
