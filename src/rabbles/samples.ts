// Sample problems, rabbles, and campaigns for My reports and their pages (issue #44), from the #44 mockup, plus the
// user's own two reports from Home. None of it
// is real: there are no accounts or shared database yet, so every place that shows it says so.
// GLOSSARY.md: a problem is one person's report; a rabble is everyone behind one problem; a campaign is a group of
// people behind something a place is missing.

import type { FeedKind, ReportStatusName } from "../ui/index.ts";
import type { LocationDetail } from "../location/location-detail.ts";
import busShelterPhoto from "../ui/parts/bus-shelter.webp";
import graffitiPhoto from "../ui/parts/graffiti.webp";
import potholePhoto from "../ui/parts/pothole.webp";
import sidewalkPhoto from "../ui/parts/sidewalk.webp";
import streetSignPhoto from "../ui/parts/street-sign.webp";
import streetlightPhoto from "../ui/parts/streetlight.webp";

/** One thing a member wrote: a report for a rabble or problem, a note on why they joined for a campaign. */
export interface MemberPost {
  /** A made-up member name for the sample. The user's own posts have none. */
  name?: string;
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
  locationDetail?: LocationDetail;
  distanceMiles?: number;
  /** A photo's URL, a word for the photo placeholder, or "pin" for a campaign with no photo. */
  thumb: string;
  photos?: number;
  /** People in a rabble or campaign. A problem has none yet. */
  joined?: number;
  joinedByYou: boolean;
  /** The user's own report's status, when one of the reports is theirs. */
  yourReportStatus?: ReportStatusName;
  /** Who it went to, and where that stands: one detail per step reached (Submitted, Received, Resolved). */
  responsibleParty?: string;
  status?: ReportStatusName;
  statusDetails: string[];
  posts: MemberPost[];
}

// Approximate intersection pins for the sample problems, kept with the report instead of taken from the viewer's phone.
function berkeleyIntersection(road: string, latitude: number, longitude: number): LocationDetail {
  return { latitude, longitude, accuracyMeters: null, address: { road, city: "Berkeley", state: "California" }, landmarks: [] };
}

export const SAMPLE_ITEMS: SampleItem[] = [
  {
    id: "university-bus-shelter",
    kind: "Rabble",
    title: "Bus shelter smashed",
    place: "University & Milvia",
    locationDetail: berkeleyIntersection("University Avenue", 37.8718, -122.2709),
    thumb: busShelterPhoto,
    photos: 2,
    joined: 2,
    joinedByYou: true,
    responsibleParty: "AC Transit",
    status: "Submitted",
    statusDetails: ["Sent to AC Transit · Nov 30"],
    posts: [
      { name: "Maya R.", text: "Glass panel of the bus shelter is smashed. Shards all over the bench and sidewalk.", when: "Nov 30" },
      { name: "Daniel K.", text: "Still broken this morning. Kids were sitting on the bench next to the glass.", when: "Dec 1" },
    ],
  },
  {
    id: "telegraph-streetlight",
    kind: "Rabble",
    title: "Streetlight out",
    place: "Telegraph & Dwight",
    locationDetail: berkeleyIntersection("Telegraph Avenue", 37.86499, -122.25836),
    thumb: streetlightPhoto,
    photos: 7,
    joined: 7,
    joinedByYou: true,
    yourReportStatus: "Received",
    responsibleParty: "Berkeley Public Works",
    status: "Received",
    statusDetails: ["Sent to Berkeley Public Works · Nov 12", "Berkeley Public Works received it · Nov 14"],
    posts: [
      { text: "Streetlight on the corner of Telegraph and Dwight is out. Whole block is dark at night.", when: "Nov 12", yours: true },
      { name: "Priya S.", text: "Light pole outside the cafe hasn't worked all week. Feels unsafe walking home.", when: "Nov 15" },
      { name: "Marcus T.", text: "Streetlight still out. The one across the street flickers too.", when: "Nov 20" },
    ],
  },
  {
    id: "civic-center-restrooms",
    kind: "Campaign",
    title: "Public restrooms open",
    place: "Civic Center Park",
    thumb: "pin",
    joined: 34,
    joinedByYou: true,
    responsibleParty: "Berkeley Parks, Recreation & Waterfront",
    status: "Submitted",
    statusDetails: ["Sent to Berkeley Parks, Recreation & Waterfront · Nov 8"],
    posts: [
      { name: "Sofia L.", text: "There's nowhere to go during the farmers market. Daytime hours would be enough.", when: "Nov 8" },
      { name: "Jordan W.", text: "I bring my kids to the playground every week. A changing table would help a lot.", when: "Nov 16" },
      { name: "Elena G.", text: "People waiting for buses on MLK need this too.", when: "Nov 21" },
      { name: "Chris N.", text: "Open 8 to 8 and keep them clean, that's all we're asking.", when: "Nov 28" },
    ],
  },
  // The user's own reports: the same two as Home's Your latest report (src/screens/samples.ts, same ids). Each opens
  // its report detail page, not a problem page.
  {
    id: "shattuck-pothole",
    kind: "Problem",
    title: "Pothole",
    place: "2160 Shattuck Ave",
    thumb: potholePhoto,
    joinedByYou: false,
    yourReportStatus: "Received",
    responsibleParty: "Berkeley Public Works",
    status: "Received",
    statusDetails: ["Sent to Berkeley Public Works · Nov 12", "Berkeley Public Works received it · Nov 14"],
    posts: [{ text: "There is a deep pothole in the right lane in front of 2160 Shattuck Ave, about two feet across.", when: "Nov 12", yours: true }],
  },
  {
    id: "hearst-street-sign",
    kind: "Problem",
    title: "Missing street sign",
    place: "Hearst Ave & Oxford St",
    thumb: streetSignPhoto,
    joinedByYou: false,
    yourReportStatus: "Resolved",
    responsibleParty: "Berkeley Public Works",
    status: "Resolved",
    statusDetails: ["Sent to Berkeley Public Works · Oct 28", "Berkeley Public Works received it · Oct 30", "Berkeley Public Works marked it fixed · Nov 6"],
    posts: [{ text: "The Hearst Ave street sign is gone from the post on the northeast corner. Hard to find the street at night.", when: "Oct 28", yours: true }],
  },
];

