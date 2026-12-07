// @vitest-environment node
import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it, vi } from "vitest";
import { DAILY_SPEND_CAP_USD } from "./describe-photo.ts";
import {
  cleanReport,
  describeFindings,
  draftReport,
  handleDraftReport,
  INSTRUCTIONS,
  MAX_REPORT_CHARS,
  MAX_REQUEST_BYTES,
  OPERATION,
  type DraftReportEnv,
  type DraftReportRequest,
} from "./draft-report.ts";

const LOCATION = "In front of 2274 Shattuck Avenue";
const REQUEST: DraftReportRequest = {
  description: "Overflowing trash can",
  location: LOCATION,
  responsibleParty: "Berkeley Public Works",
  channel: "email",
};
const GOOD =
  "Hello,\n\nThe trash can in front of 2274 Shattuck Avenue is overflowing onto the sidewalk. Could you please send someone to empty it? I have a photo of it if that helps.\n\nThank you.";

function modelAnswering(answer: unknown) {
  return new MockLanguageModelV4({
    doGenerate: {
      content: [{ type: "text", text: JSON.stringify(answer) }],
      finishReason: { unified: "stop", raw: "stop" },
      usage: {
        inputTokens: { total: 300, noCache: 300, cacheRead: 0, cacheWrite: 0 },
        outputTokens: { total: 60, text: 60, reasoning: 0 },
      },
      warnings: [],
    },
  });
}

describe("what the model reads", () => {
  it("is the facts FixFinder found, and the rules keep it to them", () => {
    expect(describeFindings(REQUEST)).toBe(
      [
        "Problem: Overflowing trash can",
        `Location: ${LOCATION}`,
        "Responsible party: Berkeley Public Works",
        "Sent as: an email",
      ].join("\n"),
    );
    expect(describeFindings({ ...REQUEST, location: null, channel: "form" })).toContain("Location: unknown (do not guess one)");
    expect(describeFindings({ ...REQUEST, channel: "form" })).toContain("Sent as: text pasted into the party's online form");
    expect(INSTRUCTIONS).toContain("Write the location exactly as you are given it");
    expect(INSTRUCTIONS).toContain("Never say a photo is attached or included.");
    expect(INSTRUCTIONS).toContain("Add no sign-off, name, or contact details.");
  });
});

describe("cleanReport", () => {
  it("keeps a good draft, tidying spaces and extra blank lines", () => {
    expect(cleanReport(GOOD, LOCATION)).toBe(GOOD);
    expect(cleanReport(`  ${GOOD.replace("\n\n", "\n\n\n\n")}  `, LOCATION)).toBe(GOOD);
    expect(cleanReport(`"${GOOD}"`, LOCATION)).toBe(GOOD);
  });

  it("refuses a draft that is too short or too long", () => {
    expect(cleanReport("Pothole.", LOCATION)).toBeNull();
    expect(cleanReport(`${GOOD} ${"More words. ".repeat(60)}`, LOCATION)).toBeNull();
    expect(MAX_REPORT_CHARS).toBeLessThan(1000);
  });

  it("refuses placeholders, markdown, a subject line, and the model talking about itself", () => {
    expect(cleanReport(`${GOOD}\n\n[Your Name]`, LOCATION)).toBeNull();
    expect(cleanReport(GOOD.replace("Hello,", "Subject: Overflowing trash can\n\nHello,"), LOCATION)).toBeNull();
    expect(cleanReport(GOOD.replace("is overflowing", "is **overflowing**"), LOCATION)).toBeNull();
    expect(cleanReport(`${GOOD}\n- Location: ${LOCATION}`, LOCATION)).toBeNull();
    expect(cleanReport(`Here is the report:\n\n${GOOD}`, LOCATION)).toBeNull();
  });

  it("refuses a sign-off, which would want a name", () => {
    expect(cleanReport(GOOD.replace("Thank you.", "Sincerely,"), LOCATION)).toBeNull();
    expect(cleanReport(GOOD.replace("Thank you.", "Best regards,\nA Berkeley resident"), LOCATION)).toBeNull();
    // "Thank you." is the one close it may use, and "thanks" in a sentence is fine.
    expect(cleanReport(GOOD.replace("Thank you.", "Thanks for your help."), LOCATION)).not.toBeNull();
  });

  it("refuses a claim that the photo is attached or included, but lets it say the user has one", () => {
    expect(cleanReport(GOOD.replace("I have a photo of it if that helps.", "A photo is attached."), LOCATION)).toBeNull();
    expect(cleanReport(GOOD.replace("I have a photo of it if that helps.", "I've attached a photo."), LOCATION)).toBeNull();
    expect(cleanReport(GOOD.replace("I have a photo of it if that helps.", "The photo is included below."), LOCATION)).toBeNull();
    expect(cleanReport(GOOD, LOCATION)).toContain("I have a photo of it");
  });

  it("refuses a draft that rewords the location, and needs none when FixFinder has no location name", () => {
    expect(cleanReport(GOOD.replace("in front of 2274 Shattuck Avenue", "on Shattuck"), LOCATION)).toBeNull();
    expect(cleanReport(GOOD.replace("in front of 2274 Shattuck Avenue", "on Shattuck"), null)).not.toBeNull();
  });
});

