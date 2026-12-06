import { describe, expect, it } from "vitest";
import type { ProblemUpdate, ProblemUpdateKind } from "./updates.ts";
import { canStartRabble, isOwnReport, type SessionItem } from "./items.ts";

const problem: SessionItem = { id: "p", kind: "Problem", title: "Pothole", place: "Here", thumb: "pothole", joinedByYou: false, posts: [] };

describe("canStartRabble", () => {
  it("offers Start a rabble on a problem someone else reported", () => {
    expect(canStartRabble(problem, [])).toBe(true);
  });

  it("does not on the user's own report, known from a feed card's summary or from its loaded posts", () => {
    expect(isOwnReport({ ...problem, yourReport: true })).toBe(true);
    expect(canStartRabble({ ...problem, yourReport: true }, [])).toBe(false);
    expect(canStartRabble({ ...problem, posts: [{ text: "x", when: "Nov 1", yours: true }] }, [])).toBe(false);
  });

  // Newest first, as the session keeps a problem's updates.
  const history = (...kinds: ProblemUpdateKind[]): ProblemUpdate[] =>
    kinds.map((kind, index) => ({ id: `u${index}`, kind, updatedAt: `2026-11-${20 - index}T12:00:00.000Z` }));

  it("does not on a settled problem: its newest update says it's fixed or gone", () => {
    expect(canStartRabble(problem, history("fixed"))).toBe(false);
    expect(canStartRabble(problem, history("gone", "still-there"))).toBe(false);
  });

  it("does again once a later update unsettles it", () => {
    expect(canStartRabble(problem, history("still-there", "fixed"))).toBe(true);
    expect(canStartRabble(problem, history("note", "gone"))).toBe(true);
  });

  it("is only for problems", () => {
    expect(canStartRabble({ ...problem, kind: "Rabble" }, [])).toBe(false);
    expect(canStartRabble({ ...problem, kind: "Campaign" }, [])).toBe(false);
  });
});
