// @vitest-environment node
import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it, vi } from "vitest";
import { DAILY_SPEND_CAP_USD, MAX_PHOTO_BYTES } from "./describe-photo.ts";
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

const PHOTO = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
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
    expect(INSTRUCTIONS).toContain("never say it is attached or included.");
    expect(INSTRUCTIONS).toContain("Add no sign-off, name, or contact details.");
  });
});

describe("cleanReport", () => {
  it("gives a location that opens with its own preposition a small letter mid-sentence", () => {
    expect(cleanReport(GOOD.replace("in front of 2274", "In front of 2274"), LOCATION)).toBe(GOOD);
    expect(cleanReport(`${LOCATION} has an overflowing trash can. Could you please empty it? I have a photo of it.`, LOCATION))
      .toMatch(/^In front of 2274/);
  });

  it("puts a blank line after an email's greeting and before its thank-you when the model leaves one out", () => {
    expect(cleanReport(GOOD.replace("Hello,\n\n", "Hello,\n").replace("\n\nThank you.", "\nThank you."), LOCATION)).toBe(GOOD);
  });

  it("keeps a good draft, tidying spaces and extra blank lines", () => {
    expect(cleanReport(GOOD, LOCATION)).toBe(GOOD);
    expect(cleanReport(`  ${GOOD.replace("\n\n", "\n\n\n\n")}  `, LOCATION)).toBe(GOOD);
    expect(cleanReport(`"${GOOD}"`, LOCATION)).toBe(GOOD);
  });

  it("refuses a draft that is too short or too long", () => {
    expect(cleanReport("Pothole.", LOCATION)).toBeNull();
    expect(cleanReport(`${GOOD} ${"More words. ".repeat(90)}`, LOCATION)).toBeNull();
    expect(cleanReport(`${GOOD} ${"More words. ".repeat(60)}`.slice(0, MAX_REPORT_CHARS), LOCATION)).not.toBeNull();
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
    // A close that ends in a comma, alone or over a name, wants a name too.
    expect(cleanReport(GOOD.replace("Thank you.", "Thank you,\nA concerned neighbor"), LOCATION)).toBeNull();
    expect(cleanReport(GOOD.replace("Thank you.", "Best wishes,"), LOCATION)).toBeNull();
    expect(cleanReport(GOOD.replace("Thank you.", "With gratitude,"), LOCATION)).toBeNull();
  });

  it("keeps ordinary sentences that only look like the model talking about itself or an attachment", async () => {
    const plead = "I can’t help but worry someone will trip on it. Here is why this matters: people walk here every day.";
    expect(cleanReport(GOOD.replace("Could you please", `${plead} Could you please`), LOCATION)).not.toBeNull();
    expect(cleanReport(GOOD.replace("Could you please", "I can't help but notice it every morning. Could you please"), LOCATION)).not.toBeNull();
    expect(cleanReport(GOOD.replace("is overflowing", "is overflowing next to a sign attached to the pole"), LOCATION)).not.toBeNull();
    expect(cleanReport(`Here is the report for the city:\n\n${GOOD}`, LOCATION)).toBeNull();
    expect(cleanReport(`Here's a draft:\n\n${GOOD}`, LOCATION)).toBeNull();
    expect(cleanReport(GOOD.replace("Could you please", "I can’t write about the photo. Could you please"), LOCATION)).toBeNull();
  });

  it("refuses a claim that the photo is attached or included, but lets it say the user has one", () => {
    expect(cleanReport(GOOD.replace("I have a photo of it if that helps.", "A photo is attached."), LOCATION)).toBeNull();
    expect(cleanReport(GOOD.replace("I have a photo of it if that helps.", "I've attached a photo."), LOCATION)).toBeNull();
    expect(cleanReport(GOOD.replace("I have a photo of it if that helps.", "The photo is included below."), LOCATION)).toBeNull();
    // "The photo shows" reads as if the party has the photo, which FixFinder can't promise.
    expect(cleanReport(GOOD.replace("I have a photo of it if that helps.", "The photo shows trash on the sidewalk."), LOCATION)).toBeNull();
    expect(cleanReport(GOOD.replace("I have a photo of it if that helps.", "The photo I have shows trash on the sidewalk."), LOCATION)).toBeNull();
    expect(cleanReport(GOOD, LOCATION)).toContain("I have a photo of it");
  });

  it("refuses a draft that rewords the location, and needs none when FixFinder has no location name", () => {
    expect(cleanReport(GOOD.replace("in front of 2274 Shattuck Avenue", "on Shattuck"), LOCATION)).toBeNull();
    expect(cleanReport(GOOD.replace("in front of 2274 Shattuck Avenue", "on Shattuck"), null)).not.toBeNull();
  });
});

describe("draftReport", () => {
  it("sends the findings and the photo, and answers with the cleaned draft", async () => {
    const model = modelAnswering({ written: true, reportText: GOOD });
    await draftReport(model, PHOTO, "image/jpeg", REQUEST);
    const content = model.doGenerateCalls[0]!.prompt.at(-1)!.content as { type: string }[];
    expect(content.map((part) => part.type)).toEqual(["text", "file"]);
    expect(await draftReport(modelAnswering({ written: true, reportText: GOOD }), PHOTO, "image/jpeg", REQUEST)).toEqual({
      outcome: "drafted",
      reportText: GOOD,
    });
  });

  it("answers unwritten when the model wrote nothing or a draft that fails the check", async () => {
    expect(await draftReport(modelAnswering({ written: false, reportText: "" }), PHOTO, "image/jpeg", REQUEST)).toEqual({ outcome: "unwritten" });
    expect(await draftReport(modelAnswering({ written: true, reportText: `${GOOD}\n\n[Your Name]` }), PHOTO, "image/jpeg", REQUEST)).toEqual({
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

function draftRequest(findings: unknown = REQUEST, photo: Blob | null = new Blob([PHOTO], { type: "image/jpeg" })) {
  const form = new FormData();
  if (photo) form.append("photo", photo, "photo");
  form.append("findings", typeof findings === "string" ? findings : JSON.stringify(findings));
  return new Request("https://fixfinder.test/api/draft-report", { method: "POST", body: form });
}

describe("handleDraftReport", () => {
  it("refuses anything but a form before counting the call, and a request declared too big", async () => {
    const { env: e, limit } = env();
    const json = new Request("https://fixfinder.test/api/draft-report", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(REQUEST),
    });
    expect((await handleDraftReport(json, e)).status).toBe(415);
    const big = new Request("https://fixfinder.test/api/draft-report", {
      method: "POST",
      headers: { "Content-Type": "multipart/form-data; boundary=x", "Content-Length": String(MAX_REQUEST_BYTES + 1) },
      body: "x",
    });
    expect((await handleDraftReport(big, e)).status).toBe(413);
    expect(limit).not.toHaveBeenCalled();
  });

  it("refuses a missing, too big, or unreadable photo", async () => {
    expect((await handleDraftReport(draftRequest(REQUEST, null), env().env)).status).toBe(400);
    const big = new Blob([new Uint8Array(MAX_PHOTO_BYTES + 1)], { type: "image/jpeg" });
    expect((await handleDraftReport(draftRequest(REQUEST, big), env().env)).status).toBe(413);
    const heic = new Blob([PHOTO], { type: "image/heic" });
    expect((await handleDraftReport(draftRequest(REQUEST, heic), env().env)).status).toBe(415);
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
