import { useEffect, useId, type ReactNode } from "react";
import { Title } from "./Text.tsx";

/**
 * A short sheet from the bottom for one question FixFinder can't answer itself, like "Did you send the email?". It
 * says why it asks, and its quieter choice ("Not yet") keeps everything as it was. Escape or a tap outside closes it.
 */
export function Sheet({ open, onClose, title, children, actions }: { open: boolean; onClose: () => void; title: ReactNode; children?: ReactNode; actions: ReactNode }) {
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="ui-sheet-layer">
      <div className="ui-backdrop" onClick={onClose} />
      <div className="ui-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="ui-grab" />
        <div className="ui-sheet-body">
          <Title as="h2" id={titleId}>{title}</Title>
          {children}
        </div>
        <div className="ui-actions">{actions}</div>
      </div>
    </div>
  );
}
