// Sums up a rabble, campaign, or problem: what its members wrote, across all their posts, so someone deciding whether
// to join (or a member checking back) doesn't have to read every one (issue #44, FixFinder's AI summary).
//
// Stand-in for now: it answers with a written sample after a short wait and spends nothing. The real version sends
// the posts to a language model through the Worker (an /api/summarize endpoint, its model in worker/models.ts) and
// returns the same shape. Until then every summary shows a Sample chip. The hand-written summaries match the demo
// seed's posts; an item with none, or with more or fewer posts than its summary was written for, gets a generic one
// built from its own posts, with the same Sample chip.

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

/**
 * A hand-written summary and the number of posts it was written from. The posts are the demo seed's
 * (scripts/seed-demo.ts): once someone adds a report or comment, the count differs and the item gets the generic
 * summary instead, so the summary never claims less than the page shows. `momentum` adds how many have joined, read
 * from the item itself, since joining is the demo's main action and changes the number all the time.
 */
type HandWritten = Written & { posts: number; momentum?: string };

// Written by hand to show what the model should return: one plain sentence, then the facts members agree on. Every
// fact matches the seeded posts; facts that come from problem updates (like "marked fixed") stay out, since a new
// update would make them false without changing the post count.
const STAND_IN_SUMMARIES: Record<string, HandWritten> = {
  "university-bus-shelter": {
    posts: 2,
    headline: "A glass panel of the bus shelter is smashed, and the shards are still on the bench where people sit.",
    points: [
      { label: "Why it matters", text: "One report saw kids sitting next to the broken glass." },
      { label: "How long", text: "First reported Nov 30. Still there Dec 1." },
    ],
  },
  "telegraph-streetlight": {
    posts: 3,
    headline: "People say a streetlight at the corner has been out for over a week, leaving the block dark at night.",
    points: [
      { label: "Why it matters", text: "One report says walking home feels unsafe." },
      { label: "Also mentioned", text: "The light across the street flickers." },
      { label: "How long", text: "First reported Nov 12. Newest report Nov 20." },
    ],
  },
  "civic-center-restrooms": {
    posts: 4,
    momentum: "since Nov 8",
    headline: "Members want restrooms at Civic Center Park open during the day, kept clean, with a changing table.",
    points: [
      { label: "Most asked for", text: "Open 8 to 8. One comment mentions the farmers market." },
      { label: "Who it helps", text: "Families at the playground and people waiting for buses on MLK." },
    ],
  },
  "shattuck-rose-pothole": {
    posts: 2,
    headline: "A deep pothole in the Shattuck bike lane past Rose is pushing cyclists into traffic, and it's getting wider.",
    points: [
      { label: "Why it matters", text: "One rider had to swerve into traffic to miss it." },
      { label: "How long", text: "First reported Nov 29. Wider by Dec 1." },
    ],
  },
  "vine-sidewalk": {
    posts: 2,
    headline: "Tree roots have pushed up a sidewalk slab on Vine near Walnut by about three inches.",
    points: [
      { label: "Why it matters", text: "Someone tripped with a stroller. It's hard to see at night." },
      { label: "How long", text: "First reported Nov 24. Newest report Nov 26." },
    ],
  },
  "milvia-graffiti": {
    posts: 1,
    headline: "Spray-painted tags cover the wall beside the bus stop on Milvia at Allston.",
    points: [{ label: "How long", text: "First reported Nov 12." }],
  },
  "oakes-water-fountain": {
    posts: 1,
    headline: "A member wants a drinking fountain or water refill station at Oakes Field for hot days.",
    points: [],
  },
  "hearst-street-sign": {
    posts: 1,
    headline: "The Hearst Ave street sign has fallen off its post on the northeast corner of Oxford and is lying on the ground.",
    points: [
      { label: "Why it matters", text: "The street is hard to find at night." },
      { label: "How long", text: "First reported Oct 28." },
    ],
  },
};

/** What a summary can read from an item: its posts, and for a problem or rabble how many reports it has in all. */
export type Summarizable = SampleItem & { reportCount?: number };

/**
 * How many posts the item has. A problem's reports count from `reportCount` where it is known, since the page leaves
 * the viewer's own later reports out of `posts`. A campaign has no reports, so its comments count.
 */
