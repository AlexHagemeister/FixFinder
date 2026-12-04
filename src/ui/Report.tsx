import { Fragment, type ReactNode } from "react";
import { Link } from "react-router";
import { Icon, type IconName } from "./Icon.tsx";
import { Thumb } from "./Lists.tsx";

// Report status, as GLOSSARY.md names it. Responsible parties don't reply, so FixFinder never knows a report was
// received or fixed by them. What it can know comes from people: how many reported the same problem (a rabble), and
// whether someone reported it fixed. So there are three steps: Submitted, how many people reported it, and Fixed.
export const REPORT_STATUSES = ["Submitted", "Fixed"] as const;
export type ReportStatusName = (typeof REPORT_STATUSES)[number];
/** How people count toward a status: a rabble's people reported it, a campaign's joined it. */
export type PeopleVerb = "reported" | "joined";

interface StatusStep {
  icon: IconName;
  title: string;
  done: boolean;
}

function statusSteps(status: ReportStatusName, people: number, verb: PeopleVerb): StatusStep[] {
  const many = people > 1;
  const fixed = status === "Fixed";
  const steps: StatusStep[] = [{ icon: "send", title: "Submitted", done: true }];
  // Reached once more than one person is in it. Until then it says what would reach it, unless it is already fixed:
  // then there is nothing left to wait for, so the step drops out.
  if (many || !fixed) {
    steps.push({ icon: "users", title: many ? `${people} people ${verb}` : verb === "joined" ? "More people join" : "More people report it", done: many });
  }
  steps.push({ icon: "check", title: "Fixed", done: fixed });
  return steps;
}

/** The furthest step reached, in a few words, for a list or feed: Submitted, 4 people reported, or Fixed. */
export function statusWords(status: ReportStatusName, people = 1, verb: PeopleVerb = "reported"): string {
  if (status === "Fixed") return "Fixed";
  return people > 1 ? `${people} people ${verb}` : "Submitted";
}

export function statusIcon(status: ReportStatusName, people = 1): IconName {
  return status === "Fixed" ? "check" : people > 1 ? "users" : "send";
}

function dotClass(steps: StatusStep[], i: number, fixed: boolean) {
  if (!steps[i].done) return "is-todo";
  if (steps[i].icon === "check" && fixed) return "is-ok";
  const last = steps.map((step) => step.done).lastIndexOf(true);
  return i === last ? "is-now" : "";
}

/**
 * The report status as three icons joined by a line, with a line in words under it. Done steps are white, the
 * furthest one has a halo, the rest are dashed, and green appears only when someone reported it fixed. For one report
 * on its own (Home's latest reports); lists use ReportRow.
 */
export function ReportStatus({ status, people = 1, line }: { status: ReportStatusName; people?: number; line: ReactNode }) {
  const steps = statusSteps(status, people, "reported");
  const fixed = status === "Fixed";
  return (
    <div>
      <div className="ui-stepper" role="img" aria-label={`Report status: ${statusWords(status, people)}`}>
        {steps.map((step, i) => (
          <Fragment key={step.icon}>
            {i > 0 && <span className={step.done ? "ui-ln" : "ui-ln is-todo"} />}
            <span className={`ui-dot ${dotClass(steps, i, fixed)}`}><Icon name={step.icon} size={13} strokeWidth={2} /></span>
          </Fragment>
        ))}
      </div>
      <div className={fixed ? "ui-status-line is-ok" : "ui-status-line"}>{line}</div>
    </div>
  );
}

/**
 * The report status top to bottom on a report's own page. Every step has a title and one small line under it, so the
 * three rows sit the same distance apart: `sent` under Submitted ("Sent to Berkeley Public Works · Nov 12"),
 * `lastReported` under the people step once more than one person is in it ("Last reported Nov 20"), and `fixed` under
 * Fixed once someone reported it ("Dana M. reported it fixed · Nov 6"). A step not reached yet says so in its line.
 */
export function StatusTimeline({
  status,
  people = 1,
  verb = "reported",
  sent,
  lastReported,
  fixed,
}: {
  status: ReportStatusName;
  people?: number;
  verb?: PeopleVerb;
  sent: ReactNode;
  lastReported?: ReactNode;
  fixed?: ReactNode;
}) {
  const steps = statusSteps(status, people, verb);
  const isFixed = status === "Fixed";
  const lineFor = (step: StatusStep) => {
    if (step.icon === "send") return sent;
    if (step.icon === "users") return step.done ? lastReported : verb === "joined" ? "Only 1 person so far" : "Only 1 report so far";
    return step.done ? fixed : "Nobody has reported it fixed yet";
  };
  return (
    <ol className="ui-timeline">
      {steps.map((step, i) => (
        <li key={step.icon} className={[!step.done && "is-todo", steps[i + 1] && !steps[i + 1].done && "is-to-todo"].filter(Boolean).join(" ")}>
          <span className={`ui-dot ${dotClass(steps, i, isFixed)}`}><Icon name={step.icon} size={13} strokeWidth={2} /></span>
          <div className="ui-timeline-body">
            <span className="ui-timeline-title">{step.title}</span>
            <span className="ui-small">{lineFor(step) ?? "\u00a0"}</span>
          </div>
        </li>
      ))}
    </ol>
  );
}

