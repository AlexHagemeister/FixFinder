import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SampleItem } from "./samples.ts";
import { keptSummary, summarize, type Summarizable } from "./summarize-rabble.ts";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function make(overrides: Partial<SampleItem>): SampleItem {
  return { id: "x", kind: "Rabble", title: "Broken swing", place: "Ashby & Telegraph", thumb: "pin", joinedByYou: false, posts: [], ...overrides };
}

async function run(subject: Summarizable, options?: { fail?: boolean }) {
  const pending = summarize(subject, options);
  await vi.advanceTimersByTimeAsync(2000);
  return pending;
}

const comment = (text: string, when: string) => ({ name: "A", text, when });
const RESTROOM_COMMENTS = [
  comment("There's nowhere to go during the farmers market.", "2026-11-08T20:00:00Z"),
  comment("A changing table would help a lot.", "2026-11-16T20:00:00Z"),
  comment("People waiting for buses on MLK need this too.", "2026-11-21T20:00:00Z"),
  comment("Open 8 to 8 and keep them clean.", "2026-11-28T20:00:00Z"),
];
const restrooms = (overrides: Partial<SampleItem> = {}) =>
  make({ id: "civic-center-restrooms", kind: "Campaign", title: "Public restrooms open", place: "Civic Center Park", joined: 6, posts: RESTROOM_COMMENTS, ...overrides });

describe("summarize with a hand-written summary", () => {
  it("uses it while the item has the posts it was written for, with the live joined count", async () => {
    const result = await run(restrooms());
    expect(result).toMatchObject({ outcome: "summarized", sample: true, headline: expect.stringMatching(/^Members want restrooms/) });
    expect(result.outcome === "summarized" && result.points).toContainEqual({ label: "Momentum", text: "6 joined since Nov 8." });
  });

  it("keeps the summary through a join, with Momentum read from the new count", async () => {
    await run(restrooms({ id: "civic-center-restrooms", joined: 6 }));
    const after = keptSummary(restrooms({ joined: 7 }));
    expect(after?.outcome === "summarized" && after.points).toContainEqual({ label: "Momentum", text: "7 joined since Nov 8." });
  });

  it("falls back to the generic summary once someone adds a post", async () => {
    const result = await run(restrooms({ posts: [...RESTROOM_COMMENTS, comment("Weekends too, please.", "2026-12-02T20:00:00Z")] }));
    expect(result).toMatchObject({ headline: "Members are asking for Public restrooms open at Civic Center Park, in 5 comments." });
  });

  it("counts a problem's reports from reportCount, which includes the viewer's own", async () => {
    const posts = [comment("Out.", "2026-11-12T20:00:00Z"), comment("Unsafe.", "2026-11-15T20:00:00Z"), comment("Flickers.", "2026-11-20T20:00:00Z")];
    const streetlight = make({ id: "telegraph-streetlight", title: "Streetlight out", place: "Telegraph & Dwight", posts });
    expect(await run(streetlight)).toMatchObject({ headline: expect.stringMatching(/^People say a streetlight/) });
    expect(await run({ ...streetlight, reportCount: 4 })).toMatchObject({ headline: "3 reports describe Streetlight out at Telegraph & Dwight." });
  });
});

describe("summarize with no written summary", () => {
  it("builds a generic summary from the item's posts, labeled as a sample", async () => {
    const result = await run(
      make({
        id: "unknown-with-posts",
        joined: 5,
        posts: [
          { name: "A", text: "Swing chain is snapped.", when: "2026-11-10T20:00:00Z" },
          { name: "B", text: "Still broken, kids can't use it.", when: "2026-11-20T20:00:00Z" },
        ],
      }),
    );
    expect(result).toEqual({
      outcome: "summarized",
      sample: true,
      headline: "2 reports describe Broken swing at Ashby & Telegraph.",
      points: [
        { label: "Also mentioned", text: 'Most recent: "Still broken, kids can\'t use it."' },
        { label: "How long", text: "First reported Nov 10. Newest report Nov 20." },
        { label: "Momentum", text: "5 joined." },
      ],
    });
  });

  it("does not fail for an item with no posts", async () => {
    const result = await run(make({ id: "unknown-no-posts" }));
    expect(result).toEqual({ outcome: "summarized", headline: "No one has written about Broken swing yet.", points: [], sample: true });
  });

  it("still reports unreachable when the summarizer genuinely fails", async () => {
    const result = await run(make({ id: "unknown-fail", posts: [{ text: "Broken.", when: "2026-11-10T20:00:00Z" }] }), { fail: true });
    expect(result).toEqual({ outcome: "unreachable" });
  });
});