describe("draftReport", () => {
  it("answers with the cleaned draft", async () => {
    expect(await draftReport(modelAnswering({ written: true, reportText: GOOD }), REQUEST)).toEqual({
      outcome: "drafted",
      reportText: GOOD,
    });
  });

  it("answers unwritten when the model wrote nothing or a draft that fails the check", async () => {
    expect(await draftReport(modelAnswering({ written: false, reportText: "" }), REQUEST)).toEqual({ outcome: "unwritten" });
    expect(await draftReport(modelAnswering({ written: true, reportText: `${GOOD}\n\n[Your Name]` }), REQUEST)).toEqual({
      outcome: "unwritten",
    });
  });
});

function fakeDb(spend: number) {
  return {
    prepare: vi.fn(() => ({ bind: () => ({ first: async () => ({ spend }) }) })),
  } as unknown as D1Database;
}

function env({ allowed = true, spend = 0 } = {}) {
  const limit = vi.fn(async () => ({ success: allowed }));
  return {
    env: { MODEL_CALLS_DB: fakeDb(spend), DESCRIBE_PHOTO_LIMITER: { limit } } as unknown as DraftReportEnv,
    limit,
  };
}

function draftRequest(body: unknown = REQUEST, contentType = "application/json") {
  return new Request("https://fixfinder.test/api/draft-report", {
    method: "POST",
    headers: { "Content-Type": contentType },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

describe("handleDraftReport", () => {
  it("refuses anything but JSON before counting the call", async () => {
    const { env: e, limit } = env();
    expect((await handleDraftReport(draftRequest(REQUEST, "text/plain"), e)).status).toBe(415);
    expect(limit).not.toHaveBeenCalled();
  });

  it("refuses a request bigger than a few short fields", async () => {
    const big = { ...REQUEST, description: "x".repeat(MAX_REQUEST_BYTES) };
    expect((await handleDraftReport(draftRequest(big), env().env)).status).toBe(413);
  });

  it("counts calls under its own key on the photo reader's limiter, and refuses when the limit is used up", async () => {
    const { env: e, limit } = env({ allowed: false });
    expect((await handleDraftReport(draftRequest(), e)).status).toBe(429);
    expect(limit).toHaveBeenCalledWith({ key: OPERATION });
  });

  it("stops at the shared daily spending cap", async () => {
    expect((await handleDraftReport(draftRequest(), env({ spend: DAILY_SPEND_CAP_USD }).env)).status).toBe(503);
  });

  it("refuses a request missing a field, or for a channel that takes no written text", async () => {
    expect((await handleDraftReport(draftRequest("not json"), env().env)).status).toBe(400);
    expect((await handleDraftReport(draftRequest({ ...REQUEST, description: " " }), env().env)).status).toBe(400);
    expect((await handleDraftReport(draftRequest({ ...REQUEST, responsibleParty: undefined }), env().env)).status).toBe(400);
    expect((await handleDraftReport(draftRequest({ ...REQUEST, channel: "phone" }), env().env)).status).toBe(400);
  });
});
