import { afterEach, describe, expect, it, vi } from "vitest";
import { isResolved } from "../src/data/types.ts";
import { CAMPAIGNS, PROBLEMS, daysAgo } from "./seed-data.ts";

describe("daysAgo", () => {
  afterEach(() => vi.useRealTimers());

  it("counts back from the start of today (UTC), at noon Pacific by default", () => {
    vi.useFakeTimers({ now: Date.parse("2026-12-05T03:30:00Z") });
    expect(daysAgo(0)).toBe("2026-12-05T20:00:00.000Z");
    expect(daysAgo(4)).toBe("2026-12-01T20:00:00.000Z");
    expect(daysAgo(4, 20, 5)).toBe("2026-12-01T20:05:00.000Z");
    expect(daysAgo(10, 19)).toBe("2026-11-25T19:00:00.000Z");
  });

  it("gives every row the same anchor however late in the day it runs", () => {
    vi.useFakeTimers({ now: Date.parse("2026-12-05T00:00:01Z") });
    const early = daysAgo(7);
    vi.setSystemTime(Date.parse("2026-12-05T23:59:59Z"));
    expect(daysAgo(7)).toBe(early);
  });
});

describe("the seed's dates", () => {
  const day = 86_400_000;
  const allDates = [
    ...PROBLEMS.flatMap((p) => [...p.reports.map((r) => r.at), ...p.updates.map((u) => u.at), ...(p.rabble ? [p.rabble.at] : [])]),
    ...CAMPAIGNS.flatMap((c) => [c.at, ...c.members.map((m) => m.at), ...c.comments.map((m) => m.at)]),
  ];

  it("are all in the past, in ISO form", () => {
    for (const at of allDates) {
      expect(at).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:00\.000Z$/);
      expect(Date.parse(at)).toBeLessThan(Date.now());
    }
  });

  it("leave the street sign's Resolved update inside Near you's 7-day window for settled problems, reported before it", () => {
    const sign = PROBLEMS.find((p) => p.id === "hearst-street-sign")!;
    const fix = sign.updates.find(isResolved)!;
    expect(Date.now() - Date.parse(fix.at)).toBeLessThan(7 * day);
    expect(Date.parse(sign.reports[0]!.at)).toBeLessThan(Date.parse(fix.at));
  });
});
