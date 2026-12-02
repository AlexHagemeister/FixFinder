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

/** A list of things that don't open (Problems near you). Rows sit on the page, split by thin lines. */
export function Rows({ children }: { children: ReactNode }) {
  return <div className="ui-rows">{children}</div>;
}

/** One row in Rows: a title with its action on the right, then details, then anything else (like a ButtonPair). */
export function Row({ title, meta, action, children }: { title: ReactNode; meta?: ReactNode; action?: ReactNode; children?: ReactNode }) {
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

/** A Settings-style row in a Group: icon tile, name, current value, chevron. */
export function GroupRow({ icon, title, value, onClick }: { icon: IconName; title: ReactNode; value?: ReactNode; onClick?: () => void }) {
  return (
    <button type="button" className="ui-group-row" role="listitem" onClick={onClick}>
      <span className="ui-tile"><Icon name={icon} /></span>
      <span className="ui-grow">
        <span className="ui-name">{title}</span>
        {value && <span className="ui-small">{value}</span>}
      </span>
      <span className="ui-chevron"><Icon name="chevron" /></span>
    </button>
  );
}

/** A square photo, or an icon tile when there is no photo. */
export function Thumb({ src, alt = "Photo of the problem", fallback = "image" }: { src?: string; alt?: string; fallback?: IconName }) {
  if (!src) return <span className="ui-thumb" role="img" aria-label="No photo"><Icon name={fallback} size={24} /></span>;
  return <img className="ui-thumb" src={src} alt={alt} />;
}
