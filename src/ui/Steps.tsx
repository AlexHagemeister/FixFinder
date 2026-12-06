import type { ReactNode } from "react";
import { Icon } from "./Icon.tsx";
import { useArrival } from "./motion.ts";

export type StepStatusName = "waiting" | "current" | "done" | "failed";

/**
 * What FixFinder is doing, one row per step (the report flow's steps). A blue spinner on the current step; once a step is done its
 * detail becomes what it found. A step that finishes while the list shows gets `is-arriving`: its check grows in and
 * the line to the next step fills down (ui.css). Steps already finished when the list mounted don't animate again.
 */
export function StepList({
  steps,
  label = "Steps",
}: {
  /** `action` sits on a step's right, like Edit on a finished step whose answer the user can correct. */
  steps: { title: ReactNode; detail: ReactNode; status: StepStatusName; action?: ReactNode }[];
  label?: string;
}) {
  const arrived = useArrival();
  return (
    <ol className="ui-steps" aria-label={label}>
      {steps.map((step, i) => (
        <li
          key={i}
          className={`ui-step is-${step.status}${arrived(String(i), step.status === "done" || step.status === "failed") ? " is-arriving" : ""}`}
        >
          <span className="ui-mark">
            {step.status === "done" && <Icon name="check" size={14} strokeWidth={2.2} />}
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