/**
 * The report's photo, large, at the top of its own page. `scanning` runs a line down it while FixFinder reads it
 * (Working on your report).
 */
export function ReportPhoto({
  src,
  alt = "Photo of the problem",
  scanning,
  onError,
  photos,
  icon = "camera",
  word,
  after,
}: {
  /** Without one, an empty box stands in, with `icon` and `word` (a campaign's map pin, a sample with no photo). */
  src?: string;
  alt?: string;
  scanning?: boolean;
  onError?: () => void;
  /** How many photos its reports hold, shown in the corner when more than one. */
  photos?: number;
  icon?: IconName;
  word?: string;
  /** The photo from whoever reported it fixed. The two then sit side by side, square, each labeled on the photo. */
  after?: string;
}) {
  const badge = photos && photos > 1 ? (
    <span className="ui-detail-badge" aria-label={`${photos} photos`}>
      <Icon name="image" size={13} strokeWidth={2.2} />
      {photos}
    </span>
  ) : null;
  if (!src) {
    return (
      <div className="ui-detail-photo is-empty" role="img" aria-label={word ? `Photo: ${word}` : "No photo"}>
        <Icon name={icon} size={28} />
        {word && <span className="ui-detail-word">{word}</span>}
        {badge}
      </div>
    );
  }
  if (after) {
    // Square, so each photo shows its whole subject, with its label on the photo itself. Both labels look the same.
    return (
      <div className="ui-before-after">
        <div className="ui-detail-photo">
          <img src={src} alt={alt} onError={onError} />
          <span className="ui-detail-badge is-label">Before</span>
        </div>
        <div className="ui-detail-photo">
          <img src={after} alt="Photo after it was fixed" />
          <span className="ui-detail-badge is-label">After</span>
        </div>
      </div>
    );
  }
  return (
    <div className={scanning ? "ui-detail-photo is-scanning" : "ui-detail-photo"}>
      <img src={src} alt={alt} onError={onError} />
      {badge}
    </div>
  );
}

/** One report on its own, as a card that opens it (Home's Your latest reports). */
export function ReportCard({ title, place, photo, status, people, line, onClick }: { title: ReactNode; place: ReactNode; photo?: string; status: ReportStatusName; people?: number; line: ReactNode; onClick?: () => void }) {
  return (
    <button type="button" className="ui-card" onClick={onClick}>
      <span className="ui-card-top">
        <span>
          <span className="ui-row-title">{title}</span>
          <span className="ui-row-meta">{place}</span>
        </span>
        <span className="ui-chevron"><Icon name="chevron" /></span>
      </span>
      {photo ? <img className="ui-card-photo" src={photo} alt="Photo of the problem" /> : <span className="ui-card-gap" />}
      <ReportStatus status={status} people={people} line={line} />
    </button>
  );
}

/** The last stop in a Carousel: a dashed tile that opens the full list (Home's "See all your reports"). */
export function SeeAllCard({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link className="ui-seeall" to={to}>
      <Icon name="arrow" size={24} />
      {children}
    </Link>
  );
}

/** Cards in a row the user swipes through. Put it straight in a Screen; it runs edge to edge. */
export function Carousel({ children, label }: { children: ReactNode; label?: string }) {
  return <div className="ui-carousel ui-bleed" aria-label={label}>{children}</div>;
}

/**
 * A report in a list (My reports), inside a Group. Three lines only: what, where, and one status line. The full
 * status and the case number live on the report's own page.
 */
export function ReportRow({ title, place, photo, status, people, date, onClick }: { title: ReactNode; place: ReactNode; photo?: string; status: ReportStatusName; people?: number; date: ReactNode; onClick?: () => void }) {
  const fixed = status === "Fixed";
  return (
    <button type="button" className="ui-report-row" role="listitem" onClick={onClick}>
      <Thumb src={photo} />
      <span className="ui-grow">
        <span className="ui-row-title">{title}</span>
        <span className="ui-place">{place}</span>
        <span className={fixed ? "ui-rstatus is-ok" : "ui-rstatus"}>
          <Icon name={statusIcon(status, people)} size={13} strokeWidth={2} />
          {statusWords(status, people)} · {date}
        </span>
      </span>
      <span className="ui-chevron"><Icon name="chevron" /></span>
    </button>
  );
}
