// `bun run try-draft <base-url> <case ids...>`: runs the real report drafter (#150) on Berkeley test cases against a
// deployed Worker, usually a branch preview, and prints the draft each case gets, so a person can read them.
//
//   bun run try-draft https://issue-150-ai-report-draft-fixfinder.alexhagemeister.workers.dev 1 8 10 16 23
//
// Every case that gets a draft makes one real model call, which spends the team's OpenRouter credit, so the script runs
// only the cases named: there is no "run all". For each case it:
// 1. downloads the case's photo from Wikimedia Commons at 1024 px and turns it into a JPEG, as the app shrinks photos,
//    and names the location the way the app does (src/location/location-detail.ts, Nominatim's reverse lookup at the
//    case's position),
// 2. takes the case's checkedDescription and its expected party and channel, as if the photo reader and the lookup got
//    them right, so a bad draft is the drafter's and not an earlier step's,
// 3. runs the app's own drafting path (src/lookup/draft-report.ts) against the Worker route.
// A case whose channel takes no written text (phone, text, app, an emergency, or outside Berkeley) gets no draft in the
// app, so the script skips it and says so. Nominatim allows one request a second and asks for a User-Agent naming the
// app, so the script waits between requests and sends one.

import sharp from "sharp";
import { findLocation } from "../src/location/location-detail.ts";
import { askDrafter, takesDraft } from "../src/lookup/draft-report.ts";
import { PARTIES } from "../src/routing/berkeley-routing.ts";
import { TEST_CASES } from "../src/routing/berkeley-test-cases.ts";

const USER_AGENT = "FixFinder-try-draft/0.1 (student course project test script)";
const NOMINATIM = "https://nominatim.openstreetmap.org/";
const ACCURACY_METERS = 10;
const PHOTO_WIDTH = 1024;

const [baseUrl, ...caseIds] = process.argv.slice(2);
if (!baseUrl || !/^https?:\/\//.test(baseUrl) || caseIds.length === 0) {
  console.error("Usage: bun run try-draft <base-url> <case ids...>");
  console.error("Example: bun run try-draft https://<branch>-fixfinder.alexhagemeister.workers.dev 1 8 10 16 23");
  process.exit(1);
}
const unknown = caseIds.filter((id) => !TEST_CASES.some((testCase) => testCase.id === id));
if (unknown.length > 0) {
  console.error(`No test case with id ${unknown.join(", ")}. Ids: ${TEST_CASES.map((c) => c.id).join(" ")}`);
  process.exit(1);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Every request to Nominatim goes through here: at most one a second, with a User-Agent naming FixFinder.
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

/** The case's photo as a JPEG no wider or taller than PHOTO_WIDTH (as scripts/try-lookup.ts does). */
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

let drafted = 0;
let unwritten = 0;
for (const id of caseIds) {
  const testCase = TEST_CASES.find((c) => c.id === id)!;
  const party = PARTIES.find((p) => p.id === testCase.expectedParty);
  const channel = party?.channels.find((c) => c.id === testCase.expectedChannel);
  console.log(`\nCase ${id}: ${testCase.checkedDescription} (${testCase.location})`);
  if (!party || !channel || !takesDraft(channel.kind, testCase.emergency)) {
    console.log("  Skipped: this report goes out with no written text, so the app writes no draft.");
    continue;
  }
  const { latitude, longitude } = testCase.position;
  const { location } = await findLocation({ latitude, longitude, accuracyMeters: ACCURACY_METERS });
  const findings = { description: testCase.checkedDescription, location, responsibleParty: party.name, channel: channel.kind };
  console.log(`  Sent:  ${JSON.stringify(findings)}, with the photo ${testCase.photos[0]!.url}`);
  const request = { ...findings, photo: await downloadPhoto(testCase.photos[0]!.url) };
  const started = Date.now();
  const reportText = await askDrafter(request, { baseUrl });
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  if (reportText) {
    drafted += 1;
    console.log(`  Draft (${seconds} s):\n${reportText.replace(/^/gm, "    | ")}`);
  } else {
    unwritten += 1;
    console.log(`  No draft (${seconds} s): the app shows its short sentence.`);
  }
}
console.log(`\n${drafted} drafted, ${unwritten} without a draft.`);
