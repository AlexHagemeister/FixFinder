// The demo's seed data: fake Berkeley users with their problems, reports, rabbles, problem updates, and campaigns.
// scripts/seed-demo.ts writes it to the database (D1 fixfinder-demo). The app's screen tests serve the same data from a
// stand-in Worker (src/test/fake-worker.ts), so what the tests check is what the seeded demo shows.
//
// Plain data, importing only the update kinds from src/data/types.ts (which imports nothing), so both a Node script and
// the browser-side tests can load it.
//
// Every date is counted back from the day the data is loaded (daysAgo), so a fresh seed always looks fresh: ages read
// the same ("3 weeks ago") and a recent fix is still inside Near you's window for settled problems (#102).

import { RESOLVED, type ProblemUpdateKind } from "../src/data/types.ts";

/**
 * An ISO time `days` days before today, at `hour`:`minute` UTC (default 20:00, noon Pacific, so the date reads the same
 * across US timezones). Counted from the start of today's UTC day, so every row of one run gets the same anchor.
 */
export function daysAgo(days: number, hour = 20, minute = 0): string {
  const now = new Date();
  const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return new Date(start - days * 86_400_000 + (hour * 60 + minute) * 60_000).toISOString();
}

/** Fake users. The app shows only "Maya R.", never the full name or email. */
export const USERS = [
  { id: "seed-sam", name: "Sam Park" },
  { id: "seed-maya", name: "Maya Rodriguez" },
  { id: "seed-daniel", name: "Daniel Kim" },
  { id: "seed-priya", name: "Priya Shah" },
  { id: "seed-marcus", name: "Marcus Thompson" },
  { id: "seed-aisha", name: "Aisha Bello" },
  { id: "seed-tom", name: "Tom Hughes" },
  { id: "seed-lena", name: "Lena Ortiz" },
] as const;
export type UserId = (typeof USERS)[number]["id"];

/** Seed photos: the photos in src/ui/parts/ (credited in src/ui/parts/CREDITS.md), stored once each and shared by every
 * row that uses them. */
export const PHOTOS = [
  "bus-shelter", "bus-shelter-glass", "graffiti", "pothole", "pothole-curb", "sidewalk", "sidewalk-root", "street-sign", "street-sign-fixed",
  "streetlight",
] as const;
export type PhotoName = (typeof PHOTOS)[number];
export const photoId = (name: PhotoName) => `seed-photo-${name}`;

export const PUBLIC_WORKS = {
  responsibleParty: "Berkeley Public Works",
  source: { name: "City of Berkeley Public Works", url: "https://berkeleyca.gov/city-services/streets-sidewalks-sewers-and-utilities" },
};
export const AC_TRANSIT = { responsibleParty: "AC Transit", source: { name: "AC Transit", url: "https://www.actransit.org/contact-us" } };

export function intersection(road: string, latitude: number, longitude: number) {
  return { latitude, longitude, accuracyMeters: null, address: { road, city: "Berkeley", state: "California" }, landmarks: [] as string[] };
}

export interface SeedReport {
  id: string;
  by: UserId;
  text: string;
  at: string;
  /** Its own photo; omitted means it reused the rabble's. */
  photo?: PhotoName;
}

export interface SeedProblem {
  id: string;
  description: string;
  location: string;
  detail: ReturnType<typeof intersection>;
  photo: PhotoName;
  party: typeof PUBLIC_WORKS;
  /** Oldest first. The first is the original report; its author reported the problem. */
  reports: SeedReport[];
  rabble?: { startedBy: UserId; at: string; members: UserId[] };
  updates: { id: string; kind: ProblemUpdateKind; text: string; at: string; photo?: PhotoName }[];
}

