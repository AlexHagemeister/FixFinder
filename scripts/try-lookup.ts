// `bun run try-lookup <base-url> <case ids...>`: runs the real responsible-party lookup (#26) on Berkeley test cases
// against a deployed Worker, usually a branch preview, and prints what each case expected next to what it got.
//
//   bun run try-lookup https://issue-26-find-responsible-party-fixfinder.alexhagemeister.workers.dev 1 8 10 16 23
//
// Every case in Berkeley makes two real model calls, which spend the team's OpenRouter credit, so the script runs only
// the cases named: there is no "run all". For each case it:
// 1. downloads the case's photo from Wikimedia Commons at 1024 px and turns it into a JPEG, as the app shrinks photos,
// 2. finds the case's text location with Nominatim's search, then builds the location detail the way the app does
//    (src/location/location-detail.ts, Nominatim's reverse lookup at that position),
// 3. asks the real photo reader (/api/describe-photo) for the description, as the app does. The case's own description
//    is not sent, since some of them give the answer away ("on state boulevard"),
// 4. runs the app's own lookup path (src/lookup/find-responsible-party.ts): the Berkeley check, then the Worker route.
// So each case in Berkeley makes two real model calls: the photo reader and the lookup. Nominatim allows one request a second and
// asks for a User-Agent naming the app, so the script waits between requests and sends one.

import sharp from "sharp";
import { findLocation } from "../src/location/location-detail.ts";
import { findResponsiblePartyFor } from "../src/lookup/find-responsible-party.ts";
import { PARTIES } from "../src/routing/berkeley-routing.ts";
import { TEST_CASES, type TestCase } from "../src/routing/berkeley-test-cases.ts";

const USER_AGENT = "FixFinder-try-lookup/0.1 (student course project test script)";
const NOMINATIM = "https://nominatim.openstreetmap.org/";
const PHOTO_WIDTH = 1024;
/** The accuracy the script claims for each position, as a good phone reading would have. */
const ACCURACY_METERS = 10;

const [baseUrl, ...caseIds] = process.argv.slice(2);
if (!baseUrl || !/^https?:\/\//.test(baseUrl) || caseIds.length === 0) {
  console.error("Usage: bun run try-lookup <base-url> <case ids...>");
  console.error("Example: bun run try-lookup https://<branch>-fixfinder.alexhagemeister.workers.dev 1 8 10 16 23");
  process.exit(1);
}
const unknown = caseIds.filter((id) => !TEST_CASES.some((testCase) => testCase.id === id));
if (unknown.length > 0) {
  console.error(`No test case with id ${unknown.join(", ")}. Ids: ${TEST_CASES.map((c) => c.id).join(" ")}`);
  process.exit(1);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Every request to Nominatim, including the app's own reverse lookup, goes through here: at most one a second, with a
// User-Agent naming FixFinder (the browser sends a Referer instead, which Bun does not).
const realFetch = globalThis.fetch;
let lastNominatimAt = 0;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (!url.startsWith(NOMINATIM)) return realFetch(input, init);
  const wait = lastNominatimAt + 1100 - Date.now();
  if (wait > 0) await sleep(wait);
  lastNominatimAt = Date.now();
  const headers = new Headers(init?.headers);
  headers.set("User-Agent", USER_AGENT);
  return realFetch(input, { ...init, headers });
}) as typeof fetch;

/** The case's photo as a JPEG no wider or taller than PHOTO_WIDTH. */
async function downloadPhoto(fileUrl: string): Promise<Blob> {
  const name = decodeURIComponent(fileUrl.split("/wiki/File:")[1] ?? "");
  if (!name) throw new Error(`Not a Commons File: page: ${fileUrl}`);
  const url = `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(name)}?width=${PHOTO_WIDTH}`;
  const response = await realFetch(url, { headers: { "User-Agent": USER_AGENT } });
  if (!response.ok) throw new Error(`Commons answered ${response.status} for ${name}`);
  const jpeg = await sharp(Buffer.from(await response.arrayBuffer()))
    .rotate()
    .resize({ width: PHOTO_WIDTH, height: PHOTO_WIDTH, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 85 })
    .toBuffer();
  return new Blob([new Uint8Array(jpeg)], { type: "image/jpeg" });
}

