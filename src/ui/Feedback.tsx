import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { Button } from "./Button.tsx";
import { playCue } from "./chime.ts";
import { DrawnCheck, Icon, type IconName } from "./Icon.tsx";
import { usePresence } from "./motion.ts";
import { Sparks } from "./Sparks.tsx";

/**
 * A small label beside a field name.
 * sample: content that isn't FixFinder's real answer.
 * yours: the user changed it (Your edit, Your pick). Told apart by an outline, not a new color.
 * ok: a step worked, or a problem was resolved.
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

/**
 * The big mark at the top of a screen. Amber, with an icon: a screen that stops the flow (Location needed). Green, with
 * `tone="ok"`: the report went out (Sent), the one screen where things went well that gets one. With `fresh` (the user
 * just sent it) it plays the app's biggest "that worked" beat (rule 9): it pops in while its check draws on, a big
 * burst of sparks flies out of it, and the sent cue plays (chime.ts), the fullest one. Only on arrival: the sparks and
 * the cue play once, however often the screen renders.
 */
export function BigMark(props: { icon: IconName; tone?: "notice" } | { tone: "ok"; fresh?: boolean }) {
  const ok = props.tone === "ok";
  const fresh = ok && Boolean(props.fresh);
  const [celebrate] = useState(fresh);
  useEffect(() => {
    if (celebrate) playCue("sent");
  }, [celebrate]);
  return (
    <span className={["ui-bigmark", ok && "is-ok", fresh && "is-fresh"].filter(Boolean).join(" ")}>
      {!ok ? <Icon name={props.icon} size={30} /> : fresh ? <DrawnCheck size={30} /> : <Icon name="check" size={30} />}
      {celebrate && <Sparks size="mark" />}
    </span>
  );
}

/**
 * The small green check in a disc: a problem marked Resolved (Report status, the Resolved chip), a report saved (Sent). With
 * `fresh` (the user just made it so) it plays the same beat as Sent's big check, smaller: it pops in while its check
 * draws on (rule 9). `label` names it for screen readers when the text beside it doesn't say what it means.
 */
export function CheckBadge({ size = 12, strokeWidth = 2.4, fresh = false, label }: { size?: number; strokeWidth?: number; fresh?: boolean; label?: string }) {
  return (
    <span className={fresh ? "ui-resolved-check is-fresh" : "ui-resolved-check"} {...(label ? { role: "img", "aria-label": label } : {})}>
      {fresh ? <DrawnCheck size={size} strokeWidth={strokeWidth} /> : <Icon name="check" size={size} strokeWidth={strokeWidth} />}
    </span>
  );
}

/** One thing the user can do from a toast, right after the change it confirms: `{ label: "Undo", onClick }`. */
export type ToastAction = { label: string; onClick: () => void };

/**
 * A short confirmation of something that happened out of sight (copied, opening your mail app). Never holds anything
 * the user must read: it goes away by itself. One per screen, always rendered: it shows while it has text and fades
 * out, keeping its last text, when its screen passes it nothing (`<Toast>{message}</Toast>`, with message null when
 * there is nothing to say). One slot also means two confirmations can't stack on top of each other.
 * `action` puts one light inverse button at its end (Undo after leaving a rabble, Nielsen 3); a toast on its way out
 * takes no taps (rule 9).
 */
export function Toast({ children, action }: { children?: ReactNode; action?: ToastAction }) {
  const view = usePresence(Boolean(children), { children, action });
  if (!view.present) return null;
  const shown = view.content;
  return (
    <div className={shown.action ? "ui-toast has-action" : "ui-toast"} role="status" data-state={view.state} ref={view.ref} inert={view.closing}>
      <Icon name="check" size={16} />
      {shown.children}
      {shown.action && <Button variant="inverse" onClick={shown.action.onClick}>{shown.action.label}</Button>}
    </div>
  );
}

/** How long a toast from the shared slot stays up. */
const TOAST_MS = 3000;
/** How long a toast with an action stays up: long enough to read it and reach its button. */
const TOAST_ACTION_MS = 6000;

type Say = (message: string, action?: ToastAction) => void;
const ToastContext = createContext<Say | null>(null);

/**
 * The app's one toast slot. Screens and the sign-in return (SignIn) say a confirmation through `useToast()`, and it shows
 * here for a few seconds, then fades out. One slot for everything, so two confirmations can never stack: a new one
 * takes the place of the one showing. A toast with an action stays up longer, and tapping the action runs it and
 * closes the toast.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  // A fresh object each time, so the same message said twice shows for its full time again.
  const [toast, setToast] = useState<{ message: string; action?: ToastAction } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.action ? TOAST_ACTION_MS : TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);
  const say = useCallback<Say>((message, action) => setToast(action ? { message, action } : { message }), []);
  const action = toast?.action && {
    label: toast.action.label,
    onClick: () => {
      setToast(null);
      toast.action!.onClick();
    },
  };
  return (
    <ToastContext.Provider value={say}>
      {children}
      <Toast action={action}>{toast?.message}</Toast>
    </ToastContext.Provider>
  );
}

/**
 * Says a short confirmation in the app's toast slot (ToastProvider): `const say = useToast(); say("Report text copied")`.
 * An optional action puts a button on it: `say("You left the rabble", { label: "Undo", onClick: undo })`.
 */
export function useToast() {
  const say = useContext(ToastContext);
  if (!say) throw new Error("useToast needs a ToastProvider above it");
  return say;
}
