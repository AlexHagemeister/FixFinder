import { describe, expect, it } from "vitest";
import { canStartRabble, isOwnReport, type SessionItem } from "./items.ts";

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