/** Search queries for a case's text location, best first. Nominatim can't search "X & Y" or "north side of". */
function searchQueries(location: string): string[] {
  const cleaned = location.replace(/^(north|south|east|west) side of /i, "");
  const [place = "", ...rest] = cleaned.split(/,\s*/);
  const area = rest.join(", ");
  const queries = [cleaned];
  // "Sather Gate / Sproul Plaza, UC Berkeley Campus": each part, in the area given and then in Berkeley, CA.
  const parts = place.split(/\s*\/\s*|\s+(?:&|at|and|near)\s+/i);
  const areas = /\bCA\b/.test(area) ? [area] : [area, "Berkeley, CA"];
  if (parts.length > 1 || areas.length > 1) {
    for (const where of areas) queries.push(...parts.map((part) => [part, where].filter(Boolean).join(", ")));
  }
  // "Wildcat Gorge Trail, Tilden Regional Park, Berkeley, CA": the park, if the trail isn't found.
  if (rest.length >= 3) queries.push(area);
  return [...new Set(queries)];
}

async function geocode(location: string): Promise<{ query: string; latitude: number; longitude: number } | null> {
  for (const query of searchQueries(location)) {
    const url = `${NOMINATIM}search?format=jsonv2&limit=1&countrycodes=us&q=${encodeURIComponent(query)}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Nominatim answered ${response.status}`);
    const [hit] = (await response.json()) as { lat: string; lon: string }[];
    if (hit) return { query, latitude: Number(hit.lat), longitude: Number(hit.lon) };
  }
  return null;
}

const partyIdByName = new Map<string, string>(PARTIES.map((party) => [party.name, party.id]));

interface Outcome {
  partyRight: boolean;
  channelRight: boolean;
}

/** The real photo reader's description of the photo, or null when it could not tell. Throws when it is unreachable. */
async function readPhoto(photo: Blob): Promise<string | null> {
  const response = await fetch(new URL("/api/describe-photo", baseUrl), {
    method: "POST",
    headers: { "Content-Type": photo.type || "image/jpeg" },
    body: photo,
  });
  if (!response.ok) throw new Error(`The photo reader answered ${response.status}.`);
  const answer = (await response.json()) as { outcome?: string; description?: string };
  return answer.outcome === "described" && answer.description ? answer.description : null;
}

async function tryCase(testCase: TestCase): Promise<Outcome> {
  const expected =
    testCase.expectedParty === "out_of_bounds"
      ? "outside Berkeley"
      : `${testCase.expectedParty} / ${testCase.expectedChannel}${testCase.emergency ? " (emergency)" : ""}`;
  console.log(`\nCase ${testCase.id}: ${testCase.description}`);
  console.log(`  Location:  ${testCase.location}`);

  const found = await geocode(testCase.location);
  if (!found) {
    console.log("  Could not find this location with Nominatim, so the case was skipped. No model call.");
    console.log(`  Expected:  ${expected}`);
    return { partyRight: false, channelRight: false };
  }
  const { detail, location } = await findLocation({ ...found, accuracyMeters: ACCURACY_METERS });
  console.log(`  Found:     ${location ?? "(no name)"} at ${found.latitude.toFixed(5)}, ${found.longitude.toFixed(5)} (search: "${found.query}")`);

  const photo = await downloadPhoto(testCase.photos[0]!.url);
  const description = await readPhoto(photo);
  console.log(`  Photo reader: ${description ?? "(could not tell what the problem is; sending no description)"}`);
  const answer = await findResponsiblePartyFor({ photo, description: description ?? "", location: detail }, { baseUrl });

  if ("outsideBerkeley" in answer) {
    console.log(`  Expected:  ${expected}`);
    console.log("  Got:       outside Berkeley (no model call)");
    const right = testCase.expectedParty === "out_of_bounds";
    return { partyRight: right, channelRight: right };
  }
  const partyId = partyIdByName.get(answer.responsibleParty) ?? answer.responsibleParty;
  const flags = [answer.emergency && "emergency", answer.generalRoute && "general route"].filter(Boolean).join(", ");
  const partyRight = partyId === testCase.expectedParty;
  const channelRight = partyRight && answer.channel.id === testCase.expectedChannel;
  console.log(`  Expected:  ${expected}`);
  console.log(`  Got:       ${partyId} / ${answer.channel.id}${flags ? ` (${flags})` : ""}`);
  console.log(`  Party ${partyRight ? "right" : "WRONG"}, channel ${channelRight ? "right" : "WRONG"}`);
  return { partyRight, channelRight };
}

console.log(`Trying ${caseIds.length} case(s) against ${baseUrl}. Each case in Berkeley makes two real model calls.`);
let parties = 0;
let channels = 0;
for (const id of caseIds) {
  const testCase = TEST_CASES.find((c) => c.id === id)!;
  try {
    const outcome = await tryCase(testCase);
    if (outcome.partyRight) parties += 1;
    if (outcome.channelRight) channels += 1;
  } catch (error) {
    console.log(`  Failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}
console.log(`\nParty right: ${parties}/${caseIds.length}. Party and channel right: ${channels}/${caseIds.length}.`);
console.log("Spend so far: bun run model-calls " + baseUrl);