// Sam Park has the fullest account: the Shattuck pothole and Hearst street sign reports, the streetlight's first report,
// and memberships in the bus shelter rabble and the restrooms campaign, so signing in as seed-sam (DEVELOPING.md, the local
// test session) shows a full Home and My activity.
export const PROBLEMS: SeedProblem[] = [
  {
    id: "university-bus-shelter",
    description: "Bus shelter smashed",
    location: "University & Milvia",
    detail: intersection("University Avenue", 37.8718, -122.2709),
    photo: "bus-shelter",
    party: AC_TRANSIT,
    reports: [
      { id: "seed-report-shelter-1", by: "seed-maya", text: "Glass panel of the bus shelter is smashed. Shards all over the bench and sidewalk.", at: daysAgo(5), photo: "bus-shelter" },
      { id: "seed-report-shelter-2", by: "seed-daniel", text: "Still broken this morning. Kids were sitting on the bench next to the glass.", at: daysAgo(4), photo: "bus-shelter-glass" },
    ],
    rabble: { startedBy: "seed-daniel", at: daysAgo(4, 20, 5), members: ["seed-daniel", "seed-maya", "seed-sam"] },
    updates: [{ id: "seed-update-shelter-1", kind: "still-there", text: "Broken glass is still on the bench.", at: daysAgo(4) }],
  },
  {
    id: "telegraph-streetlight",
    description: "Streetlight out",
    location: "Telegraph & Dwight",
    detail: intersection("Telegraph Avenue", 37.86499, -122.25836),
    photo: "streetlight",
    party: PUBLIC_WORKS,
    reports: [
      { id: "seed-report-light-1", by: "seed-sam", text: "Streetlight on the corner of Telegraph and Dwight is out. Whole block is dark at night.", at: daysAgo(23), photo: "streetlight" },
      { id: "seed-report-light-2", by: "seed-priya", text: "Light pole outside the cafe hasn't worked all week. Feels unsafe walking home.", at: daysAgo(20) },
      { id: "seed-report-light-3", by: "seed-marcus", text: "Streetlight still out. The one across the street flickers too.", at: daysAgo(15) },
    ],
    rabble: {
      startedBy: "seed-priya",
      at: daysAgo(20, 20, 5),
      members: ["seed-priya", "seed-sam", "seed-marcus", "seed-aisha", "seed-tom", "seed-lena", "seed-maya"],
    },
    updates: [{ id: "seed-update-light-1", kind: "still-there", text: "The streetlight was out again last night.", at: daysAgo(15) }],
  },
  {
    id: "shattuck-pothole",
    description: "Pothole",
    location: "2160 Shattuck Ave",
    detail: intersection("Shattuck Avenue", 37.8697, -122.2681),
    photo: "pothole",
    party: PUBLIC_WORKS,
    reports: [
      {
        id: "shattuck-pothole",
        by: "seed-sam",
        text: "There is a deep pothole in the right lane in front of 2160 Shattuck Ave, about two feet across. Cars swerve around it, and it fills with water when it rains.",
        at: daysAgo(23),
        photo: "pothole",
      },
    ],
    updates: [{ id: "seed-update-pothole-1", kind: "still-there", text: "The pothole still fills with water after rain.", at: daysAgo(19) }],
  },
  {
    id: "hearst-street-sign",
    description: "Fallen street sign",
    location: "Hearst Ave & Oxford St",
    detail: intersection("Hearst Avenue", 37.8744, -122.2661),
    photo: "street-sign",
    party: PUBLIC_WORKS,
    reports: [
      {
        id: "hearst-street-sign",
        by: "seed-sam",
        text: "The Hearst Ave street sign has fallen off its post on the northeast corner of Oxford St and is lying on the ground. The street is hard to find at night without it.",
        at: daysAgo(11),
        photo: "street-sign",
      },
    ],
    updates: [{ id: "seed-update-sign-1", kind: RESOLVED, text: "The street sign is back on its post.", at: daysAgo(2), photo: "street-sign-fixed" }],
  },
  {
    id: "shattuck-rose-pothole",
    description: "Pothole in the bike lane",
    location: "Shattuck & Rose",
    detail: intersection("Shattuck Avenue", 37.88187, -122.270116),
    photo: "pothole",
    party: PUBLIC_WORKS,
    reports: [
      { id: "seed-report-rose-1", by: "seed-aisha", text: "Deep pothole in the northbound bike lane on Shattuck just past Rose. Had to swerve into traffic.", at: daysAgo(6), photo: "pothole" },
      { id: "seed-report-rose-2", by: "seed-tom", text: "Same pothole, it's wider now. Someone put a cone in it.", at: daysAgo(4), photo: "pothole-curb" },
    ],
    rabble: { startedBy: "seed-tom", at: daysAgo(4, 20, 5), members: ["seed-tom", "seed-aisha", "seed-maya", "seed-daniel"] },
    updates: [{ id: "seed-update-rose-1", kind: "still-there", text: "Someone put a cone beside the pothole.", at: daysAgo(4) }],
  },
  {
    id: "vine-sidewalk",
    description: "Sidewalk lifted by roots",
    location: "Vine & Walnut",
    detail: intersection("Vine Street", 37.88032, -122.26832),
    photo: "sidewalk",
    party: PUBLIC_WORKS,
    reports: [
      { id: "seed-report-vine-1", by: "seed-lena", text: "A sidewalk slab on Vine near Walnut is pushed up about three inches by a tree root.", at: daysAgo(11), photo: "sidewalk" },
      { id: "seed-report-vine-2", by: "seed-priya", text: "Tripped here with a stroller. Hard to see at night.", at: daysAgo(9), photo: "sidewalk-root" },
    ],
    rabble: { startedBy: "seed-priya", at: daysAgo(9, 20, 5), members: ["seed-priya", "seed-lena"] },
    updates: [{ id: "seed-update-vine-1", kind: "still-there", text: "The raised slab is still hard to see at night.", at: daysAgo(9) }],
  },
  {
    id: "milvia-graffiti",
    description: "Graffiti by the bus stop",
    location: "Milvia & Allston",
    detail: intersection("Milvia Street", 37.8693, -122.2709),
    photo: "graffiti",
    party: PUBLIC_WORKS,
    reports: [
      { id: "seed-report-graffiti-1", by: "seed-lena", text: "Spray-painted tags cover the side wall next to the bus stop on Milvia at Allston.", at: daysAgo(23), photo: "graffiti" },
    ],
    updates: [
      { id: "seed-update-graffiti-1", kind: "note", text: "Someone washed part of the wall.", at: daysAgo(20) },
      { id: "seed-update-graffiti-2", kind: "still-there", text: "The tags are still visible on the wall beside the stop.", at: daysAgo(14) },
    ],
  },
];

