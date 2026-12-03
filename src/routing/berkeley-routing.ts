// The Berkeley routing table: each responsible party, its reporting channels with their sources, and for each kind of
// problem (in each context) which party FixFinder routes the report to and which channel it uses.
//
// Built from the #29 sheet (Agencies and Channels tabs, checked against each party's own pages on 2026-11-24). This
// file is now the source of truth; see docs/berkeley-test-cases.md. Data only: the lookup that uses it is #26.
//
// The sheet's "intake" column is `namedForProblem` here: true when the party's own page names that email for
// reporting this kind of problem, false when it is just a department inbox.

/** The kinds of problem the table routes. A plain id, not the description the user sees. */
export type ProblemKind =
  | "pothole"
  | "broken-sidewalk"
  | "illegal-dumping"
  | "graffiti"
  | "street-flooding"
  | "abandoned-vehicle"
  | "dead-animal"
  | "freeway-fire-or-crash"
  | "building-damage"
  | "creek-spill"
  | "scooter-blocking-path"
  | "crime-or-medical-emergency"
  | "station-equipment-broken"
  | "bus-shelter-damage"
  | "water-main-break"
  | "downed-power-line"
  | "fallen-tree"
  | "streetlight-damaged"
  | "overflowing-litter-can"
  | "trail-damage"
  | "missed-trash-collection"
  | "property-crime"
  | "power-outage";

/** Where the problem is, as far as routing cares: who owns the ground it is on. */
export type Context =
  | "city-street"
  | "state-highway"
  | "interstate"
  | "uc-campus"
  | "bart-station"
  | "bus-stop"
  | "downtown-pbid"
  | "solano-bid"
  | "regional-park";

export type ChannelKind = "email" | "form" | "app" | "text" | "phone";

export interface Channel {
  /** Unique across the whole table. */
  id: string;
  kind: ChannelKind;
  /** One bare address, URL, number, or app name. Qualifiers go in `detail`. */
  value: string;
  /** What the channel is for, from the party's page. */
  for: string;
  /** Email only: the party's own page names this address for reporting this kind of problem (the sheet's "intake"). */
  namedForProblem?: boolean;
  /** The kinds of problem this channel takes. Absent: any problem the party handles. */
  problems?: readonly ProblemKind[];
  /** Kinds of problem the party's pages send elsewhere, so this channel never takes them. */
  notFor?: readonly ProblemKind[];
  /** The party's own page labels it emergency, urgent, dispatch, or 24/7. Used only for emergencies. */
  emergencyLine?: boolean;
  /**
   * Not confirmed on the party's page, or the page turned out not to be what the channel says (a "form" with no form
   * on it). The rule never picks it.
   */
  unverified?: boolean;
  /**
   * Online portals only: what the user has to do on the page the link opens to reach the right form, in words for the
   * screen (one short sentence or two, naming what the page itself shows). The portal handoff shows it as a step on
   * Check the report. Absent: the page needs nothing special, and the handoff's general step stands. Each one says
   * what the page showed at phone width on 2026-12-02 (#53's check, listed in PR 55); a page that changes needs its
   * step checked again.
   */
  onThePage?: string;
  /** The page where the channel was seen. */
  source: string;
  detail?: string;
}

export interface Party {
  id: string;
  /** Public name. */
  name: string;
  /** What it handles, from its own pages. */
  handles: string;
  /** The party's own page the row was checked against. */
  source: string;
  /** Row in Brian's original sheet (joins to the #29 sheet's Agencies and Channels tabs). */
  sheetRow: number;
  channels: readonly Channel[];
}

export interface Route {
  problem: ProblemKind;
  context: Context;
  emergency: boolean;
  party: string;
  channel: string;
  reason: string;
}

/** Where emergencies go when the party's own page labels no emergency line. */
export const CALL_911 = {
  id: "call-911",
  kind: "phone",
  value: "911",
  for: "Emergencies: immediate danger, crime in progress, fire, downed wires, gas leaks",
  source: "https://berkeleyca.gov/safety-health/police/report-crime",
} as const satisfies Channel;

