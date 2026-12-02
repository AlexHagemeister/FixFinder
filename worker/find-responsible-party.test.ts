// @vitest-environment node
import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it, vi } from "vitest";
import { ROUTES } from "../src/routing/berkeley-routing.ts";
import { TEST_CASES } from "../src/routing/berkeley-test-cases.ts";
import { DAILY_SPEND_CAP_USD, MAX_PHOTO_BYTES } from "./describe-photo.ts";
import {
  findResponsibleParty,
  handleFindResponsibleParty,
  INSTRUCTIONS,
  MAX_DESCRIPTION_CHARS,
  MAX_REQUEST_BYTES,
  OPERATION,
  type FindResponsiblePartyEnv,
  type LookupLocation,
} from "./find-responsible-party.ts";

const PHOTO = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
const LOCATION: LookupLocation = {
  latitude: 37.8716,
  longitude: -122.2727,
  accuracyMeters: 8,
  address: { house_number: "2160", road: "Shattuck Avenue", city: "Berkeley" },
  landmarks: ["Downtown Berkeley station"],
};

function modelAnswering(answer: unknown) {
  return new MockLanguageModelV4({
    doGenerate: {
      content: [{ type: "text", text: JSON.stringify(answer) }],
      finishReason: { unified: "stop", raw: "stop" },
      usage: {
        inputTokens: { total: 4000, noCache: 4000, cacheRead: 0, cacheWrite: 0 },
        outputTokens: { total: 30, text: 30, reasoning: 0 },
      },
      warnings: [],
    },
  });
}

describe("the instructions", () => {
  it("hold the party table: ids, public names, what each handles, and channel ids", () => {
    expect(INSTRUCTIONS).toContain("Party ac-transit: AC Transit");
    expect(INSTRUCTIONS).toContain("Bus service, bus stops and shelters.");
    expect(INSTRUCTIONS).toContain("ac-transit-stop-shelter-form (online form): bus stop or shelter problems");
  });

  it("leave out unverified channels, and list emergency lines apart from the channels", () => {
    expect(INSTRUCTIONS).not.toContain("solano-bid-email");
    expect(INSTRUCTIONS).not.toContain("ebmud-emergency-phone");
    expect(INSTRUCTIONS).toContain("Emergency lines:\n    - Emergency dispatch 24/7");
  });

  it("never give away the test cases or the routes", () => {
    for (const route of ROUTES) expect(INSTRUCTIONS).not.toContain(route.reason);
    for (const testCase of TEST_CASES) {
      expect(INSTRUCTIONS).not.toContain(testCase.location);
      expect(INSTRUCTIONS).not.toContain(testCase.note);
    }
  });
});

describe("findResponsibleParty", () => {
  it("sends the description, location detail, and photo, and answers with checked ids", async () => {
    const model = modelAnswering({
      partyId: "berkeley-311",
      channelIds: ["berkeley-311-pothole-form", "caltrans-csr-form", "made-up"],
      emergency: false,
    });
    expect(await findResponsibleParty(model, PHOTO, "image/jpeg", "Pothole", LOCATION)).toEqual({
      partyId: "berkeley-311",
      channelIds: ["berkeley-311-pothole-form"],
      emergency: false,
    });
    const user = model.doGenerateCalls[0]!.prompt.find((message) => message.role === "user")!;
    expect(user.content[0]).toMatchObject({ type: "text" });
    const text = (user.content[0] as { text: string }).text;
    expect(text).toContain("Description: Pothole");
    expect(text).toContain("road: Shattuck Avenue");
    expect(text).toContain("city: Berkeley");
    expect(text).toContain("Landmarks: Downtown Berkeley station");
    expect(user.content[1]).toMatchObject({ type: "file", mediaType: "image/jpeg" });
  });

  it("answers none fits for a party the table doesn't have", async () => {
    const model = modelAnswering({ partyId: "berkeley-parks", channelIds: ["parks-form"], emergency: false });
    expect(await findResponsibleParty(model, PHOTO, "image/jpeg", "Broken bench", LOCATION)).toEqual({
      partyId: null,
      channelIds: [],
      emergency: false,
    });
  });

  it("answers none fits when the model says none", async () => {
    const model = modelAnswering({ partyId: "none", channelIds: [], emergency: false });
    expect((await findResponsibleParty(model, PHOTO, "image/jpeg", "Cat", LOCATION)).partyId).toBeNull();
  });

  it("keeps the emergency flag", async () => {
    const model = modelAnswering({ partyId: "ebmud", channelIds: [], emergency: true });
    expect(await findResponsibleParty(model, PHOTO, "image/jpeg", "Water gushing from street", LOCATION)).toEqual({
      partyId: "ebmud",
      channelIds: [],
      emergency: true,
    });
  });
});

