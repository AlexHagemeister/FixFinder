import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon.tsx";

// The type scale. One Display per screen, at the top. Muted text is for details, never for what the user came to read.

export function Display({ children }: { children: ReactNode }) {
  return <h1 className="ui-display">{children}</h1>;
}

/** The screen title on screens that aren't Home or a tab (Working, Check the report). */
export function Title({ children, as: Tag = "h1", id }: { children: ReactNode; as?: "h1" | "h2"; id?: string }) {
  return <Tag className="ui-title" id={id}>{children}</Tag>;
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

/** A section heading with an optional count or action on the right (My reports' "In progress 2"). */
export function SectionHead({ title, end }: { title: ReactNode; end?: ReactNode }) {
  return (
    <div className="ui-section-head">
      <SectionTitle>{title}</SectionTitle>
      {typeof end === "number" ? <span className="ui-count">{end}</span> : end}
    </div>
  );
}