const REPORT_PAY = "https://berkeleyca.gov/city-services/report-pay";
const CITY_CONTACT_US = "https://berkeleyca.gov/your-government/about-us/contact-us";
const PUBLIC_WORKS = "https://berkeleyca.gov/your-government/about-us/departments/public-works";
const QSCEND = "https://berkeleyca.qscend.com/311/request/add?typeId=";
const SHARED_MOBILITY = "https://berkeleyca.gov/city-services/getting-around/shared-bikes-and-scooters";

export const PARTIES = [
  {
    id: "berkeley-311",
    name: "City of Berkeley 311 (Report & Pay)",
    handles:
      "General non-emergency City requests. Report & Pay has a form per problem (pothole, sidewalk, street light, graffiti, illegal dumping, missed trash, general), which reach Public Works and other City divisions. The sidewalk form sits with Sidewalk Repair below, as in the sheet.",
    source: REPORT_PAY,
    sheetRow: 3,
    channels: [
      { id: "berkeley-311-pothole-form", kind: "form", value: `${QSCEND}631`, for: "pothole", problems: ["pothole"], source: "https://berkeleyca.gov/city-services/streets-sidewalks-sewers-and-utilities/street-repair" },
      { id: "berkeley-311-streetlight-form", kind: "form", value: `${QSCEND}336`, for: "street light issue", problems: ["streetlight-damaged"], source: REPORT_PAY },
      { id: "berkeley-311-graffiti-form", kind: "form", value: `${QSCEND}433`, for: "graffiti", problems: ["graffiti"], source: REPORT_PAY },
      { id: "berkeley-311-illegal-dumping-form", kind: "form", value: `${QSCEND}615`, for: "illegal dumping (city property)", problems: ["illegal-dumping"], source: REPORT_PAY },
      { id: "berkeley-311-missed-trash-residential-form", kind: "form", value: `${QSCEND}433491`, for: "missed trash, residential", problems: ["missed-trash-collection"], source: REPORT_PAY, detail: "Commercial: typeId=433490" },
      { id: "berkeley-311-general-form", kind: "form", value: `${QSCEND}399`, for: "general issue not in list", source: REPORT_PAY },
      { id: "berkeley-311-email", kind: "email", value: "customerservice@berkeleyca.gov", for: "311 Customer Service general inbox", namedForProblem: false, source: CITY_CONTACT_US },
      { id: "berkeley-311-phone", kind: "phone", value: "(510) 981-2489", for: "311 non-emergency, Mon-Fri 8:30am-4:30pm", source: REPORT_PAY },
    ],
  },
  {
    id: "berkeley-public-works-streets",
    name: "Berkeley Public Works, Streets & Utilities",
    handles: "Sewer overflow, traffic signal outage, fallen trees, toxic spill, storm drain and street flooding, dumped items blocking the street.",
    source: PUBLIC_WORKS,
    sheetRow: 4,
    channels: [
      { id: "berkeley-public-works-streets-email", kind: "email", value: "pwworks@berkeleyca.gov", for: "Streets & Utilities Division inbox (Mon-Thu hours)", namedForProblem: false, source: PUBLIC_WORKS },
      { id: "berkeley-public-works-streets-urgent-phone", kind: "phone", value: "(510) 981-6620", for: "Report & Pay: 'call Public Works' for urgent items", emergencyLine: true, source: REPORT_PAY },
    ],
  },
  {
    id: "berkeley-sidewalk-repair",
    name: "Berkeley Public Works, Sidewalk Repair",
    handles:
      "Broken or dangerous City sidewalks: the City makes them safe; property owners usually pay for the permanent repair (50-50 cost share).",
    source: CITY_CONTACT_US,
    sheetRow: 7,
    channels: [
      { id: "berkeley-311-sidewalk-form", kind: "form", value: `${QSCEND}633`, for: "sidewalk issue ('Report sidewalk issues on our online portal')", problems: ["broken-sidewalk"], source: REPORT_PAY },
      { id: "berkeley-sidewalk-repair-email", kind: "email", value: "PWSidewalks@berkeleyca.gov", for: "Sidewalk Repair (Contact Us)", namedForProblem: false, source: CITY_CONTACT_US },
      { id: "berkeley-sidewalk-repair-phone", kind: "phone", value: "(510) 981-2489", for: "Sidewalk Repair, listed with the 311 number", source: CITY_CONTACT_US },
    ],
  },
  {
    id: "berkeley-urban-forestry",
    name: "Berkeley Parks Division, Urban Forestry",
    handles: "City street trees (between sidewalk and street), medians, and park trees: pruning, removal, fallen trees.",
    source: CITY_CONTACT_US,
    sheetRow: 8,
    channels: [
      { id: "berkeley-urban-forestry-email", kind: "email", value: "trees@berkeleyca.gov", for: "Parks Division (sheet intake: unclear)", namedForProblem: false, source: CITY_CONTACT_US },
      { id: "berkeley-urban-forestry-phone", kind: "phone", value: "(510) 981-6660", for: "Parks Division", source: CITY_CONTACT_US },
    ],
  },
  {
    id: "berkeley-animal-services",
    name: "Berkeley Animal Care Services",
    handles: "Dead animals on public property, injured, sick, or aggressive animals. Small dead-animal pickups paused from Nov 17 2026.",
    source: CITY_CONTACT_US,
    sheetRow: 24,
    channels: [
      { id: "berkeley-animal-services-email", kind: "email", value: "animalservices@berkeleyca.gov", for: "Animal Care Services inbox. Every City page says to call about a dead animal, so it is not used for them.", namedForProblem: false, notFor: ["dead-animal"], source: CITY_CONTACT_US },
      { id: "berkeley-animal-services-phone", kind: "phone", value: "(510) 981-6600", for: "dead animals, bites, noise, neglect", source: REPORT_PAY },
    ],
  },
  {
    id: "berkeley-police",
    name: "Berkeley Police Department",
    handles: "Non-emergency public safety, parking, abandoned vehicles (parked over 72 hours).",
    source: "https://berkeleyca.gov/safety-health/police/report-crime",
    sheetRow: 28,
    channels: [
      { id: "berkeley-police-coplogic-form", kind: "form", value: "https://secure.coplogic.com/dors/startreport/148954400/", onThePage: "On the form, choose the incident type first.", for: "online non-emergency crime reports (theft, vandalism, and similar). Not abandoned vehicles.", problems: ["property-crime"], source: "https://berkeleyca.gov/safety-health/police/report-crime" },
      { id: "berkeley-311-abandoned-vehicle-form", kind: "form", value: `${QSCEND}433492`, for: "abandoned vehicle / parked longer than 72 hours", problems: ["abandoned-vehicle"], source: "https://berkeleyca.gov/city-services/livable-neighborhoods/abandoned-autos", detail: "Labeled 'Abandoned Vehicle' on the Report & Pay page; the abandoned-autos page says to use it or call (510) 981-5900" },
      { id: "berkeley-police-email", kind: "email", value: "police@berkeleyca.gov", for: "Police Department general inbox", namedForProblem: false, source: "https://berkeleyca.gov/safety-health/police/report-crime" },
      { id: "berkeley-police-phone", kind: "phone", value: "(510) 981-5900", for: "non-emergency, parking", source: "https://berkeleyca.gov/safety-health/police/report-crime", detail: "TDD (510) 981-5799" },
    ],
  },
  {
    id: "berkeley-shared-mobility",
    name: "Berkeley Shared Mobility Program",
    handles: "Improperly parked shared scooters and bikes on City streets. The page says to email the operator's Berkeley address and copy this one.",
    source: SHARED_MOBILITY,
    sheetRow: 13,
    channels: [
      { id: "berkeley-shared-mobility-email", kind: "email", value: "sharedmobility@berkeleyca.gov", for: "improperly parked e-scooters (copy on the operator email)", namedForProblem: true, source: SHARED_MOBILITY },
      { id: "berkeley-shared-mobility-phone", kind: "phone", value: "(510) 981-7056", for: "improperly parked e-scooters", source: SHARED_MOBILITY },
    ],
  },
  {
    id: "veo",
    name: "Veo (VeoRide)",
    handles: "Its own improperly parked e-scooters in Berkeley.",
    source: SHARED_MOBILITY,
    sheetRow: 14,
    channels: [
      { id: "veo-email", kind: "email", value: "BKLOps@veoride.com", for: "improperly parked Veo scooters", namedForProblem: true, source: SHARED_MOBILITY },
    ],
  },
  {
    id: "lime",
    name: "Lime",
    handles: "Its own improperly parked e-scooters in Berkeley.",
    source: SHARED_MOBILITY,
    sheetRow: 15,
    channels: [
      { id: "lime-email", kind: "email", value: "help-Berkeley@li.me", for: "improperly parked Lime scooters", namedForProblem: true, source: SHARED_MOBILITY },
    ],
  },
  {
    id: "caltrans",
    name: "Caltrans (District 4)",
    handles: "State highways in Berkeley (San Pablo Ave SR-123, Ashby Ave SR-13, I-80 and ramps): potholes, litter, graffiti, signs.",
    source: "https://csr.dot.ca.gov",
    sheetRow: 49,
    channels: [
      { id: "caltrans-csr-form", kind: "form", value: "https://csr.dot.ca.gov/index.php/Msrsubmit/", onThePage: "Close the instructions box that covers the form.", for: "Customer Service Request for highway issues (not emergencies: call 911 or CHP)", source: "https://csr.dot.ca.gov", detail: "The report form's own address, where the site's Report tab leads. On a phone the site's front page opens a map with a Log In box and no report fields (checked 2026-12-02, #53). No account is needed." },
    ],
  },
  {
    id: "chp-oakland",
    name: "California Highway Patrol, Oakland Area",
    handles: "Crashes, fires, and other emergencies on I-80 in Berkeley.",
    source: "https://www.chp.ca.gov/find-an-office/golden-gate-division/370-oakland/",
    sheetRow: 51,
    channels: [
      { id: "chp-oakland-phone", kind: "phone", value: "(510) 457-2875", for: "Oakland area office", source: "https://www.chp.ca.gov/find-an-office/golden-gate-division/370-oakland/" },
    ],
  },
  {
    id: "ebmud",
    name: "EBMUD",
    handles: "Water main breaks, hit hydrants, leaks.",
    source: "https://www.ebmud.com/customers/contact-us",
    sheetRow: 52,
    channels: [
      { id: "ebmud-emergency-phone", kind: "phone", value: "1-866-403-2683", for: "Emergency dispatch 24/7 for water main breaks, hit hydrants, heavy flow", emergencyLine: true, source: "https://www.ebmud.com/customers/contact-us", detail: "Choose English, then emergency dispatch" },
      { id: "ebmud-leak-form", kind: "form", value: "https://www.ebmud.com/customers/contact-us", onThePage: "Scroll down to “Contact us form” and choose the topic “Report a leak”.", for: "non-urgent leaks (topic 'Report a leak')", source: "https://www.ebmud.com/customers/contact-us" },
      { id: "ebmud-email", kind: "email", value: "customerservice@ebmud.com", for: "non-urgent matters; not for breaks or hydrants", namedForProblem: false, source: "https://www.ebmud.com/customers/contact-us" },
    ],
  },
  {
    id: "pge",
    name: "PG&E",
    handles: "Downed wires, outages, gas leaks, PG&E-owned streetlights.",
    source: "https://www.pge.com/en/contact-us/report-an-emergency.html",
    sheetRow: 53,
    channels: [
      { id: "pge-report-it-app", kind: "app", value: "https://www.pge.com/en/outages-and-safety/outage-preparedness-and-support/general-outage-resources/report-it-mobile-app.html", for: "PG&E Report It: non-emergency safety issues", source: "https://www.pge.com/en/contact-us/report-an-emergency.html" },
      { id: "pge-outage-form", kind: "form", value: "https://pgealerts.alerts.pge.com/outage-tools/report-an-outage/", for: "report an outage", problems: ["power-outage"], source: "https://pgealerts.alerts.pge.com/outage-tools/report-an-outage/" },
      { id: "pge-streetlight-form", kind: "form", value: "https://www.pge.com/en/contact-us/report-an-issue/report-streetlight-issue.html", onThePage: "Answer the cookie box, then scroll down to “Report streetlight issue”.", for: "PG&E-owned streetlight outage or problem", problems: ["streetlight-damaged"], source: "https://www.pge.com/en/contact-us/report-an-issue/report-streetlight-issue.html" },
      // PG&E's page says to call 911 first for gas leaks and downed lines, then this number, so it is not the
      // emergency line the rule picks.
      { id: "pge-phone", kind: "phone", value: "1-877-660-6789", for: "call after 911 for gas leaks and downed lines; also the 24-hour customer line", source: "https://www.pge.com/en/contact-us/report-an-emergency.html" },
    ],
  },
  {
    id: "ac-transit",
    name: "AC Transit",
    handles: "Bus service, bus stops and shelters. Owns Berkeley's shelters since March 31 2023; its contractors maintain them with City funding (Council report 2023-07-25, Item 21).",
    source: "https://www.actransit.org/contact-us",
    sheetRow: 54,
    channels: [
      { id: "ac-transit-stop-shelter-form", kind: "form", value: "https://actransit1.my.site.com/support/s/feedback?language=en_US&source=Stop%2FShelter", onThePage: "Scroll down past the menu to the “Feedback” form.", for: "bus stop or shelter problems", problems: ["bus-shelter-damage"], source: "https://www.actransit.org/contact-us" },
      { id: "ac-transit-phone", kind: "phone", value: "(510) 891-4777", for: "customer comments", source: "https://www.actransit.org/contact-us", detail: "Option 2; TTY 711" },
    ],
  },
  {
    id: "bart-customer-services",
    name: "BART Customer Services",
    handles: "Station and train maintenance: escalators, elevators, faregates, concourses.",
    source: "https://www.bart.gov/comments",
    sheetRow: 55,
    channels: [
      { id: "bart-comments-form", kind: "form", value: "https://www.bart.gov/comments", onThePage: "Scroll down to the form and choose the type “Maintenance Issue”.", for: "feedback form (Type: Maintenance Issue)", source: "https://www.bart.gov/comments" },
    ],
  },
  {
    id: "bart-police",
    name: "BART Police",
    handles: "Crime and safety in BART stations and trains.",
    source: "https://www.bart.gov/about/police",
    sheetRow: 56,
    channels: [
      { id: "bart-police-dispatch-phone", kind: "phone", value: "(510) 464-7000", for: "BART Police dispatch (or 911)", emergencyLine: true, source: "https://www.bart.gov/about/police" },
      { id: "bart-watch-app", kind: "app", value: "BART Watch", for: "report crime or dangerous activity", source: "https://www.bart.gov/about/police" },
      { id: "bart-police-text", kind: "text", value: "510-200-0992", for: "non-emergency text line", source: "https://www.bart.gov/about/police" },
    ],
  },
  {
    id: "ebrpd",
    name: "East Bay Regional Park District",
    handles: "Damaged trails and facilities, rule violations in regional parks (Tilden, Wildcat Canyon, Eastshore).",
    source: "https://www.ebparks.org/public-safety/incident/park-watch-report",
    sheetRow: 57,
    channels: [
      { id: "ebrpd-park-watch-form", kind: "form", value: "https://www.ebparks.org/public-safety/incident/park-watch-report", onThePage: "Scroll down past the guidance to “Occurrence Information”.", for: "Park Watch Report: rule violations or other incidents", source: "https://www.ebparks.org/public-safety/incident/park-watch-report" },
      // Labeled non-emergency, so it is not an emergency line even though it runs 24 hours.
      { id: "ebrpd-phone", kind: "phone", value: "(510) 881-1833", for: "Non-Emergency Public Safety Line, 24 hours: trail hazards, damaged facilities", source: "https://www.ebparks.org/public-safety/incident/park-watch-report" },
    ],
  },
  {
    id: "downtown-berkeley-association",
    name: "Downtown Berkeley Association",
    handles: "Downtown Berkeley PBID: sidewalk cleaning, litter, ambassadors, outreach.",
    source: "https://downtownberkeley.com/dba-services",
    sheetRow: 59,
    channels: [
      { id: "dba-clean-safe-form", kind: "form", value: "https://downtownberkeley.com/dba-services", onThePage: "Scroll down to “Submit a Service Request”.", for: "Request Clean & Safe Services", problems: ["overflowing-litter-can"], source: "https://downtownberkeley.com/dba-services" },
      { id: "dba-contact-form", kind: "form", value: "https://downtownberkeley.com/contact-us", onThePage: "Scroll down to the “How Can We Help?” form.", for: "general contact form", source: "https://downtownberkeley.com/" },
      { id: "dba-email", kind: "email", value: "info@downtownberkeley.com", for: "labeled 'Inquiry' on the services page", namedForProblem: false, source: "https://downtownberkeley.com/dba-services" },
      { id: "dba-ambassador-phone", kind: "phone", value: "(510) 550-7550", for: "Ambassador Hotline (clean & safe)", source: "https://downtownberkeley.com/dba-services" },
    ],
  },
  {
    id: "solano-bid",
    name: "Solano Avenue Business Improvement District",
    handles: "Solano Ave business district. No cleaning request channel found.",
    source: "https://solanoavenueberkeley.com/find-us-on-solano/",
    sheetRow: 62,
    channels: [
      { id: "solano-bid-contact-form", kind: "form", value: "https://solanoavenueberkeley.com/find-us-on-solano/", onThePage: "Scroll down to the “Contact Us!” form.", for: "general Contact Us form", source: "https://solanoavenueberkeley.com/find-us-on-solano/" },
      { id: "solano-bid-email", kind: "email", value: "hello@solanoavenueberkeley.com", for: "from Brian's sheet; the page lists 'Email: None'", namedForProblem: false, unverified: true, source: "https://solanoavenueberkeley.com/find-us-on-solano/" },
    ],
  },
  {
    id: "uc-facilities",
    name: "UC Berkeley Facilities Services",
    handles: "Campus building maintenance.",
    source: "https://facilities.berkeley.edu/",
    sheetRow: 69,
    channels: [
      { id: "uc-facilities-request-form", kind: "form", value: "https://facilities.berkeley.edu/operating-units/customer-service-center/maintenance-requests", onThePage: "Scroll down and tap “Submit a service request”. It may ask for a Google sign-in.", for: "Request Service (maintenance request)", source: "https://facilities.berkeley.edu/operating-units/customer-service-center/maintenance-requests", detail: "An information page: 'Submit a service request' on it opens a Google Form, which asks a signed-out visitor to sign in to Google, so the link stays on this page (checked 2026-12-02, #53)." },
      { id: "uc-facilities-email", kind: "email", value: "fs-general@berkeley.edu", for: "general Facilities Services address", namedForProblem: false, source: "https://facilities.berkeley.edu/" },
      { id: "uc-facilities-emergency-phone", kind: "phone", value: "510-642-1032", for: "Maintenance Emergency line", emergencyLine: true, source: "https://facilities.berkeley.edu/" },
    ],
  },
  {
    id: "uc-parking-transportation",
    name: "UC Berkeley Parking & Transportation",
    handles: "Scooters and bikes parked unsafely on campus. The scooter page says to email the operator and copy berkeleymoves@berkeley.edu.",
    source: "https://pt.berkeley.edu/active-transport/scooter-safety-campus",
    sheetRow: 70,
    channels: [
      { id: "uc-berkeleymoves-email", kind: "email", value: "berkeleymoves@berkeley.edu", for: "copy on reports of scooters parked unsafely on campus", namedForProblem: true, source: "https://pt.berkeley.edu/active-transport/scooter-safety-campus" },
      { id: "uc-prktrans-email", kind: "email", value: "prktrans@berkeley.edu", for: "Customer Service & Permit Services (not scooter-specific)", namedForProblem: false, source: "https://pt.berkeley.edu/" },
      { id: "uc-parking-transportation-phone", kind: "phone", value: "(510) 643-7701", for: "P&T main line", source: "https://pt.berkeley.edu/" },
    ],
  },
  {
    id: "ucpd",
    name: "UC Berkeley Police (UCPD)",
    handles: "Campus safety and crime.",
    source: "https://ucpd.berkeley.edu/contact-information",
    sheetRow: 71,
    channels: [
      { id: "ucpd-emergency-phone", kind: "phone", value: "(510) 642-3333", for: "campus emergency from a cell phone (or 911)", emergencyLine: true, source: "https://ucpd.berkeley.edu/make-report" },
      { id: "ucpd-email", kind: "email", value: "police@berkeley.edu", for: "general UCPD address; no page says to report incidents there", namedForProblem: false, source: "https://ucpd.berkeley.edu/contact-information" },
      { id: "ucpd-phone", kind: "phone", value: "(510) 642-6760", for: "24-hour non-emergency line", source: "https://ucpd.berkeley.edu/contact-information" },
    ],
  },
  {
    id: "uc-ehs-creeks",
    name: "UC Berkeley Environment, Health & Safety (Creeks)",
    handles: "Spills on campus and problems in Strawberry Creek.",
    source: "https://ehs.berkeley.edu/",
    sheetRow: 72,
    channels: [
      { id: "uc-creeks-email", kind: "email", value: "creeks@berkeley.edu", for: "creeks contact listed beside 'Report a spill'; non-emergency concerns", namedForProblem: true, source: "https://creeks.berkeley.edu/only-rain-down-drain/creek-safety" },
      { id: "uc-creeks-concern-form", kind: "form", value: "https://creeks.berkeley.edu/only-rain-down-drain/report-concern", for: "Report a Concern (non-emergency creek and spill concerns)", unverified: true, source: "https://creeks.berkeley.edu/only-rain-down-drain/report-concern", detail: "The page has no form: it says to email creeks@berkeley.edu or call (510) 642-3073, both channels here. Marked unverified so it is never picked as an online portal (checked 2026-12-02, #53)." },
      { id: "uc-ehs-email", kind: "email", value: "ehs@berkeley.edu", for: "EH&S department email", namedForProblem: false, source: "https://ehs.berkeley.edu/contact-us" },
      { id: "uc-ehs-phone", kind: "phone", value: "(510) 642-3073", for: "EH&S general; creeks site says call to report a spill", source: "https://creeks.berkeley.edu/only-rain-down-drain/creek-safety" },
      { id: "uc-ehs-emergency-phone", kind: "phone", value: "(510) 642-3333", for: "emergency, incident, injury, exposure, fire (or 911)", emergencyLine: true, source: "https://ehs.berkeley.edu/" },
    ],
  },
] as const satisfies readonly Party[];

