import { describe, expect, it } from "vitest";
import { canStartRabble, hasYourReport, isOwnReport, type FiledRabbleReport, type SessionItem } from "./items.ts";

const problem: SessionItem = { id: "p", kind: "Problem", title: "Pothole", place: "Here", thumb: "pothole", joinedByYou: false, posts: [] };

describe("canStartRabble", () => {
  it("offers Start a rabble on a problem someone else reported", () => {
    expect(canStartRabble(problem)).toBe(true);
  });

  it("does not on the user's own report, known from a feed card's summary or from its loaded posts", () => {
    expect(isOwnReport({ ...problem, yourReport: true })).toBe(true);
    expect(canStartRabble({ ...problem, yourReport: true })).toBe(false);
    expect(canStartRabble({ ...problem, posts: [{ text: "x", when: "Nov 1", yours: true }] })).toBe(false);
  });

  it("is only for problems", () => {
    expect(canStartRabble({ ...problem, kind: "Rabble" })).toBe(false);
    expect(canStartRabble({ ...problem, kind: "Campaign" })).toBe(false);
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
