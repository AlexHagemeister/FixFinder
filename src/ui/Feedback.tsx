import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { Icon, type IconName } from "./Icon.tsx";
import { usePresence } from "./motion.ts";

/**
 * A small label beside a field name.
 * sample: content that isn't FixFinder's real answer.
 * yours: the user changed it (Your edit, Your pick). Told apart by an outline, not a new color.
 * ok: a step worked, or a problem was fixed.
 * kind: what something is in a feed (Rabble, Campaign, Problem). Grey, since it is a name, not a state.
 * With onClick it is a button that opens a sheet about that state (Joined opens Leave): a blue chevron is its signifier,
 * and its tap target is 40 px tall though it looks the same size.
 */
export function Chip({ tone, icon, children, onClick }: { tone: "sample" | "yours" | "ok" | "kind"; icon?: IconName; children: ReactNode; onClick?: () => void }) {
  if (onClick) return (
    <button type="button" className={`ui-chip is-${tone} ui-chip-button`} onClick={onClick} aria-haspopup="dialog">
      {icon && <Icon name={icon} size={11} strokeWidth={2.2} />}
      {children}
      <span className="ui-chip-chevron"><Icon name="chevron" size={11} strokeWidth={2.4} /></span>
    </button>
  );
  return (
    <span className={`ui-chip is-${tone}`}>
      {icon && <Icon name={icon} size={11} strokeWidth={2.2} />}
      {children}
    </span>
  );
}

/** Something went wrong or needs the user. Says what happened and what to do next (Nielsen 9). Amber, never red. */
export function Notice({ children, alert = true }: { children: ReactNode; alert?: boolean }) {
  return (
    <div className="ui-notice" role={alert ? "alert" : undefined}>
      <Icon name="alert" size={18} />
      <span>{children}</span>
    </div>
  );
}

/** Top of a screen that stops the flow (Location needed). A screen where things went well doesn't get one. */
export function BigMark({ icon }: { icon: IconName }) {
  return (
    <span className="ui-bigmark">
      <Icon name={icon} size={30} />
    </span>
  );
}

/**
 * A short confirmation of something that happened out of sight (copied, opening your mail app). Never holds anything
 * the user must read: it goes away by itself. One per screen, always rendered: it shows while it has text and fades
 * out, keeping its last text, when its screen passes it nothing (`<Toast>{message}</Toast>`, with message null when
 * there is nothing to say). One slot also means two confirmations can't stack on top of each other.
 */
export function Toast({ children }: { children?: ReactNode }) {
  const view = usePresence(Boolean(children), children);
  if (!view.present) return null;
  return (
    <div className="ui-toast" role="status" data-state={view.state} ref={view.ref}>
      <Icon name="check" size={16} />
      {view.content}
    </div>
  );
}

/** How long a toast from the shared slot stays up. */
const TOAST_MS = 3000;

const ToastContext = createContext<((message: string) => void) | null>(null);

/**
 * The app's one toast slot. Screens and the sign-in return (SignIn) say a confirmation through `useToast()`, and it shows
 * here for a few seconds, then fades out. One slot for everything, so two confirmations can never stack: a new one
 * takes the place of the one showing.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  // A fresh object each time, so the same message said twice shows for its full time again.
  const [toast, setToast] = useState<{ message: string } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);
  const say = useCallback((message: string) => setToast({ message }), []);
  return (
    <ToastContext.Provider value={say}>
      {children}
      <Toast>{toast?.message}</Toast>
    </ToastContext.Provider>
  );
}

/** Says a short confirmation in the app's toast slot (ToastProvider): `const say = useToast(); say("You left the rabble")`. */
export function useToast() {
  const say = useContext(ToastContext);
  if (!say) throw new Error("useToast needs a ToastProvider above it");
  return say;
}
