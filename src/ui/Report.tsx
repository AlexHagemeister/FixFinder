import { Fragment, type ReactNode } from "react";
import { Link } from "react-router";
import { Icon, type IconName } from "./Icon.tsx";
import { Thumb } from "./Lists.tsx";

// Report status, as GLOSSARY.md names it: Submitted, Latest update, and Reported fixed. Responsible parties don't
// reply, so every step after Submitted comes from people's problem updates, and FixFinder never says a report was
// received. Reported fixed is reached only while the newest update is marked fixed. A list or feed only needs to know
// whether that is so, so a report's status there is Submitted or Fixed.
export const REPORT_STATUSES = ["Submitted", "Fixed"] as const;
export type ReportStatusName = (typeof REPORT_STATUSES)[number];

const STEPS = [
  { title: "Submitted", icon: "send" },
  { title: "Latest update", icon: "inbox" },
  { title: "Reported fixed", icon: "check" },
] as const;

/** The status in a word, for a list or feed: Submitted, or Fixed once the newest update reported it fixed. */
export function statusWords(status: ReportStatusName): string {
  return status;
}

export function statusIcon(status: ReportStatusName): IconName {
  return status === "Fixed" ? "check" : "send";
}

/**
 * The report status as three icons joined by a line (Submitted, Latest update, Reported fixed), with a line in words
 * under it. Done steps are white, the furthest one has a halo, the rest are dashed, and green appears only once the
 * newest update reported it fixed. `updated` says a problem update has come in. For one report on its own; lists use
 * ReportRow.
 */
export function ReportStatus({ status, updated, line }: { status: ReportStatusName; updated?: boolean; line: ReactNode }) {
  const fixed = status === "Fixed";
  const at = fixed ? 2 : updated ? 1 : 0;
  return (
    <div>
      <div className="ui-stepper" role="img" aria-label={`Report status: ${STEPS[at].title}`}>
        {STEPS.map((step, i) => {
          const dot = i > at ? "is-todo" : i === 2 ? "is-ok" : i === at ? "is-now" : "";
          return (
            <Fragment key={step.title}>
              {i > 0 && <span className={i > at ? "ui-ln is-todo" : "ui-ln"} />}
              <span className={`ui-dot ${dot}`}><Icon name={step.icon} size={13} strokeWidth={2} /></span>
            </Fragment>
          );
        })}
      </div>
      <div className={fixed ? "ui-status-line is-ok" : "ui-status-line"}>{line}</div>
    </div>
  );
}

function TimelineEntry({ title, icon, detail, action, current, scheduled, fixed, dashed }: {
  title: string; icon: IconName; detail?: ReactNode; action?: ReactNode; current?: boolean; scheduled?: boolean; fixed?: boolean; dashed?: boolean;
}) {
  const dot = scheduled ? "is-todo" : fixed ? "is-ok" : current ? "is-now" : "";
  return (
    <li aria-current={current ? "step" : undefined} className={[scheduled && "is-todo", dashed && "is-to-todo"].filter(Boolean).join(" ")}>
      <span className={`ui-dot ${dot}`}><Icon name={icon} size={13} strokeWidth={2} /></span>
      <span className="ui-timeline-content">
        <span className="ui-timeline-title">{title}</span>
        {detail && <span className="ui-small">{detail}</span>}
        {action}
      </span>
    </li>
  );
}

/**
 * The report status top to bottom on a report's own page: the submission, the latest problem update, and the newest
 * update when it reported the problem fixed (the update before it then reads as Earlier update). `more` links Show more to the full Problem updates.
 */
export function StatusTimeline({ submitted, update, fixed, more }: {
  submitted: ReactNode; update?: ReactNode; fixed?: ReactNode; more?: { to: string; state?: unknown };
}) {
  // Once the newest update is the fix, the update before it is no longer the latest, so it says so (Nielsen 2). With no
  // earlier update, the step is left out rather than shown empty.
  const stages = STEPS.map((step, i) => ({
    ...step, step: i, detail: [submitted, update, fixed][i], title: i === 1 && fixed ? "Earlier update" : step.title,
  })).filter(({ step }) => !(step === 1 && fixed && !update));
  const at = fixed ? 2 : update ? 1 : 0;
  return (
    <ol className="ui-timeline">
      {stages.map(({ title, icon, detail, step: i }) => (
        <TimelineEntry key={i} title={title} icon={icon} detail={detail} current={i === at} scheduled={i > at} fixed={i === 2 && i === at} dashed={i >= at}
          action={i === 0 && more && (
            <Link className="ui-timeline-more" to={more.to} state={more.state}>
              <span aria-hidden="true">…</span>
              Show more
            </Link>
          )}
        />
      ))}
    </ol>
  );
}

export interface HistoryEntry {
  id: string;
  title: string;
  icon: IconName;
  detail: ReactNode;
}

/** The same timeline expanded to show every dated entry in order. */
export function HistoryTimeline({ entries }: { entries: HistoryEntry[] }) {
  return (
    <ol className="ui-timeline">
      {entries.map(({ id, ...entry }) => <TimelineEntry key={id} {...entry} fixed={entry.icon === "check"} />)}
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
export function ReportCard({ title, place, photo, status, updated, line, update, onClick }: {
  title: ReactNode;
  place: ReactNode;
  photo?: string;
  status?: ReportStatusName;
  /** With `status`: a problem update has come in, so the stepper reaches Latest update. */
  updated?: boolean;
  line: ReactNode;
  update?: { byline: ReactNode; fixed?: boolean };
  onClick?: () => void;
}) {
  return (
    <button type="button" className={update ? "ui-card has-update" : "ui-card"} onClick={onClick}>
      <span className="ui-card-top">
        <span>
          <span className="ui-row-title">{title}</span>
          <span className="ui-row-meta">{place}</span>
        </span>
        <span className="ui-chevron"><Icon name="chevron" /></span>
      </span>
      {photo ? <img className="ui-card-photo" src={photo} alt="Photo of the problem" /> : <span className="ui-card-gap" />}
      {update ? (
        <span className="ui-card-update">
          <span className={update.fixed ? "ui-status-line is-ok" : "ui-status-line"}>
            {update.fixed && <span className="ui-fixed-check" role="img" aria-label="Reported fixed"><Icon name="check" size={12} strokeWidth={2} /></span>}
            <span>{line}</span>
          </span>
          <span className="ui-small ui-status-byline">{update.byline}</span>
        </span>
      ) : status ? <ReportStatus status={status} updated={updated} line={line} /> : <span className="ui-status-line">{line}</span>}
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

/** What a section shows when it has nothing in it yet: a grey icon, a short title, and the next step. It has no edge,
 * since it doesn't open. */
export function EmptyState({ icon, title, children }: { icon: IconName; title: ReactNode; children: ReactNode }) {
  return (
    <div className="ui-empty" role="status">
      <span className="ui-empty-mark"><Icon name={icon} size={20} /></span>
      <div>
        <div className="ui-empty-title">{title}</div>
        <div className="ui-empty-line">{children}</div>
      </div>
    </div>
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
  const fixed = status === "Fixed";
  return (
    <button type="button" className="ui-report-row" role="listitem" onClick={onClick}>
      <Thumb src={photo} />
      <span className="ui-grow">
        <span className="ui-row-title">{title}</span>
        <span className="ui-place">{place}</span>
        <span className={fixed ? "ui-rstatus is-ok" : "ui-rstatus"}>
          <Icon name={statusIcon(status)} size={13} strokeWidth={2} />
          {statusWords(status)} · {date}
        </span>
      </span>
      <span className="ui-chevron"><Icon name="chevron" /></span>
    </button>
  );
}
