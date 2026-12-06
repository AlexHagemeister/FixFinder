import { describe, expect, it } from "vitest";
import { RESOLVED } from "../data/types.ts";
import type { ProblemUpdate, ProblemUpdateKind } from "./updates.ts";
import { canJoinOrStart, canStartRabble, hasYourReport, isOwnReport, type FiledRabbleReport, type SessionItem } from "./items.ts";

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

  it("does not on a settled problem: its newest update says it's Resolved", () => {
    expect(canStartRabble(problem, history(RESOLVED))).toBe(false);
    expect(canStartRabble(problem, history(RESOLVED, "still-there"))).toBe(false);
  });

  it("does again once a later update unsettles it", () => {
    expect(canStartRabble(problem, history("still-there", RESOLVED))).toBe(true);
    expect(canStartRabble(problem, history("note", RESOLVED))).toBe(true);
  });

  it("is only for problems", () => {
    expect(canStartRabble({ ...problem, kind: "Rabble" }, [])).toBe(false);
    expect(canStartRabble({ ...problem, kind: "Campaign" }, [])).toBe(false);
  });
});

describe("hasYourReport", () => {
  const yours = { text: "x", when: "Nov 1", yours: true };
  const campaign: SessionItem = { ...problem, id: "c", kind: "Campaign" };
  const filed = { problemId: "p" } as FiledRabbleReport;

  it("is false for a user who only commented on a campaign: a comment is not a report", () => {
    expect(hasYourReport({ ...campaign, posts: [yours] })).toBe(false);
    expect(hasYourReport({ ...campaign, posts: [yours] }, [{ ...filed, problemId: "c" }])).toBe(false);
    expect(isOwnReport({ ...campaign, posts: [yours] })).toBe(false);
  });

  it("is true for a user who reported the problem or rabble, from the summary, a loaded report, or a filed report", () => {
    expect(hasYourReport({ ...problem, yourReport: true })).toBe(true);
    expect(hasYourReport({ ...problem, posts: [yours] })).toBe(true);
    expect(hasYourReport({ ...problem, kind: "Rabble", posts: [yours] })).toBe(true);
    expect(hasYourReport({ ...problem, kind: "Rabble" }, [filed])).toBe(true);
  });

  it("is false for someone else's problem, and for a filed report on another problem", () => {
    expect(hasYourReport({ ...problem, posts: [{ ...yours, yours: false }] })).toBe(false);
    expect(hasYourReport(problem, [{ ...filed, problemId: "other" }])).toBe(false);
  });
});

describe("canJoinOrStart", () => {
  const rabble: SessionItem = { ...problem, id: "r", kind: "Rabble", joined: 3 };
  const campaign: SessionItem = { ...problem, id: "c", kind: "Campaign", joined: 3 };
  // Newest first, as the session keeps an item's updates.
  const history = (...kinds: ProblemUpdateKind[]): ProblemUpdate[] =>
    kinds.map((kind, index) => ({ id: `u${index}`, kind, updatedAt: `2026-11-${20 - index}T12:00:00.000Z` }));

  it("offers Join the rabble on a rabble that isn't settled", () => {
    expect(canJoinOrStart(rabble, [])).toBe(true);
    expect(canJoinOrStart(rabble, history("still-there"))).toBe(true);
  });

  it("does not on a settled rabble: its newest update says it's Resolved", () => {
    expect(canJoinOrStart(rabble, history(RESOLVED))).toBe(false);
    expect(canJoinOrStart(rabble, history(RESOLVED, "still-there"))).toBe(false);
  });

  it("does again once a later update unsettles it", () => {
    expect(canJoinOrStart(rabble, history("still-there", RESOLVED))).toBe(true);
    expect(canJoinOrStart(rabble, history("note", RESOLVED))).toBe(true);
  });

  it("says nothing about membership: a member of a settled rabble isn't offered Join either, and keeps Joined on screen", () => {
    expect(canJoinOrStart({ ...rabble, joinedByYou: true }, history(RESOLVED))).toBe(false);
  });

  it("always offers Join campaign, which has no problem updates", () => {
    expect(canJoinOrStart(campaign, [])).toBe(true);
  });

  it("follows canStartRabble on a problem", () => {
    expect(canJoinOrStart(problem, [])).toBe(true);
    expect(canJoinOrStart(problem, history(RESOLVED))).toBe(false);
    expect(canJoinOrStart({ ...problem, yourReport: true }, [])).toBe(false);
  });
});
