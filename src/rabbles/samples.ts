// Sample problems, rabbles, and campaigns for My reports and their pages (issue #44), from the #44 mockup. None of it
// is real: there are no accounts or shared database yet, so every place that shows it says so.
// GLOSSARY.md: a problem is one person's report; a rabble is everyone behind one problem; a campaign is a group of
// people behind something a place is missing.

import type { FeedKind, ReportStatusName } from "../ui/index.ts";

/** One thing a member wrote: a report for a rabble or problem, a note on why they joined for a campaign. */
export interface MemberPost {
  text: string;
  when: string;
  /** True for the user's own. */
  yours?: boolean;
}

export interface SampleItem {
  id: string;
  kind: FeedKind;
  title: string;
  place: string;
  /** A word for the photo placeholder, or "pin" for a campaign with no photo. */
  thumb: string;
  photos?: number;
  /** People in a rabble or campaign. A problem has none yet. */
  joined?: number;
  joinedByYou: boolean;
  /** The user's own report's status, when one of the reports is theirs. */
  yourReportStatus?: ReportStatusName;
  posts: MemberPost[];
}

export const SAMPLE_ITEMS: SampleItem[] = [
  {
    id: "university-bus-shelter",
    kind: "Rabble",
    title: "Bus shelter glass smashed, with shards on the bench",
    place: "University & Milvia",
    thumb: "Bus shelter",
    photos: 2,
    joined: 2,
    joinedByYou: true,
    posts: [
      { text: "Glass panel of the bus shelter is smashed. Shards all over the bench and sidewalk.", when: "Nov 30" },
      { text: "Still broken this morning. Kids were sitting on the bench next to the glass.", when: "Dec 1" },
    ],
  },
  {
    id: "telegraph-streetlight",
    kind: "Rabble",
    title: "Streetlight out for a week, whole block is dark",
    place: "Telegraph & Dwight",
    thumb: "Streetlight",
    photos: 7,
    joined: 7,
    joinedByYou: true,
    yourReportStatus: "Received",
    posts: [
      { text: "Streetlight on the corner of Telegraph and Dwight is out. Whole block is dark at night.", when: "Nov 12", yours: true },
      { text: "Light pole outside the cafe hasn't worked all week. Feels unsafe walking home.", when: "Nov 15" },
      { text: "Streetlight still out. The one across the street flickers too.", when: "Nov 20" },
    ],
  },
  {
    id: "civic-center-restrooms",
    kind: "Campaign",
    title: "Public restrooms at Civic Center Park, open during the day",
    place: "Civic Center Park",
    thumb: "pin",
    joined: 34,
    joinedByYou: true,
    posts: [
      { text: "There's nowhere to go during the farmers market. Daytime hours would be enough.", when: "Nov 8" },
      { text: "I bring my kids to the playground every week. A changing table would help a lot.", when: "Nov 16" },
      { text: "People waiting for buses on MLK need this too.", when: "Nov 21" },
      { text: "Open 8 to 8 and keep them clean, that's all we're asking.", when: "Nov 28" },
    ],
  },
  {
    id: "hearst-street-sign",
    kind: "Problem",
    title: "Street sign missing at the corner, only the post is left",
    place: "Hearst & Oxford",
    thumb: "Street sign",
    joinedByYou: false,
    yourReportStatus: "Resolved",
    posts: [{ text: "The Hearst Ave street sign is gone from the post on the northeast corner. Hard to find the street at night.", when: "Oct 28", yours: true }],
  },
];

export function findItem(kind: FeedKind, id: string | undefined): SampleItem | undefined {
  return SAMPLE_ITEMS.find((item) => item.kind === kind && item.id === id);
}

/** The page path for an item: /rabble/…, /campaign/…, or /problem/…. */
export function itemPath(item: SampleItem): string {
  return `/${item.kind.toLowerCase()}/${item.id}`;
}