// Sample items in Near you. They appear in My reports once the user joins or starts the group.
export const NEARBY_ITEMS: SampleItem[] = [
  {
    id: "shattuck-rose-pothole",
    kind: "Rabble",
    title: "Pothole in the bike lane",
    place: "Shattuck & Rose",
    locationDetail: berkeleyIntersection("Shattuck Avenue", 37.88187, -122.270116),
    distanceMiles: 0.1,
    thumb: potholePhoto,
    photos: 4,
    joined: 4,
    joinedByYou: false,
    responsibleParty: "Berkeley Public Works",
    status: "Received",
    statusDetails: ["Sent to Berkeley Public Works · Nov 29", "Berkeley Public Works received it · Dec 1"],
    posts: [
      { name: "Aisha B.", text: "Deep pothole in the northbound bike lane on Shattuck just past Rose. Had to swerve into traffic.", when: "Nov 29" },
      { name: "Tom H.", text: "Same pothole, it's wider now. Someone put a cone in it.", when: "Dec 1" },
    ],
  },
  {
    id: "vine-sidewalk",
    kind: "Rabble",
    title: "Sidewalk lifted by roots",
    place: "Vine & Walnut",
    locationDetail: berkeleyIntersection("Vine Street", 37.88032, -122.26832),
    distanceMiles: 0.2,
    thumb: sidewalkPhoto,
    photos: 2,
    joined: 2,
    joinedByYou: false,
    responsibleParty: "Berkeley Public Works",
    status: "Submitted",
    statusDetails: ["Sent to Berkeley Public Works · Nov 24"],
    posts: [
      { name: "Lena O.", text: "A sidewalk slab on Vine near Walnut is pushed up about three inches by a tree root.", when: "Nov 24" },
      { name: "Sam P.", text: "Tripped here with a stroller. Hard to see at night.", when: "Nov 26" },
    ],
  },
  {
    id: "milvia-graffiti",
    kind: "Problem",
    title: "Graffiti by the bus stop",
    place: "Milvia & Allston",
    locationDetail: berkeleyIntersection("Milvia Street", 37.8693, -122.2709),
    distanceMiles: 0.3,
    thumb: graffitiPhoto,
    joinedByYou: false,
    responsibleParty: "Berkeley Public Works",
    status: "Submitted",
    statusDetails: ["Sent to Berkeley Public Works · Nov 12"],
    posts: [{ name: "Nina V.", text: "Spray-painted tags cover the side wall next to the bus stop on Milvia at Allston.", when: "Nov 12" }],
  },
  {
    id: "oakes-water-fountain",
    kind: "Campaign",
    title: "A drinking fountain at Oakes Field",
    place: "Oakes Field",
    distanceMiles: 0.4,
    thumb: "pin",
    joined: 8,
    joinedByYou: false,
    statusDetails: [],
    posts: [{ name: "Jordan W.", text: "A water refill station would help people using the field on hot days.", when: "Nov 24" }],
  },
];

export function findItem(kind: FeedKind, id: string | undefined): SampleItem | undefined {
  return [...SAMPLE_ITEMS, ...NEARBY_ITEMS].find((item) => item.kind === kind && item.id === id);
}

/** The user's own report, not yet part of a rabble: it opens as a report, on its report detail page. */
export function isOwnReport(item: SampleItem): boolean {
  return item.kind === "Problem" && item.posts.some((post) => post.yours);
}

/** The page path for an item: the user's own report's /reports/…, or /rabble/…, /campaign/…, or /problem/…. */
export function itemPath(item: SampleItem): string {
  if (isOwnReport(item)) return `/reports/${item.id}`;
  return `/${item.kind.toLowerCase()}/${item.id}`;
}