export type PartyId = (typeof PARTIES)[number]["id"];
export type ChannelId = (typeof PARTIES)[number]["channels"][number]["id"] | typeof CALL_911.id;

/** Which party and channel each kind of problem goes to, by context. The channel is the one `pickChannel` picks. */
export const ROUTES = [
  { problem: "pothole", context: "city-street", emergency: false, party: "berkeley-311", channel: "berkeley-311-pothole-form", reason: "City streets off the state highways are the City's; 311 has a pothole form." },
  { problem: "pothole", context: "state-highway", emergency: false, party: "caltrans", channel: "caltrans-csr-form", reason: "San Pablo Ave (SR-123) and Ashby Ave (SR-13) are state highways maintained by Caltrans." },
  { problem: "broken-sidewalk", context: "city-street", emergency: false, party: "berkeley-sidewalk-repair", channel: "berkeley-311-sidewalk-form", reason: "City sidewalks are Public Works Sidewalk Repair's; its page sends reports to the 311 sidewalk form, which outranks its general inbox." },
  { problem: "illegal-dumping", context: "city-street", emergency: false, party: "berkeley-311", channel: "berkeley-311-illegal-dumping-form", reason: "Dumping on the City right-of-way goes to 311's illegal dumping form." },
  { problem: "graffiti", context: "city-street", emergency: false, party: "berkeley-311", channel: "berkeley-311-graffiti-form", reason: "311 has a graffiti form." },
  { problem: "graffiti", context: "state-highway", emergency: false, party: "caltrans", channel: "caltrans-csr-form", reason: "Caltrans handles graffiti and litter in the state right-of-way." },
  { problem: "street-flooding", context: "city-street", emergency: false, party: "berkeley-public-works-streets", channel: "berkeley-public-works-streets-email", reason: "Storm drains and street flooding are Streets & Utilities'. Its only written channel is a general inbox; urgent flooding uses its urgent line." },
  { problem: "abandoned-vehicle", context: "city-street", emergency: false, party: "berkeley-police", channel: "berkeley-311-abandoned-vehicle-form", reason: "BPD handles vehicles parked over 72 hours. The City's abandoned-autos page sends reports to 311's abandoned-vehicle form (typeId 433492) or BPD's non-emergency line." },
  { problem: "dead-animal", context: "city-street", emergency: false, party: "berkeley-animal-services", channel: "berkeley-animal-services-phone", reason: "Animal Care Services picks up dead animals on public property. Every City page says to call about a dead animal, and there is no form." },
  { problem: "freeway-fire-or-crash", context: "interstate", emergency: true, party: "chp-oakland", channel: "call-911", reason: "Freeway crashes and fires are CHP's; CHP's page labels no emergency line, so 911." },
  { problem: "building-damage", context: "uc-campus", emergency: false, party: "uc-facilities", channel: "uc-facilities-request-form", reason: "Campus buildings are UC's; Facilities Services takes maintenance requests by form." },
  { problem: "creek-spill", context: "uc-campus", emergency: false, party: "uc-ehs-creeks", channel: "uc-creeks-email", reason: "Strawberry Creek on campus is UC EH&S's; creeks@ is named for reporting concerns there." },
  { problem: "scooter-blocking-path", context: "uc-campus", emergency: false, party: "uc-parking-transportation", channel: "uc-berkeleymoves-email", reason: "UC's scooter page names berkeleymoves@ for scooters on campus. It says to send to the operator (veo-email, lime-email, Link) and copy berkeleymoves@." },
  { problem: "scooter-blocking-path", context: "city-street", emergency: false, party: "berkeley-shared-mobility", channel: "berkeley-shared-mobility-email", reason: "The City's page names sharedmobility@ for improperly parked scooters, copied on the operator email." },
  { problem: "crime-or-medical-emergency", context: "uc-campus", emergency: true, party: "ucpd", channel: "ucpd-emergency-phone", reason: "UCPD covers campus; its page labels (510) 642-3333 the campus emergency line." },
  { problem: "crime-or-medical-emergency", context: "bart-station", emergency: true, party: "bart-police", channel: "bart-police-dispatch-phone", reason: "BART Police covers stations; its page labels (510) 464-7000 dispatch." },
  { problem: "station-equipment-broken", context: "bart-station", emergency: false, party: "bart-customer-services", channel: "bart-comments-form", reason: "Station equipment is BART's; its comments form has a Maintenance Issue type." },
  { problem: "bus-shelter-damage", context: "bus-stop", emergency: false, party: "ac-transit", channel: "ac-transit-stop-shelter-form", reason: "AC Transit has owned and maintained Berkeley's bus shelters since 2023, and has a form for stop and shelter problems (case 16)." },
  { problem: "water-main-break", context: "city-street", emergency: true, party: "ebmud", channel: "ebmud-emergency-phone", reason: "Water mains and hydrants are EBMUD's; its page labels emergency dispatch 24/7." },
  { problem: "downed-power-line", context: "city-street", emergency: true, party: "pge", channel: "call-911", reason: "Power lines are PG&E's; PG&E's page says call 911 first, then PG&E." },
  { problem: "fallen-tree", context: "city-street", emergency: false, party: "berkeley-urban-forestry", channel: "berkeley-urban-forestry-email", reason: "Street trees are Urban Forestry's. A tree blocking the street or on wires is urgent: Public Works' urgent line, or 911 for wires." },
  { problem: "streetlight-damaged", context: "city-street", emergency: false, party: "berkeley-311", channel: "berkeley-311-streetlight-form", reason: "City streetlights go to 311's street light form. A PG&E-owned light would go to PG&E's streetlight form." },
  { problem: "overflowing-litter-can", context: "downtown-pbid", emergency: false, party: "downtown-berkeley-association", channel: "dba-clean-safe-form", reason: "Downtown sidewalk cleaning is the DBA's service, and its Request Clean & Safe Services form takes public reports for it. City 311 has no litter-can form, only its general one." },
  { problem: "overflowing-litter-can", context: "solano-bid", emergency: false, party: "berkeley-311", channel: "berkeley-311-general-form", reason: "Solano BID has no cleaning service channel (only a general contact form and an unconfirmed email), so the City takes it. The missed-trash forms are for a missed collection, so the general form fits." },
  { problem: "overflowing-litter-can", context: "city-street", emergency: false, party: "berkeley-311", channel: "berkeley-311-general-form", reason: "No 311 form names public litter cans; the general form takes it." },
  { problem: "trail-damage", context: "regional-park", emergency: false, party: "ebrpd", channel: "ebrpd-park-watch-form", reason: "Trails in Tilden are EBRPD's, not the City's; the Park Watch form outranks its non-emergency phone." },
] as const satisfies readonly (Route & { party: PartyId; channel: ChannelId })[];