function postCount(item: Summarizable): number {
  return item.kind === "Campaign" ? item.posts.length : item.reportCount ?? item.posts.length;
}

/** "Nov 30", read in Berkeley time so a post sent in the evening keeps its day. */
function shortDate(when: string): string {
  return new Date(when).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Los_Angeles" });
}

/** The start of a post, cut at a word if it runs long. */
function excerpt(text: string, max = 110): string {
  const clean = text.trim().replace(/\s+/g, " ");
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max).replace(/\s+\S*$/, "")}...`;
}

/** A believable generic summary for an item the stand-in has nothing written for, built only from its own posts. */
export function genericSummary(item: SampleItem): Written {
  const count = item.posts.length;
  if (count === 0) return { headline: `No one has written about ${item.title} yet.`, points: [] };
  const noun = item.kind === "Campaign" ? "comment" : "report";
  const counted = `${count} ${count === 1 ? noun : `${noun}s`}`;
  const headline =
    item.kind === "Campaign"
      ? `Members are asking for ${item.title} at ${item.place}, in ${counted}.`
      : count === 1
        ? `A member reported ${item.title} at ${item.place}.`
        : `${counted.charAt(0).toUpperCase()}${counted.slice(1)} describe ${item.title} at ${item.place}.`;
  const byDate = [...item.posts].sort((a, b) => Date.parse(a.when) - Date.parse(b.when));
  const first = byDate[0]!;
  const newest = byDate[byDate.length - 1]!;
  const points: SummaryPoint[] = [{ label: "Also mentioned", text: `Most recent: "${excerpt(newest.text)}"` }];
  const started = shortDate(first.when);
  points.push({
    label: "How long",
    text: count === 1 ? `First reported ${started}.` : `First reported ${started}. Newest ${noun} ${shortDate(newest.when)}.`,
  });
  if (item.joined && item.kind !== "Problem") points.push({ label: "Momentum", text: `${item.joined} joined.` });
  return { headline, points };
}

/** A summary as kept: without its Momentum point, and `momentum` saying how to word it if it has one. */
type Kept = Written & { momentum?: string };

/**
 * The hand-written summary when it was written for as many posts as the item has now, or else the generic one. The
 * Momentum point is added from the current joined count each time it is shown, so joining doesn't restart the
 * summary, and a join taken back shows the right number.
 */
function written(item: Summarizable): Kept {
  const hand = STAND_IN_SUMMARIES[item.id];
  if (hand && hand.posts === postCount(item)) {
    return { headline: hand.headline, points: hand.points, ...(hand.momentum ? { momentum: ` ${hand.momentum}` } : {}) };
  }
  const generic = genericSummary(item);
  return {
    headline: generic.headline,
    points: generic.points.filter((point) => point.label !== "Momentum"),
    ...(item.kind === "Problem" ? {} : { momentum: "" }),
  };
}

function withMomentum(done: Kept, item: Summarizable): Summary {
  const points = done.momentum !== undefined && item.joined
    ? [...done.points, { label: "Momentum", text: `${item.joined} joined${done.momentum}.` }]
    : done.points;
  return { outcome: "summarized", headline: done.headline, points, sample: true };
}

// A summary is kept once made, so opening the page again shows it straight away and costs nothing. It is kept by id
// and post count, so a new report or comment gets a new summary instead of the old one.
const kept = new Map<string, Kept>();

function keyFor(item: Summarizable): string {
  return `${item.id}#${postCount(item)}`;
}

export function keptSummary(item: Summarizable): Summary | undefined {
  const done = kept.get(keyFor(item));
  return done && withMomentum(done, item);
}

/** `fail` makes the stand-in answer as if the summarizer were unreachable, to show that state. */
export async function summarize(item: Summarizable, { fail = false } = {}): Promise<Summary> {
  const done = keptSummary(item);
  if (done) return done;
  await new Promise((resolve) => setTimeout(resolve, STAND_IN_DELAY_MS));
  if (fail) return { outcome: "unreachable" };
  const made = written(item);
  kept.set(keyFor(item), made);
  return withMomentum(made, item);
}