// A stand-in for D1 that answers the spend query with `spend`.
function fakeDb(spend: number) {
  return {
    prepare: vi.fn(() => ({ bind: () => ({ first: async () => ({ spend }) }) })),
  } as unknown as D1Database;
}

// No key: every request these tests send is refused before the model call, so nothing is spent.
function env({ allowed = true, spend = 0 } = {}) {
  const limit = vi.fn(async () => ({ success: allowed }));
  return {
    env: { MODEL_CALLS_DB: fakeDb(spend), DESCRIBE_PHOTO_LIMITER: { limit } } as unknown as FindResponsiblePartyEnv,
    limit,
  };
}

function lookupRequest(parts: { photo?: Blob | null; description?: string | null; location?: string | null } = {}) {
  const form = new FormData();
  const photo = parts.photo === undefined ? new Blob([PHOTO], { type: "image/jpeg" }) : parts.photo;
  const description = parts.description === undefined ? "Pothole" : parts.description;
  const location = parts.location === undefined ? JSON.stringify(LOCATION) : parts.location;
  if (photo) form.append("photo", photo, "photo.jpg");
  if (description !== null) form.append("description", description);
  if (location !== null) form.append("location", location);
  return new Request("https://fixfinder.test/api/find-responsible-party", { method: "POST", body: form });
}

describe("handleFindResponsibleParty", () => {
  it("refuses a request that is not a form", async () => {
    const request = new Request("https://fixfinder.test/api/find-responsible-party", {
      method: "POST",
      body: PHOTO,
      headers: { "Content-Type": "image/jpeg" },
    });
    expect((await handleFindResponsibleParty(request, env().env)).status).toBe(415);
  });

  it("refuses a request bigger than the cap before reading it", async () => {
    const request = new Request("https://fixfinder.test/api/find-responsible-party", {
      method: "POST",
      body: "x",
      headers: { "Content-Type": "multipart/form-data; boundary=x", "Content-Length": String(MAX_REQUEST_BYTES + 1) },
    });
    const { env: e, limit } = env();
    expect((await handleFindResponsibleParty(request, e)).status).toBe(413);
    expect(limit).not.toHaveBeenCalled();
  });

  it("counts calls under its own key on the photo reader's limiter, and refuses when the limit is used up", async () => {
    const { env: e, limit } = env({ allowed: false });
    expect((await handleFindResponsibleParty(lookupRequest(), e)).status).toBe(429);
    expect(limit).toHaveBeenCalledWith({ key: OPERATION });
  });

  it("refuses once today's shared spend reaches the cap", async () => {
    expect((await handleFindResponsibleParty(lookupRequest(), env({ spend: DAILY_SPEND_CAP_USD }).env)).status).toBe(503);
  });

  it("refuses a request with no photo", async () => {
    expect((await handleFindResponsibleParty(lookupRequest({ photo: null }), env().env)).status).toBe(400);
  });

  it("refuses a photo over the size cap", async () => {
    const big = new Blob([new Uint8Array(MAX_PHOTO_BYTES + 1)], { type: "image/jpeg" });
    expect((await handleFindResponsibleParty(lookupRequest({ photo: big }), env().env)).status).toBe(413);
  });

  it("refuses a photo the model cannot read, such as HEIC", async () => {
    const heic = new Blob(["heic bytes"], { type: "image/heic" });
    expect((await handleFindResponsibleParty(lookupRequest({ photo: heic }), env().env)).status).toBe(415);
  });

  it("refuses a missing or overlong description", async () => {
    expect((await handleFindResponsibleParty(lookupRequest({ description: null }), env().env)).status).toBe(400);
    expect((await handleFindResponsibleParty(lookupRequest({ description: "  " }), env().env)).status).toBe(400);
    const long = "x".repeat(MAX_DESCRIPTION_CHARS + 1);
    expect((await handleFindResponsibleParty(lookupRequest({ description: long }), env().env)).status).toBe(413);
  });

  it("refuses a missing or malformed location", async () => {
    expect((await handleFindResponsibleParty(lookupRequest({ location: null }), env().env)).status).toBe(400);
    expect((await handleFindResponsibleParty(lookupRequest({ location: "not json" }), env().env)).status).toBe(400);
    const noPosition = JSON.stringify({ ...LOCATION, latitude: "north" });
    expect((await handleFindResponsibleParty(lookupRequest({ location: noPosition }), env().env)).status).toBe(400);
  });
});
