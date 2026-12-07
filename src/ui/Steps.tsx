import { useLayoutEffect, useRef, type ReactNode } from "react";
import { DrawnCheck, Icon } from "./Icon.tsx";
import { useArrival, whenPlayed } from "./motion.ts";

export type StepStatusName = "waiting" | "current" | "done" | "failed";

/**
 * What FixFinder is doing, one row per step (the report flow's steps). A blue spinner on the current step; once a step is done its
 * mark and the line below it turn green and its detail becomes what it found. A step that finishes while the list shows gets `is-arriving`:
 * its check pops in while it draws on, and the line to the next step fills down (ui.css). Steps already finished when
 * the list mounted don't animate again. `onSettled` runs once every step has finished and the ones that just did have
 * played that arrival, so a screen can hold what comes next (Result's answer) until then, as the Joined chip's does,
 * without timers. A screen that asks after that is told at once.
 */
export function StepList({
  steps,
  label = "Steps",
  onSettled,
}: {
  /** `action` sits on a step's right, like Edit on a finished step whose answer the user can correct. */
  steps: { title: ReactNode; detail: ReactNode; status: StepStatusName; action?: ReactNode }[];
  label?: string;
  onSettled?: () => void;
}) {
  const arrived = useArrival();
  const arriving = steps.map((step, i) => arrived(String(i), step.status === "done" || step.status === "failed"));
  const rows = useRef<(HTMLLIElement | null)[]>([]);
  const settled = useRef(onSettled);
  settled.current = onSettled;
  // Once every step has finished, wait out the arrivals playing now, on the arriving rows only. A layout effect, so with
  // nothing to play (no CSS, as in tests) it settles before the screen paints.
  const arrivingKey = arriving.join();
  const listening = onSettled !== undefined;
  const allFinished = steps.every((step) => step.status === "done" || step.status === "failed");
  useLayoutEffect(() => {
    if (!listening || !allFinished) return;
    const playing = rows.current.filter((row, i): row is HTMLLIElement => arriving[i] && row !== null);
    return whenPlayed(playing, () => settled.current?.(), true);
  }, [arrivingKey, listening, allFinished]);
  return (
    <ol className="ui-steps" aria-label={label}>
      {steps.map((step, i) => (
        <li
          key={i}
          ref={(row) => {
            rows.current[i] = row;
          }}
          className={`ui-step is-${step.status}${arriving[i] ? " is-arriving" : ""}`}
        >
          <span className="ui-mark">
            {step.status === "done" &&
              (arriving[i] ? <DrawnCheck size={14} strokeWidth={2.2} /> : <Icon name="check" size={14} strokeWidth={2.2} />)}
            {step.status === "failed" && <Icon name="alert" size={14} strokeWidth={2.2} />}
            {step.status === "current" && <span className="ui-spin" />}
            {step.status === "waiting" && <span className="ui-wait" />}
          </span>
          {/* Divs, so a detail can hold a form, like the description being edited. */}
          <div className="ui-step-body">
            <span className="ui-step-title">{step.title}</span>
            <div className="ui-step-detail">{step.detail}</div>
          </div>
          {step.action && <span className="ui-step-action">{step.action}</span>}
        </li>
      ))}
    </ol>
  );
}

/** What to do somewhere FixFinder can't reach: another site's form, the phone's settings. One action per step. */
export function NumberedSteps({ steps, label }: { steps: ReactNode[]; label?: string }) {
  return (
    <ol className="ui-nsteps" aria-label={label}>
      {/* The span keeps a step that mixes text and a link on one line beside its number. */}
      {steps.map((step, i) => <li key={i}><span>{step}</span></li>)}
    </ol>
  );
}

/** Text the user wrote or sent, shown back to them. A grey bar on the left and no box, since it doesn't open. */
export function Quote({ children, id }: { children: ReactNode; id?: string }) {
  return <p className="ui-quote" id={id}>{children}</p>;
}
