import { useEffect, useId, useRef, type ReactNode } from "react";
import { Title } from "./Text.tsx";

/**
 * A short sheet from the bottom for one question FixFinder can't answer itself, like "Did you send the email?", or for
 * steps the user takes outside FixFinder, like the Home Screen steps. It says why it asks, and its quieter choice
 * ("Not yet") keeps everything as it was; a sheet of steps closes with one tap. Escape or a tap outside closes it.
 * Focus moves into the sheet when it opens and goes back where it was when it closes, so a key press can't reach the
 * button behind it.
 */
export function Sheet({ open, onClose, title, children, actions }: { open: boolean; onClose: () => void; title: ReactNode; children?: ReactNode; actions: ReactNode }) {
  const titleId = useId();
  const sheetRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement;
    sheetRef.current?.focus();
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus();
    };
  }, [open]);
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
      <div className="ui-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} ref={sheetRef}>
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
