import { createContext, useCallback, useContext, useEffect, useRef, useState, type FocusEvent, type ReactNode } from "react";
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

/** What holds a toast with an action on screen: the pointer over it, or focus inside it (WCAG 2.2.1). */
type ToastHold = "pointer" | "focus";

/**
 * A short confirmation of something that happened out of sight (copied, opening your mail app). Never holds anything
 * the user must read: it goes away by itself. One per screen, always rendered: it shows while it has text and fades
 * out, keeping its last text, when its screen passes it nothing (`<Toast>{message}</Toast>`, with message null when
 * there is nothing to say). One slot also means two confirmations can't stack on top of each other.
 * `action` puts one light inverse button at its end (Undo after leaving a rabble, Nielsen 3); a toast on its way out
 * takes no taps (rule 9). `onHold` hears when the pointer is over a toast with an action or focus is inside it, so
 * its slot can wait while the user reaches the button.
 */
export function Toast({ children, action, onHold }: { children?: ReactNode; action?: ToastAction; onHold?: (hold: ToastHold, on: boolean) => void }) {
  const view = usePresence(Boolean(children), { children, action });
  if (!view.present) return null;
  const shown = view.content;
  const holds = shown.action && onHold ? {
    onPointerEnter: () => onHold("pointer", true),
    onPointerLeave: () => onHold("pointer", false),
    onFocus: () => onHold("focus", true),
    onBlur: (event: FocusEvent<HTMLDivElement>) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onHold("focus", false);
    },
  } : {};
  return (
    <div className={shown.action ? "ui-toast has-action" : "ui-toast"} role="status" data-state={view.state} ref={view.ref} inert={view.closing} {...holds}>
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

/** Says a toast, and returns a way to take that toast down early (it leaves a newer toast alone). */
type Say = (message: string, action?: ToastAction) => () => void;
const ToastContext = createContext<Say | null>(null);
type Said = { message: string; action?: ToastAction };

/**
 * The app's one toast slot. Screens and the sign-in return (SignIn) say a confirmation through `useToast()`, and it shows
 * here for a few seconds, then fades out. One slot for everything, so two confirmations can never stack: a new one
 * takes the place of the one showing. A toast with an action stays up longer, its time stops while the pointer is over
 * it or focus is inside it and goes on from where it stopped after, and tapping the action runs it and closes the toast.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  // A fresh object each time, so the same message said twice shows for its full time again.
  const [toast, setToast] = useState<Said | null>(null);
  const [holds, setHolds] = useState<Record<ToastHold, boolean>>({ pointer: false, focus: false });
  const held = holds.pointer || holds.focus;
  // The time the showing toast has left, counted down only while nothing holds it.
  const timeLeft = useRef<{ toast: Said; ms: number } | null>(null);
  useEffect(() => {
    if (!toast || held) return;
    if (timeLeft.current?.toast !== toast) timeLeft.current = { toast, ms: toast.action ? TOAST_ACTION_MS : TOAST_MS };
    const left = timeLeft.current;
    const started = Date.now();
    const timer = setTimeout(() => setToast(null), left.ms);
    return () => {
      clearTimeout(timer);
      left.ms -= Date.now() - started;
    };
  }, [toast, held]);
  const say = useCallback<Say>((message, action) => {
    const said: Said = action ? { message, action } : { message };
    setHolds({ pointer: false, focus: false });
    setToast(said);
    return () => setToast((current) => current === said ? null : current);
  }, []);
  const hold = useCallback((how: ToastHold, on: boolean) => setHolds((current) => ({ ...current, [how]: on })), []);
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
      <Toast action={action} onHold={hold}>{toast?.message}</Toast>
    </ToastContext.Provider>
  );
}

/**
 * Says a short confirmation in the app's toast slot (ToastProvider): `const say = useToast(); say("Report text copied")`.
 * An optional action puts a button on it: `say("You left the rabble", { label: "Undo", onClick: undo })`. It returns a
 * close for that toast, for when what it says stops being true (the leave didn't go through).
 */
export function useToast() {
  const say = useContext(ToastContext);
  if (!say) throw new Error("useToast needs a ToastProvider above it");
  return say;
}
