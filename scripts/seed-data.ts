// The demo's seed data: fake Berkeley users with their problems, reports, rabbles, problem updates, and campaigns.
// scripts/seed-demo.ts writes it to the database (D1 fixfinder-demo). The app's screen tests serve the same data from a
// stand-in Worker (src/test/fake-worker.ts), so what the tests check is what the seeded demo shows.
//
// Plain data with no imports, so both a Node script and the browser-side tests can load it.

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
  updates: { id: string; kind: "still-there" | "gone" | "note" | "fixed"; text: string; at: string; photo?: PhotoName }[];
}

// Sam Park has the fullest account: the Shattuck pothole and Hearst street sign reports, the streetlight's first report,
// and memberships in the bus shelter rabble and the restrooms campaign, so signing in as seed-sam (README, the local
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
      { id: "seed-report-shelter-1", by: "seed-maya", text: "Glass panel of the bus shelter is smashed. Shards all over the bench and sidewalk.", at: "2026-11-30T20:00:00Z", photo: "bus-shelter" },
      { id: "seed-report-shelter-2", by: "seed-daniel", text: "Still broken this morning. Kids were sitting on the bench next to the glass.", at: "2026-12-01T20:00:00Z", photo: "bus-shelter-glass" },
    ],
    rabble: { startedBy: "seed-daniel", at: "2026-12-01T20:05:00Z", members: ["seed-daniel", "seed-maya", "seed-sam"] },
    updates: [{ id: "seed-update-shelter-1", kind: "still-there", text: "Broken glass is still on the bench.", at: "2026-12-01T20:00:00Z" }],
  },
  {
    id: "telegraph-streetlight",
    description: "Streetlight out",
    location: "Telegraph & Dwight",
    detail: intersection("Telegraph Avenue", 37.86499, -122.25836),
    photo: "streetlight",
    party: PUBLIC_WORKS,
    reports: [
      { id: "seed-report-light-1", by: "seed-sam", text: "Streetlight on the corner of Telegraph and Dwight is out. Whole block is dark at night.", at: "2026-11-12T20:00:00Z", photo: "streetlight" },
      { id: "seed-report-light-2", by: "seed-priya", text: "Light pole outside the cafe hasn't worked all week. Feels unsafe walking home.", at: "2026-11-15T20:00:00Z" },
      { id: "seed-report-light-3", by: "seed-marcus", text: "Streetlight still out. The one across the street flickers too.", at: "2026-11-20T20:00:00Z" },
    ],
    rabble: {
      startedBy: "seed-priya",
      at: "2026-11-15T20:05:00Z",
      members: ["seed-priya", "seed-sam", "seed-marcus", "seed-aisha", "seed-tom", "seed-lena", "seed-maya"],
    },
    updates: [{ id: "seed-update-light-1", kind: "still-there", text: "The streetlight was out again last night.", at: "2026-11-20T20:00:00Z" }],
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
        at: "2026-11-12T20:00:00Z",
        photo: "pothole",
      },
    ],
    updates: [{ id: "seed-update-pothole-1", kind: "still-there", text: "The pothole still fills with water after rain.", at: "2026-11-16T20:00:00Z" }],
  },
  {
    id: "hearst-street-sign",
    description: "Missing street sign",
    location: "Hearst Ave & Oxford St",
    detail: intersection("Hearst Avenue", 37.8744, -122.2661),
    photo: "street-sign",
    party: PUBLIC_WORKS,
    reports: [
      {
        id: "hearst-street-sign",
        by: "seed-sam",
        text: "The Hearst Ave street sign has fallen off its post on the northeast corner of Oxford St and is lying on the ground. The street is hard to find at night without it.",
        at: "2026-10-28T20:00:00Z",
        photo: "street-sign",
      },
    ],
    updates: [{ id: "seed-update-sign-1", kind: "fixed", text: "The street sign is back on its post.", at: "2026-11-06T20:00:00Z", photo: "street-sign-fixed" }],
  },
  {
    id: "shattuck-rose-pothole",
    description: "Pothole in the bike lane",
    location: "Shattuck & Rose",
    detail: intersection("Shattuck Avenue", 37.88187, -122.270116),
    photo: "pothole",
    party: PUBLIC_WORKS,
    reports: [
      { id: "seed-report-rose-1", by: "seed-aisha", text: "Deep pothole in the northbound bike lane on Shattuck just past Rose. Had to swerve into traffic.", at: "2026-11-29T20:00:00Z", photo: "pothole" },
      { id: "seed-report-rose-2", by: "seed-tom", text: "Same pothole, it's wider now. Someone put a cone in it.", at: "2026-12-01T20:00:00Z", photo: "pothole-curb" },
    ],
    rabble: { startedBy: "seed-tom", at: "2026-12-01T20:05:00Z", members: ["seed-tom", "seed-aisha", "seed-maya", "seed-daniel"] },
    updates: [{ id: "seed-update-rose-1", kind: "still-there", text: "Someone put a cone beside the pothole.", at: "2026-12-01T20:00:00Z" }],
  },
  {
    id: "vine-sidewalk",
    description: "Sidewalk lifted by roots",
    location: "Vine & Walnut",
    detail: intersection("Vine Street", 37.88032, -122.26832),
    photo: "sidewalk",
    party: PUBLIC_WORKS,
    reports: [
      { id: "seed-report-vine-1", by: "seed-lena", text: "A sidewalk slab on Vine near Walnut is pushed up about three inches by a tree root.", at: "2026-11-24T20:00:00Z", photo: "sidewalk" },
      { id: "seed-report-vine-2", by: "seed-priya", text: "Tripped here with a stroller. Hard to see at night.", at: "2026-11-26T20:00:00Z", photo: "sidewalk-root" },
    ],
    rabble: { startedBy: "seed-priya", at: "2026-11-26T20:05:00Z", members: ["seed-priya", "seed-lena"] },
    updates: [{ id: "seed-update-vine-1", kind: "still-there", text: "The raised slab is still hard to see at night.", at: "2026-11-26T20:00:00Z" }],
  },
  {
    id: "milvia-graffiti",
    description: "Graffiti by the bus stop",
    location: "Milvia & Allston",
    detail: intersection("Milvia Street", 37.8693, -122.2709),
    photo: "graffiti",
    party: PUBLIC_WORKS,
    reports: [
      { id: "seed-report-graffiti-1", by: "seed-lena", text: "Spray-painted tags cover the side wall next to the bus stop on Milvia at Allston.", at: "2026-11-12T20:00:00Z", photo: "graffiti" },
    ],
    updates: [
      { id: "seed-update-graffiti-1", kind: "note", text: "Someone washed part of the wall.", at: "2026-11-15T20:00:00Z" },
      { id: "seed-update-graffiti-2", kind: "still-there", text: "The tags are still visible on the wall beside the stop.", at: "2026-11-21T20:00:00Z" },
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
    at: "2026-11-08T20:00:00Z",
    members: [
      { user: "seed-aisha", at: "2026-11-16T19:00:00Z" },
      { user: "seed-maya", at: "2026-11-21T19:00:00Z" },
      { user: "seed-tom", at: "2026-11-28T19:00:00Z" },
      { user: "seed-sam", at: "2026-11-29T19:00:00Z" },
      { user: "seed-priya", at: "2026-11-30T19:00:00Z" },
    ],
    comments: [
      { id: "seed-comment-restrooms-1", by: "seed-marcus", text: "There's nowhere to go during the farmers market. Daytime hours would be enough.", at: "2026-11-08T20:00:00Z" },
      { id: "seed-comment-restrooms-2", by: "seed-aisha", text: "I bring my kids to the playground every week. A changing table would help a lot.", at: "2026-11-16T20:00:00Z" },
      { id: "seed-comment-restrooms-3", by: "seed-maya", text: "People waiting for buses on MLK need this too.", at: "2026-11-21T20:00:00Z" },
      { id: "seed-comment-restrooms-4", by: "seed-tom", text: "Open 8 to 8 and keep them clean, that's all we're asking.", at: "2026-11-28T20:00:00Z" },
    ],
  },
  {
    id: "oakes-water-fountain",
    goal: "A drinking fountain at Oakes Field",
    location: "Oakes Field",
    latitude: 37.8865,
    longitude: -122.2702,
    startedBy: "seed-daniel",
    at: "2026-11-24T20:00:00Z",
    members: [
      { user: "seed-lena", at: "2026-11-25T19:00:00Z" },
      { user: "seed-tom", at: "2026-11-27T19:00:00Z" },
    ],
    comments: [
      { id: "seed-comment-oakes-1", by: "seed-daniel", text: "A water refill station would help people using the field on hot days.", at: "2026-11-24T20:00:00Z" },
    ],
  },
];
