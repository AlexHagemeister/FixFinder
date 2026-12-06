import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon.tsx";

// The type scale. One Display per screen, at the top. Muted text is for details, never for what the user came to read.

/** `size="hero"` is Home's headline only: its Highlight gets a line of its own. */
export function Display({ children, size }: { children: ReactNode; size?: "hero" }) {
  return <h1 className={size === "hero" ? "ui-display is-hero" : "ui-display"}>{children}</h1>;
}

/** The screen title on screens that aren't Home or a tab (Result, Check the report). */
export function Title({ children, as: Tag = "h1", id }: { children: ReactNode; as?: "h1" | "h2"; id?: string }) {
  return <Tag className="ui-title" id={id}>{children}</Tag>;
}

/**
 * The top of a report-flow screen: its Title, a chip beside it when the content is sample, and the screen's one line
 * under it (Sent: "It went by email, from your own address."). `alone` adds room above when no TopBar sits there.
 * `mark` (a BigMark) sits above the title.
 */
export function TitleHead({ title, chip, alone, mark, children }: { title: ReactNode; chip?: ReactNode; alone?: boolean; mark?: ReactNode; children?: ReactNode }) {
  return (
    <div className={alone ? "ui-title-head is-alone" : "ui-title-head"}>
      {mark}
      <div className="ui-title-row">
        <Title>{title}</Title>
        {chip}
      </div>
      {children}
    </div>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="ui-section">{children}</h2>;
}

/** The blue word in Home's headline. The one place blue marks something you can't tap. */
export function Highlight({ children }: { children: ReactNode }) {
  return <span className="ui-highlight">{children}</span>;
}

/** One fact, like an address or an agency's name. */
export function Value({ children, id }: { children: ReactNode; id?: string }) {
  return <div className="ui-value" id={id}>{children}</div>;
}

export function BodyText({ children }: { children: ReactNode }) {
  return <p className="ui-body-text">{children}</p>;
}

export function Small({ children, id }: { children: ReactNode; id?: string }) {
  return <p className="ui-small" id={id}>{children}</p>;
}

/** A field's or section's name, in small grey type, with an optional icon. */
export function Label({ children, icon }: { children: ReactNode; icon?: IconName }) {
  return (
    <span className="ui-label">
      {icon && <Icon name={icon} size={15} />}
      {children}
    </span>
  );
}

/**
 * A section heading with an optional count or action on the right ("Resolved 1"), and an optional `mark` on its left (a
 * CheckBadge once Sent's report is saved to My activity).
 */
export function SectionHead({ title, end, mark }: { title: ReactNode; end?: ReactNode; mark?: ReactNode }) {
  return (
    <div className="ui-section-head">
      {mark}
      <SectionTitle>{title}</SectionTitle>
      {typeof end === "number" ? <span className="ui-count">{end}</span> : end}
    </div>
  );
}
