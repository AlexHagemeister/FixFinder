import sampleGraffiti from "../ui/parts/graffiti.webp";
import samplePothole from "../ui/parts/pothole.webp";
import sampleStreetSign from "../ui/parts/street-sign.webp";
import sampleStreetSignFixed from "../ui/parts/street-sign-fixed.webp";

// Sample content for Home's sections, from the design-system prototype (design/system/prototype.html). None of it is
// real: it gives a feel for what could go there until reports are saved.

export interface ReportEntry {
  /** The report detail page's path is /reports/<id>. */
  id: string;
  problemId?: string;
  category: string;
  photo?: string;
  location: string;
  responsibleParty: string;
  /** Where FixFinder found the responsible party. */
  source: { name: string; url: string };
  caseNumber?: string;
  /** The report text the user sent. */
  sent: string;
  when: string;
}

const PUBLIC_WORKS_SOURCE = { name: "City of Berkeley Public Works", url: "https://berkeleyca.gov/city-services/streets-sidewalks-sewers-and-utilities" };

export const SAMPLE_REPORTS: ReportEntry[] = [
  {
    id: "shattuck-pothole",
    category: "Pothole",
    photo: samplePothole,
    location: "2160 Shattuck Ave",
    responsibleParty: "Berkeley Public Works",
    source: PUBLIC_WORKS_SOURCE,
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
    caseNumber: "311-479305",
    sent: "The Hearst Ave street sign has fallen off its post on the northeast corner of Oxford St and is lying on the ground. The street is hard to find at night without it.",
    when: "Oct 28",
  },
];

export function findSampleReport(id: string | undefined): ReportEntry | undefined {
  return SAMPLE_REPORTS.find((report) => report.id === id);
}

export function submittedLine(report: ReportEntry) {
  return `Sent to ${report.responsibleParty} · ${report.when}`;
}

export const SAMPLE_STILL_THERE = { id: "milvia-graffiti", kind: "Problem" as const, category: "Graffiti", location: "Milvia St & Allston Way", when: "3 weeks ago", photo: sampleGraffiti };
