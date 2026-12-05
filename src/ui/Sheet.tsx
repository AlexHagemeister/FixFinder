import { useEffect, useId, type ReactNode } from "react";
import { usePresence } from "./motion.ts";
import { Title } from "./Text.tsx";

/**
 * A short sheet from the bottom for one question FixFinder can't answer itself, like "Did you send the email?", or for
 * steps the user takes outside FixFinder, like the Home Screen steps. It says why it asks, and its quieter choice
 * ("Not yet") keeps everything as it was; a sheet of steps closes with one tap. Escape or a tap outside closes it.
 * Focus moves into the sheet when it opens and goes back where it was when it closes, so a key press can't reach the
 * button behind it. Neither move scrolls the page, and the page can't scroll while the sheet is open (ui.css).
 * It slides up, and slides back down when it closes (usePresence), still showing what it showed while open.
 */
export function Sheet({ open, onClose, title, children, actions }: { open: boolean; onClose: () => void; title: ReactNode; children?: ReactNode; actions: ReactNode }) {
  const titleId = useId();
  const view = usePresence(open, { title, children, actions });
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement;
    // Without preventScroll, focusing the sheet while it still sits below the screen (its slide-up) scrolls the page.
    view.ref.current?.focus({ preventScroll: true });
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!view.present) return null;
  const shown = view.content;
  return (
    <div className="ui-sheet-layer" data-state={view.state} inert={view.closing}>
      <div className="ui-backdrop" onClick={onClose} />
      <div className="ui-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} ref={view.ref}>
        <div className="ui-grab" />
        <div className="ui-sheet-body">
          <Title as="h2" id={titleId}>{shown.title}</Title>
          {shown.children}
        </div>
        <div className="ui-actions">{shown.actions}</div>
      </div>
    </div>
  );
}
