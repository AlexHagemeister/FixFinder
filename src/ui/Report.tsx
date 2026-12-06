import type { ReactNode, Ref } from "react";
import { Link } from "react-router";
import { CheckBadge } from "./Feedback.tsx";
import { Icon, type IconName } from "./Icon.tsx";
import { Thumb } from "./Lists.tsx";
import { useAppear } from "./motion.ts";

// Report status, as GLOSSARY.md names it, has two states: the report was sent (to whom, on what date), and Reported
// resolved while the newest problem update is marked Resolved. Responsible parties don't reply, so FixFinder knows nothing
// about the city's case; only people's problem updates say anything after the report went out, and FixFinder never
// says a report was received.

/** One problem update as Report status shows it: what was seen, and a byline with its date. */
export interface LatestUpdate {
  text: ReactNode;
  byline: ReactNode;
  /** The update is marked Resolved, so the problem is Reported resolved: a green check and green text. */
  resolved?: boolean;
}

/**
 * Report status: where the report was sent and when, and under it the latest problem update when there is one. The
 * same part sits on Home's report card and on a report's own page, so the two tell the same story. No steps and no
 * progress line: FixFinder can't see the city's case, so it shows only what it knows (Nielsen 2). `sent` is left out
 * when FixFinder doesn't know where the first report went.
 *
 * On a page, `action` (Add update) and `history` (the Problem updates link) sit in a row under it, with `children`
 * (a confirmation) below them. A card opens as a whole, so it passes neither.
 *
 * `pending` while the page's detail is still coming: the sent line's space is held, so it doesn't push the page down
 * when it arrives, and what arrives fades in.
 *
 * `fresh` when the update is one the user just added in front of them: it rises into place, and a resolved one's check
 * plays the "that worked" beat (rule 9). `afterSheet` when it was added from a sheet, so it waits out the sheet's exit
 * instead of playing under its backdrop.
 */
export function ReportStatus({ sent, sentOn, update, compact, action, history, pending, fresh = false, afterSheet = false, children }: {
  /** "Sent to Berkeley Public Works". */
  sent?: ReactNode;
  /** The date it was sent. On a page it follows the sent line; on a compact card it gets its own line, like a byline. */
  sentOn?: ReactNode;
  update?: LatestUpdate;
  compact?: boolean;
  action?: ReactNode;
  history?: { to: string; state?: unknown };
  pending?: boolean;
  fresh?: boolean;
  afterSheet?: boolean;
  children?: ReactNode;
}) {
  const Root = compact ? "span" : "div";
  const appear = useAppear(!pending);
  const itemClass = (name: string, key: string) => [name, appear(key)].filter(Boolean).join(" ");
  return (
    <Root className={compact ? "ui-report-status is-compact" : "ui-report-status"}>
      {pending && !sent && (
        <span className="ui-status-item is-held" aria-hidden="true">
          <span className="ui-status-mark" />
          <span className="ui-sent-line">&nbsp;</span>
        </span>
      )}
      {sent && (
        <span className={itemClass("ui-status-item", "sent")}>
          <span className="ui-status-mark"><Icon name="send" size={compact ? 14 : 16} /></span>
          {compact && sentOn ? (
            <span className="ui-latest-update">
              <span className="ui-sent-line">{sent}</span>
              <span className="ui-latest-update-byline">{sentOn}</span>
            </span>
          ) : (
            <span className="ui-sent-line">{sent}{sentOn && <> · {sentOn}</>}</span>
          )}
        </span>
      )}
      {update && (
        // Keyed on `fresh`, so a new update that replaces one of the same kind still arrives as new.
        <span key={fresh ? "fresh" : "update"} className={[
          itemClass(update.resolved ? "ui-status-item is-update is-ok" : "ui-status-item is-update", "update"),
          fresh && "ui-rise", fresh && afterSheet && "is-after-sheet",
        ].filter(Boolean).join(" ")}>
          <span className="ui-status-mark">
            {update.resolved
              ? <CheckBadge size={compact ? 10 : 12} fresh={fresh} label="Reported resolved" />
              : <Icon name="message" size={compact ? 14 : 16} />}
          </span>
          <span className="ui-latest-update">
            <span className="ui-latest-update-text">{update.text}</span>
            <span className="ui-latest-update-byline">{update.byline}</span>
          </span>
        </span>
      )}
      {(action || history) && (
        <div className="ui-status-actions">
          {action}
          {history && (
            <Link className="ui-link ui-status-history" to={history.to} state={history.state}>
              Problem updates
              <Icon name="chevron" size={16} />
            </Link>
          )}
          {children}
        </div>
      )}
    </Root>
  );
}

