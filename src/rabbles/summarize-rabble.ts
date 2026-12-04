// Sums up a rabble, campaign, or problem: what its members wrote, across all their posts, so someone deciding whether
// to join (or a member checking back) doesn't have to read every one (issue #44, FixFinder's AI summary).
//
// Stand-in for now: it answers with a written sample after a short wait and spends nothing. The real version sends
// the posts to a language model through the Worker (an /api/summarize endpoint, its model in worker/models.ts) and
// returns the same shape. Until then every summary shows a Sample chip.

import type { SampleItem } from "./samples.ts";

/** One fact the summary pulls out of the posts, like how long the problem has been there. */
export interface SummaryPoint {
  label: string;
  text: string;
}

export type Summary =
  /** `sample` is true when it came from the stand-in, not a model. */
  | { outcome: "summarized"; headline: string; points: SummaryPoint[]; sample: boolean }
  /** The summarizer could not be reached or gave no usable answer. The page still works without it. */
  | { outcome: "unreachable" };

/** How long the stand-in pretends to read, so the page shows the step. */
const STAND_IN_DELAY_MS = 1400;

type Written = { headline: string; points: SummaryPoint[] };

// Written by hand to show what the model should return: one plain sentence, then the facts members agree on.
const STAND_IN_SUMMARIES: Record<string, Written> = {
  "university-bus-shelter": {
    headline: "A glass panel of the bus shelter is smashed, and the shards are still on the bench where people sit.",
    points: [
      { label: "Why it matters", text: "One report saw kids sitting next to the broken glass." },
      { label: "How long", text: "First reported Nov 30. Still there Dec 1." },
    ],
  },
  "telegraph-streetlight": {
    headline: "People say a streetlight at the corner has been out for over a week, leaving the block dark at night.",
    points: [
      { label: "Why it matters", text: "Two reports say walking home feels unsafe." },
      { label: "Also mentioned", text: "The light across the street flickers." },
      { label: "How long", text: "First reported Nov 12. Newest report Nov 20." },
    ],
  },
  "civic-center-restrooms": {
    headline: "Members want restrooms at Civic Center Park open during the day, kept clean, with a changing table.",
    points: [
      { label: "Most asked for", text: "Open 8 AM to 8 PM. Two notes mention the farmers market." },
      { label: "Who it helps", text: "Families at the playground and people waiting for buses on MLK." },
      { label: "Momentum", text: "34 joined since Nov 8." },
    ],
  },
  "shattuck-rose-pothole": {
    headline: "A deep pothole in the Shattuck bike lane past Rose is pushing cyclists into traffic, and it's getting wider.",
    points: [
      { label: "Why it matters", text: "One rider had to swerve into traffic to miss it." },
      { label: "How long", text: "First reported Nov 29. Wider by Dec 1." },
    ],
  },
  "vine-sidewalk": {
    headline: "Tree roots have pushed up a sidewalk slab on Vine near Walnut by about three inches.",
    points: [
      { label: "Why it matters", text: "Someone tripped with a stroller. It's hard to see at night." },
      { label: "How long", text: "First reported Nov 24." },
    ],
  },
  "milvia-graffiti": {
    headline: "Spray-painted tags cover the wall beside the bus stop on Milvia at Allston.",
    points: [{ label: "How long", text: "Reported Nov 12. Nobody has said it's gone." }],
  },
  "oakes-water-fountain": {
    headline: "A member wants a drinking fountain or water refill station at Oakes Field for hot days.",
    points: [],
  },
  "hearst-street-sign": {
    headline: "The Hearst Ave street sign is missing from its post on the northeast corner of Oxford.",
    points: [
      { label: "Why it matters", text: "The street is hard to find at night." },
      { label: "Where it stands", text: "Reported Oct 28. Marked fixed." },
    ],
  },
};

// A summary is kept once made, so opening the page again shows it straight away and costs nothing.
const kept = new Map<string, Summary>();

export function keptSummary(item: SampleItem): Summary | undefined {
  return kept.get(item.id);
}

/** `fail` makes the stand-in answer as if the summarizer were unreachable, to show that state. */
export async function summarize(item: SampleItem, { fail = false } = {}): Promise<Summary> {
  const done = kept.get(item.id);
  if (done) return done;
  await new Promise((resolve) => setTimeout(resolve, STAND_IN_DELAY_MS));
  const written = STAND_IN_SUMMARIES[item.id];
  if (fail || !written) return { outcome: "unreachable" };
  const summary: Summary = { outcome: "summarized", ...written, sample: true };
  kept.set(item.id, summary);
  return summary;
}