export interface SeedCampaign {
  id: string;
  goal: string;
  location: string;
  latitude: number;
  longitude: number;
  startedBy: UserId;
  at: string;
  /** Besides the starter, with when they joined. */
  members: { user: UserId; at: string }[];
  comments: { id: string; by: UserId; text: string; at: string }[];
}

export const CAMPAIGNS: SeedCampaign[] = [
  {
    id: "civic-center-restrooms",
    goal: "Public restrooms open",
    location: "Civic Center Park",
    latitude: 37.8696,
    longitude: -122.2725,
    startedBy: "seed-marcus",
    at: daysAgo(27),
    members: [
      { user: "seed-aisha", at: daysAgo(19, 19) },
      { user: "seed-maya", at: daysAgo(14, 19) },
      { user: "seed-tom", at: daysAgo(7, 19) },
      { user: "seed-sam", at: daysAgo(6, 19) },
      { user: "seed-priya", at: daysAgo(5, 19) },
    ],
    comments: [
      { id: "seed-comment-restrooms-1", by: "seed-marcus", text: "There's nowhere to go during the farmers market. Daytime hours would be enough.", at: daysAgo(27) },
      { id: "seed-comment-restrooms-2", by: "seed-aisha", text: "I bring my kids to the playground every week. A changing table would help a lot.", at: daysAgo(19) },
      { id: "seed-comment-restrooms-3", by: "seed-maya", text: "People waiting for buses on MLK need this too.", at: daysAgo(14) },
      { id: "seed-comment-restrooms-4", by: "seed-tom", text: "Open 8 to 8 and keep them clean, that's all we're asking.", at: daysAgo(7) },
    ],
  },
  {
    id: "oakes-water-fountain",
    goal: "A drinking fountain at Oakes Field",
    location: "Oakes Field",
    latitude: 37.8865,
    longitude: -122.2702,
    startedBy: "seed-daniel",
    at: daysAgo(11),
    members: [
      { user: "seed-lena", at: daysAgo(10, 19) },
      { user: "seed-tom", at: daysAgo(8, 19) },
    ],
    comments: [
      { id: "seed-comment-oakes-1", by: "seed-daniel", text: "A water refill station would help people using the field on hot days.", at: daysAgo(11) },
    ],
  },
];
