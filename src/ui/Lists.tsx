import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon.tsx";
import { Label } from "./Text.tsx";

/**
 * One fact FixFinder found or the user checks (Result, Check the report): its name, a chip after the name, an action
 * on the right, then the value. Fields stack with a thin line between them; the first one in a stack sets `first`.
 */
export function Field({ label, icon, chip, action, first, children }: { label: ReactNode; icon?: IconName; chip?: ReactNode; action?: ReactNode; first?: boolean; children: ReactNode }) {
  return (
    <div className={first ? "ui-field is-first" : "ui-field"}>
      <div className="ui-field-head">
        <Label icon={icon}>
          {label}
          {chip}
        </Label>
        {action}
      </div>
      <div className="ui-field-value">{children}</div>
    </div>
  );
}

/** One fact with a large icon beside it, so a list of short facts (a summary's points) isn't a wall of text. */
export function Fact({ icon, label, children }: { icon: IconName; label: ReactNode; children: ReactNode }) {
  return (
    <div className="ui-fact">
      <span className="ui-fact-icon">
        <Icon name={icon} size={20} />
      </span>
      <div>
        <span className="ui-label">{label}</span>
        <p className="ui-fact-text">{children}</p>
      </div>
    </div>
  );
}

/** A list of things that don't open (Is this still there?). Rows sit on the page, split by thin lines. */
export function Rows({ children }: { children: ReactNode }) {
  return <div className="ui-rows">{children}</div>;
}

/**
 * One row in Rows: a title with its action on the right, then details, then anything else (like a ButtonPair). With
 * `onOpen`, the title and details become one button with a chevron that opens the row's own page; the action stays
 * its own button beside it.
 */
// A row that opens its own page can show a photo at its left. It sits inside the open button, so tapping the photo
// opens the page too, and its alt is empty since the title already says what it shows.
export function Row({ title, meta, action, onOpen, photo, children }: { title: ReactNode; meta?: ReactNode; action?: ReactNode; onOpen?: () => void; photo?: string; children?: ReactNode }) {
  if (onOpen) {
    const text = (
      <>
        <span className="ui-row-title">
          {title}
          <Icon name="chevron" size={16} />
        </span>
        {meta && <span className="ui-row-meta">{meta}</span>}
      </>
    );
    return (
      <div className="ui-row">
        <div className="ui-row-top">
          <button type="button" className={photo ? "ui-row-open has-photo" : "ui-row-open"} onClick={onOpen}>
            {photo ? (
              <>
                <Thumb src={photo} alt="" />
                <span className="ui-row-text">{text}</span>
              </>
            ) : (
              text
            )}
          </button>
          {action}
        </div>
        {children}
      </div>
    );
  }
  return (
    <div className="ui-row">
      <div className="ui-row-top">
        <div className="ui-row-title">{title}</div>
        {action}
      </div>
      {meta && <div className="ui-row-meta">{meta}</div>}
      {children}
    </div>
  );
}

/**
 * One report summed up in Rows, with its photo beside what and where (Sent). It doesn't open, so no chevron; a report
 * that opens is a ReportRow in a Group.
 */
export function SummaryRow({ photo, alt, title, meta }: { photo?: string; alt?: string; title: ReactNode; meta?: ReactNode }) {
  return (
    <div className="ui-row ui-summary-row">
      <Thumb src={photo} alt={alt} />
      <div className="ui-grow">
        <div className="ui-row-title">{title}</div>
        {meta && <div className="ui-row-meta">{meta}</div>}
      </div>
    </div>
  );
}

/** Rows that each open something, in one card (Settings, My reports). */
export function Group({ children, label }: { children: ReactNode; label?: string }) {
  return <div className="ui-group" role="list" aria-label={label}>{children}</div>;
}

/**
 * A Settings-style row in a Group: icon tile, name, current value, and a chevron when it opens something. Without
 * `onClick` it is a plain row with no chevron, so it never looks tappable when it isn't.
 */
export function GroupRow({ icon, title, value, onClick }: { icon: IconName; title: ReactNode; value?: ReactNode; onClick?: () => void }) {
  const content = (
    <>
      <span className="ui-tile"><Icon name={icon} /></span>
      <span className="ui-grow">
        <span className="ui-name">{title}</span>
        {value && <span className="ui-small">{value}</span>}
      </span>
    </>
  );
  if (!onClick) return <div className="ui-group-row" role="listitem">{content}</div>;
  return (
    <button type="button" className="ui-group-row" role="listitem" onClick={onClick}>
      {content}
      <span className="ui-chevron"><Icon name="chevron" /></span>
    </button>
  );
}

/** A square photo, or an icon tile when there is no photo. */
export function Thumb({ src, alt = "Photo of the problem", fallback = "image" }: { src?: string; alt?: string; fallback?: IconName }) {
  if (!src) return <span className="ui-thumb" role="img" aria-label="No photo"><Icon name={fallback} size={24} /></span>;
  return <img className="ui-thumb" src={src} alt={alt} />;
}
