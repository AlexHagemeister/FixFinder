import samplePothole from "../ui/parts/pothole.webp";
import sampleStreetSign from "../ui/parts/street-sign.webp";

// Sample content for Home's sections, from the design-system prototype (design/system/prototype.html). None of it is
// real: it gives a feel for what could go there until reports are saved.

export const REPORT_STATUSES = ["Submitted", "Received", "Resolved"] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export interface SampleReport {
  /** The report detail page's path is /reports/<id>. */
  id: string;
  category: string;
  photo?: string;
  location: string;
  responsibleParty: string;
  /** Where FixFinder found the responsible party. */
  source: { name: string; url: string };
  status: ReportStatus;
  /** One line per status reached, in order, for the report's status timeline. */
  statusDetails: string[];
  caseNumber?: string;
  /** The report text the user sent. */
  sent: string;
  when: string;
}

const PUBLIC_WORKS_SOURCE = { name: "City of Berkeley Public Works", url: "https://berkeleyca.gov/city-services/streets-sidewalks-sewers-and-utilities" };

export const SAMPLE_REPORTS: SampleReport[] = [
  {
    id: "shattuck-pothole",
    category: "Pothole",
    photo: samplePothole,
    location: "2160 Shattuck Ave",
    responsibleParty: "Berkeley Public Works",
    source: PUBLIC_WORKS_SOURCE,
    status: "Received",
    statusDetails: ["Sent to Berkeley Public Works · Nov 12", "Berkeley Public Works received it · Nov 14"],
    caseNumber: "311-482917",
    sent: "There is a deep pothole in the right lane in front of 2160 Shattuck Ave, about two feet across. Cars swerve around it, and it fills with water when it rains.",
    when: "Nov 12",
  },
  {
    id: "hearst-street-sign",
    category: "Missing street sign",
    photo: sampleStreetSign,
    location: "Hearst Ave & Oxford St",
    responsibleParty: "Berkeley Public Works",
    source: PUBLIC_WORKS_SOURCE,
    status: "Resolved",
    statusDetails: ["Sent to Berkeley Public Works · Oct 28", "Berkeley Public Works received it · Oct 30", "Berkeley Public Works marked it fixed · Nov 6"],
    caseNumber: "311-479305",
    sent: "The Hearst Ave street sign has fallen off its post on the northeast corner of Oxford St and is lying on the ground. The street is hard to find at night without it.",
    when: "Oct 28",
  },
];

export function findSampleReport(id: string | undefined): SampleReport | undefined {
  return SAMPLE_REPORTS.find((report) => report.id === id);
}

/** One line on where a report stands, in words a person would use. */
export function statusLine(report: SampleReport): string {
  switch (report.status) {
    case "Submitted":
      return `Sent to ${report.responsibleParty}. Waiting for them to receive it.`;
    case "Received":
      return `${report.responsibleParty} received it.`;
    case "Resolved":
      return `${report.responsibleParty} marked it fixed.`;
  }
}

// Problems other people reported near the user. Each opens its own page (src/screens/Rabble.tsx); their posts and
// summaries are in src/rabbles/samples.ts under the same id.
export const SAMPLE_NEARBY = [
  { id: "shattuck-rose-pothole", kind: "Rabble" as const, category: "Pothole", location: "Shattuck Ave & Rose St", people: 4, when: "2 days ago" },
  { id: "vine-sidewalk", kind: "Rabble" as const, category: "Damaged sidewalk", location: "Vine St & Walnut St", people: 2, when: "last week" },
];

export const SAMPLE_STILL_THERE = { id: "milvia-graffiti", kind: "Problem" as const, category: "Graffiti", location: "Milvia St & Allston Way", when: "3 weeks ago" };
