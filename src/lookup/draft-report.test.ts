import { describe, expect, it, vi } from "vitest";
import { askDrafter, standInDraft, takesDraft, type DraftRequest } from "./draft-report.ts";

const REQUEST: DraftRequest = {
  description: "Overflowing trash can",
  location: "2160 Shattuck Avenue, Berkeley",
  responsibleParty: "Berkeley Public Works",
  channel: "email",
};

describe("takesDraft", () => {
  it("is true for email and online portals, and never for an emergency or a channel with no written text", () => {
    expect(takesDraft("email", false)).toBe(true);
    expect(takesDraft("form", false)).toBe(true);
    expect(takesDraft("email", true)).toBe(false);
    expect(takesDraft("phone", false)).toBe(false);
    expect(takesDraft("text", false)).toBe(false);
    expect(takesDraft("app", false)).toBe(false);
  });
});

describe("standInDraft", () => {
  it("writes an email with a greeting and a thank-you, and form text with neither, never claiming an attachment", () => {
    const email = standInDraft(REQUEST);
    expect(email.startsWith("Hello,\n\n")).toBe(true);
    expect(email).toContain("overflowing trash can at 2160 Shattuck Avenue, Berkeley.");
    expect(email.endsWith("Thank you.")).toBe(true);
    expect(email).not.toMatch(/attach/i);
    const form = standInDraft({ ...REQUEST, channel: "form", location: "In front of 2274 Shattuck Avenue" });
    expect(form).toContain("overflowing trash can in front of 2274 Shattuck Avenue.");
    expect(form).not.toContain("Hello");
  });
});

describe("askDrafter", () => {
  const answering = (status: number, body: unknown) =>
    vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

  it("sends what FixFinder found as JSON and answers with the draft", async () => {
    const fetchImpl = answering(200, { outcome: "drafted", reportText: " The draft. " });
    expect(await askDrafter(REQUEST, { baseUrl: "https://x.test", fetchImpl })).toBe("The draft.");
    const [url, init] = vi.mocked(fetchImpl).mock.calls[0]!;
    expect(url).toBe("https://x.test/api/draft-report");
    expect(JSON.parse(init!.body as string)).toEqual(REQUEST);
  });

  it("answers null when the drafter wrote nothing, refused, or couldn't be reached", async () => {
    expect(await askDrafter(REQUEST, { fetchImpl: answering(200, { outcome: "unwritten" }) })).toBeNull();
    expect(await askDrafter(REQUEST, { fetchImpl: answering(503, { error: "cap" }) })).toBeNull();
    const offline = vi.fn(async () => {
      throw new TypeError("offline");
    }) as unknown as typeof fetch;
    expect(await askDrafter(REQUEST, { fetchImpl: offline })).toBeNull();
  });
});
