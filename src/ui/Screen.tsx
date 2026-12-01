import type { ReactNode } from "react";
import { Icon } from "./Icon.tsx";

// The page every design-system screen sits in: dark background, a scrolling body with 22 px edges, and an optional
// bar of buttons pinned to the bottom. A child with className "ui-bleed" runs edge to edge (photos, carousels).
export function Screen({ children, actions, footer, label }: { children: ReactNode; actions?: ReactNode; footer?: ReactNode; label?: string }) {
  return (
    <main className="ui-screen" aria-label={label}>
      <div className="ui-body">{children}</div>
      {actions && <div className="ui-actions">{actions}</div>}
      {footer}
    </main>
  );
}

// The top row of a screen: Back or Cancel on the left, an optional status (like "Step 2 of 3") on the right.
export function TopBar({ children, end }: { children: ReactNode; end?: ReactNode }) {
  return (
    <div className="ui-topbar">
      {children}
      {end}
    </div>
  );
}

// FixFinder's name and wrench, top of Home only, with an optional button on the right.
export function BrandRow({ end }: { end?: ReactNode }) {
  return (
    <div className="ui-brand">
      <span className="ui-logo">
        <Icon name="wrench" size={22} strokeWidth={1.8} />
        FixFinder
      </span>
      {end}
    </div>
  );
}
