import sampleGraffiti from "../ui/parts/graffiti.webp";
import samplePothole from "../ui/parts/pothole.webp";
import sampleSidewalk from "../ui/parts/sidewalk.webp";
import sampleStreetSign from "../ui/parts/street-sign.webp";
import sampleStreetSignFixed from "../ui/parts/street-sign-fixed.webp";

// Sample content for Home's sections, from the design-system prototype (design/system/prototype.html). None of it is
// real: it gives a feel for what could go there until reports are saved.

import type { ReportStatusName } from "../ui/index.ts";

export interface SampleReport {
  /** The report detail page's path is /reports/<id>. */
  id: string;
  category: string;
  photo?: string;
  location: string;
  responsibleParty: string;
  /** Where FixFinder found the responsible party. */
  source: { name: string; url: string };
  status: ReportStatusName;
  /** How many people reported this problem, the user included. More than one makes it a rabble. */
  people: number;
  /** Who reported it fixed, and when, once someone has (GLOSSARY.md, Report status). */
  fixed?: { by: string; when: string; photo?: string };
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
    status: "Submitted",
    people: 1,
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
    status: "Fixed",
    people: 1,
    fixed: { by: "Dana M.", when: "Nov 6", photo: sampleStreetSignFixed },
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
  if (report.status === "Fixed") return `${report.fixed?.by ?? "Someone"} reported it fixed.`;
  if (report.people > 1) return `${report.people} people reported it.`;
  return `Sent to ${report.responsibleParty}.`;
}

// Problems other people reported near the user. Each opens its own page (src/screens/Rabble.tsx); their posts and
// summaries are in src/rabbles/samples.ts under the same id.
export const SAMPLE_NEARBY = [
  { id: "shattuck-rose-pothole", kind: "Rabble" as const, category: "Pothole", location: "Shattuck Ave & Rose St", people: 4, when: "2 days ago", photo: samplePothole },
  { id: "vine-sidewalk", kind: "Rabble" as const, category: "Damaged sidewalk", location: "Vine St & Walnut St", people: 2, when: "last week", photo: sampleSidewalk },
];

export const SAMPLE_STILL_THERE = { id: "milvia-graffiti", kind: "Problem" as const, category: "Graffiti", location: "Milvia St & Allston Way", when: "3 weeks ago", photo: sampleGraffiti };