function TimelineEntry({ title, icon, detail, resolved }: { title: string; icon: IconName; detail?: ReactNode; resolved?: boolean }) {
  return (
    <li>
      <span className={resolved ? "ui-dot is-ok" : "ui-dot"}><Icon name={icon} size={13} strokeWidth={2} /></span>
      <span className="ui-timeline-content">
        <span className="ui-timeline-title">{title}</span>
        {detail && <span className="ui-small">{detail}</span>}
      </span>
    </li>
  );
}

export interface HistoryEntry {
  id: string;
  title: string;
  icon: IconName;
  detail: ReactNode;
}

/** Every report and problem update about a problem, dated, oldest first (Problem updates). */
export function HistoryTimeline({ entries }: { entries: HistoryEntry[] }) {
  return (
    <ol className="ui-timeline">
      {entries.map(({ id, ...entry }) => <TimelineEntry key={id} {...entry} resolved={entry.icon === "check"} />)}
    </ol>
  );
}

/**
 * The report's photo, large, at the top of its own page. `scanning` runs a line down it while FixFinder reads it
 * (Working on your report). `ref` reaches its box, for a morph into another layout (useMorph).
 */
export function ReportPhoto({
  ref,
  src,
  alt = "Photo of the problem",
  scanning,
  onError,
  photos,
  icon = "camera",
  word,
  after,
}: {
  ref?: Ref<HTMLDivElement>;
  /** Without one, an empty box stands in, with `icon` and `word` (a campaign's map pin). */
  src?: string;
  alt?: string;
  scanning?: boolean;
  onError?: () => void;
  /** How many photos its reports hold, shown in the corner when more than one. */
  photos?: number;
  icon?: IconName;
  word?: string;
  /** The photo from whoever reported it resolved. The two then sit side by side, square, each labeled on the photo. */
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
      <div ref={ref} className="ui-detail-photo is-empty" role="img" aria-label={word ? `Photo: ${word}` : "No photo"}>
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
          <img src={after} alt="Photo after it was resolved" />
          <span className="ui-detail-badge is-label">After</span>
        </div>
      </div>
    );
  }
  return (
    <div ref={ref} className={scanning ? "ui-detail-photo is-scanning" : "ui-detail-photo"}>
      <img src={src} alt={alt} onError={onError} />
      {badge}
    </div>
  );
}

/** One report on its own, as a card that opens it (Home's Your latest reports), with its Report status under the photo. */
export function ReportCard({ title, place, photo, sent, sentOn, update, fresh = false, onClick }: {
  title: ReactNode;
  place: ReactNode;
  photo?: string;
  /** Where the report went, like "Sent to Berkeley Public Works". */
  sent: ReactNode;
  /** When it was sent, on its own line under `sent`. */
  sentOn?: ReactNode;
  /** The problem's latest update, when anyone has added one. */
  update?: LatestUpdate;
  /** The report the user just sent, on the Home that Sent's Done opened: it rises into its place at the front. */
  fresh?: boolean;
  onClick?: () => void;
}) {
  return (
    <button type="button" className={fresh ? "ui-card ui-rise" : "ui-card"} onClick={onClick}>
      <span className="ui-card-top">
        <span>
          <span className="ui-row-title">{title}</span>
          <span className="ui-row-meta">{place}</span>
        </span>
        <span className="ui-chevron"><Icon name="chevron" /></span>
      </span>
      {photo ? <img className="ui-card-photo" src={photo} alt="Photo of the problem" /> : <span className="ui-card-gap" />}
      <ReportStatus compact sent={sent} sentOn={sentOn} update={update} />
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
 * A report in a list, inside a Group. Three lines only: what, where, and one line of its Report status: Sent and the
 * date, or Reported resolved and the date of that update. The full Report status lives on the report's own page.
 */
export function ReportRow({ title, place, photo, resolved, date, onClick }: { title: ReactNode; place: ReactNode; photo?: string; resolved?: boolean; date: ReactNode; onClick?: () => void }) {
  return (
    <button type="button" className="ui-report-row" role="listitem" onClick={onClick}>
      <Thumb src={photo} />
      <span className="ui-grow">
        <span className="ui-row-title">{title}</span>
        <span className="ui-place">{place}</span>
        <span className={resolved ? "ui-rstatus is-ok" : "ui-rstatus"}>
          <Icon name={resolved ? "check" : "send"} size={13} strokeWidth={2} />
          {resolved ? "Reported resolved" : "Sent"} · {date}
        </span>
      </span>
      <span className="ui-chevron"><Icon name="chevron" /></span>
    </button>
  );
}
