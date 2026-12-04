import type { ComponentProps, ReactNode } from "react";
import { Icon, type IconName } from "./Icon.tsx";

// ComponentProps keeps `ref`, which React 19 passes like any other prop, so a screen can put focus back on a button.
type NativeButton = Omit<ComponentProps<"button">, "className" | "style">;

type ButtonProps = NativeButton & {
  /**
   * primary: the one step forward on a screen, at the bottom (Done, Continue). At most one per screen.
   * text: the quieter choice right under a primary button (Not now, Describe it yourself).
   * outline: an action inside the page, next to what it acts on (Follow, Still there, Cancel in an edit).
   * outline-accent: the outline button that confirms, beside a plain outline one (Save next to Cancel).
   * inverse: a light button for Undo immediately after a change.
   */
  variant?: "primary" | "text" | "outline" | "outline-accent" | "inverse";
  icon?: IconName;
  /** An icon after the label, like the arrow on "Continue to the form". */
  iconAfter?: IconName;
  /** Outline only: stretches to share a row with another button. */
  wide?: boolean;
  /** Outline only: the button is switched on (Following). Sets aria-pressed. */
  on?: boolean;
  children: ReactNode;
};

const VARIANT_CLASS = { primary: "ui-btn", text: "ui-btn-text", outline: "ui-obtn", "outline-accent": "ui-obtn is-accent", inverse: "ui-obtn is-inverse" };

export function Button({ variant = "primary", icon, iconAfter, wide, on, children, type = "button", ...rest }: ButtonProps) {
  const outline = variant === "outline" || variant === "outline-accent";
  const className = [VARIANT_CLASS[variant], outline && wide && "is-wide", outline && on && "is-on"].filter(Boolean).join(" ");
  const iconSize = outline || variant === "inverse" ? 15 : 20;
  return (
    <button type={type} className={className} aria-pressed={outline && on !== undefined ? on : undefined} {...rest}>
      {icon && <Icon name={icon} size={iconSize} />}
      {children}
      {iconAfter && <Icon name={iconAfter} size={iconSize} />}
    </button>
  );
}

/** Two outline buttons side by side (Still there / It is gone, Cancel / Save). */
export function ButtonPair({ children }: { children: ReactNode }) {
  return <div className="ui-pair">{children}</div>;
}

/** Back or Cancel, top left of a screen. Shows the back arrow unless `arrow` is false (Cancel has none). */
export function BackButton({ children = "Back", arrow = true, ...rest }: NativeButton & { children?: ReactNode; arrow?: boolean }) {
  return (
    <button type="button" className="ui-back" {...rest}>
      {arrow && <Icon name="back" size={15} />}
      {children}
    </button>
  );
}

/** A small action on the right of a field it changes (Edit, Change, Copy). */
export function ActionButton({ icon, children, ...rest }: NativeButton & { icon?: IconName; children: ReactNode }) {
  return (
    <button type="button" className="ui-action" {...rest}>
      {icon && <Icon name={icon} size={15} />}
      {children}
    </button>
  );
}

/** A link to another site. Always ends with the arrow-out icon. */
export function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="ui-link" href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <Icon name="external" size={15} />
    </a>
  );
}

/** A button on top of a photo, like Retake photo. Frosted glass so it shows on any photo. */
export function PhotoOverlayButton({ icon = "back", children, ...rest }: NativeButton & { icon?: IconName; children: ReactNode }) {
  return (
    <button type="button" className="ui-float" {...rest}>
      <Icon name={icon} size={15} />
      {children}
    </button>
  );
}
