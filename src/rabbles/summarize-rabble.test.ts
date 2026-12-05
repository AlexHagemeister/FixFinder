import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SampleItem } from "./samples.ts";
import { summarize } from "./summarize-rabble.ts";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function make(overrides: Partial<SampleItem>): SampleItem {
  return { id: "x", kind: "Rabble", title: "Broken swing", place: "Ashby & Telegraph", thumb: "pin", joinedByYou: false, posts: [], ...overrides };
}

async function run(subject: SampleItem, options?: { fail?: boolean }) {
  const pending = summarize(subject, options);
  await vi.advanceTimersByTimeAsync(2000);
  return pending;
}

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
