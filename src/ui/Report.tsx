import { Fragment, type ReactNode } from "react";
import { Link } from "react-router";
import { Icon, type IconName } from "./Icon.tsx";
import { Thumb } from "./Lists.tsx";

// Report status, as GLOSSARY.md names it: where a report stands, from submitted to resolved.
export const REPORT_STATUSES = ["Submitted", "Received", "Resolved"] as const;
export type ReportStatusName = (typeof REPORT_STATUSES)[number];
const STATUS_ICON: Record<ReportStatusName, IconName> = { Submitted: "send", Received: "inbox", Resolved: "check" };

/**
 * The report status as three icons joined by a line, with a line in words under it. Done steps are white, the
 * current one has a halo, the rest are dashed, and green appears only when the problem is fixed. For one report on
 * its own (Home's latest report); lists use ReportRow.
 */
export function ReportStatus({ status, line }: { status: ReportStatusName; line: ReactNode }) {
  const at = REPORT_STATUSES.indexOf(status);
  const fixed = status === "Resolved";
  return (
    <div>
      <div className="ui-stepper" role="img" aria-label={`Report status: ${status}`}>
        {REPORT_STATUSES.map((name, i) => {
          const dot = i > at ? "is-todo" : i === 2 && fixed ? "is-ok" : i === at ? "is-now" : "";
          return (
            <Fragment key={name}>
              {i > 0 && <span className={i > at ? "ui-ln is-todo" : "ui-ln"} />}
              <span className={`ui-dot ${dot}`}><Icon name={STATUS_ICON[name]} size={13} strokeWidth={2} /></span>
            </Fragment>
          );
        })}
      </div>
      <div className={fixed ? "ui-status-line is-ok" : "ui-status-line"}>{line}</div>
    </div>
  );
}

/**
 * The report status top to bottom, with dates, on a report's own page. `details` gives the line under each status
 * reached so far ("Sent to Berkeley Public Works · Nov 12"); the next one says what it is waiting for.
 */
export function StatusTimeline({ status, details, waitingFor }: { status: ReportStatusName; details: ReactNode[]; waitingFor?: ReactNode }) {
  const at = REPORT_STATUSES.indexOf(status);
  return (
    <ol className="ui-timeline">
      {REPORT_STATUSES.map((name, i) => {
        const reached = i <= at;
        const dot = !reached ? "is-todo" : i === 2 ? "is-ok" : i === at ? "is-now" : "";
        const detail = reached ? details[i] : i === at + 1 ? waitingFor : null;
        return (
          <li key={name} className={[!reached && "is-todo", i >= at && "is-to-todo"].filter(Boolean).join(" ")}>
            <span className={`ui-dot ${dot}`}><Icon name={STATUS_ICON[name]} size={13} strokeWidth={2} /></span>
            <span>
              <span className="ui-timeline-title">{name}</span>
              {detail && <span className="ui-small">{detail}</span>}
            </span>
          </li>
        );
      })}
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
  return (
    <div className={scanning ? "ui-detail-photo is-scanning" : "ui-detail-photo"}>
      <img src={src} alt={alt} onError={onError} />
      {badge}
    </div>
  );
}

/** One report on its own, as a card that opens it (Home's Your latest report). */
export function ReportCard({ title, place, photo, status, line, onClick }: { title: ReactNode; place: ReactNode; photo?: string; status: ReportStatusName; line: ReactNode; onClick?: () => void }) {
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
      <ReportStatus status={status} line={line} />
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
export function ReportRow({ title, place, photo, status, date, onClick }: { title: ReactNode; place: ReactNode; photo?: string; status: ReportStatusName; date: ReactNode; onClick?: () => void }) {
  const fixed = status === "Resolved";
  return (
    <button type="button" className="ui-report-row" role="listitem" onClick={onClick}>
      <Thumb src={photo} />
      <span className="ui-grow">
        <span className="ui-row-title">{title}</span>
        <span className="ui-place">{place}</span>
        <span className={fixed ? "ui-rstatus is-ok" : "ui-rstatus"}>
          <Icon name={STATUS_ICON[status]} size={13} strokeWidth={2} />
          {status} · {date}
        </span>
      </span>
      <span className="ui-chevron"><Icon name="chevron" /></span>
    </button>
  );
}
