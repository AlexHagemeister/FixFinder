import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { Navigate, useParams } from "react-router";
import { isResolved, RESOLVED } from "../data/types.ts";
import { formatDate, updateText, type ProblemUpdate } from "../rabbles/updates.ts";
import { useRabbleSession, type StillThere } from "../rabbles/RabbleSession.tsx";
import {
  Button, ButtonPair, Checkbox, HistoryTimeline, Notice, ReportStatus, Screen, SectionHead, Sheet, Small, Swap, TextArea, Title,
  useArrival, type HistoryEntry, type LatestUpdate,
} from "../ui/index.ts";
import { UnreachableScreen } from "./Unreachable.tsx";
import { useBack } from "./use-back.ts";

/**
 * A problem update as Report status shows it. Problem updates carry no author, so its byline is the date. On a report's
 * own page the full text shows; Home's card shows the first line or so.
 */
export function latestUpdate(update: ProblemUpdate, { preview }: { preview?: boolean } = {}): LatestUpdate {
  return {
    text: preview ? updatePreview(update) : updateText(update),
    byline: (
      <span>{formatDate(update.updatedAt)}</span>
    ),
    resolved: isResolved(update),
  };
}

export function updatePreview(update: ProblemUpdate) {
  const text = updateText(update).replace(/\s+/g, " ");
  return text.length > 96 ? `${text.slice(0, 95).trimEnd()}…` : text;
}

function TimelineNote({ text, author, at }: { text: string; author?: string; at: string }) {
  return (
    <>
      <span className="ui-body-text ui-status-message">{text}</span>
      <span className="ui-small ui-status-byline">
        {author && `${author} · `}{formatDate(at)}
      </span>
    </>
  );
}

function UpdateNote({ entry }: { entry: ProblemUpdate }) {
  return <TimelineNote text={updateText(entry)} at={entry.updatedAt} />;
}

const OTHER_UPDATE_CHOICE = { id: "other", label: "Other" } as const;
const UPDATE_CHOICES = [
  { id: "still-there", label: "Still there" },
  { id: "resolved", label: "It’s resolved" },
  OTHER_UPDATE_CHOICE,
] as const;

/**
 * Undo replaces Add update right after a save. On a problem's page it also survives a trip to Problem updates and back
 * (Nielsen 3); leaving for anywhere else ends it, so Add update is there again for the next visit.
 *
 * `fresh` while the newest update is the one the user just saved in front of them, so Report status plays its arrival
 * (rule 9). Coming back to Undo from Problem updates isn't fresh: nothing changed in front of them. `played` says the
 * last change to `saved` was the user's own (a save or an Undo), not a refused save taken back underneath.
 */
export function useUpdateConfirmation(problemId: string, surface: "home" | "page") {
  const { updates, undoUpdate, lastSavedUpdate, rememberSavedUpdate, historyOpenFor, setHistoryOpenFor } = useRabbleSession();
  const [savedId, setSavedId] = useState<string | undefined>(() =>
    surface === "page" && historyOpenFor === problemId ? lastSavedUpdate[problemId] : undefined);
  useEffect(() => {
    if (surface === "page" && historyOpenFor === problemId) setHistoryOpenFor(undefined);
    // Only on arrival: this page has consumed the trip back from Problem updates.
  }, []);
  const saved = updates[problemId]?.some((update) => update.id === savedId) ?? false;
  const arrived = useArrival();
  const fresh = savedId !== undefined && arrived(savedId, saved) && updates[problemId]?.[0]?.id === savedId;
  const played = saved === (savedId !== undefined);

  function save(updateId: string) {
    setSavedId(updateId);
    if (surface === "page") rememberSavedUpdate(problemId, updateId);
  }

  function undo() {
    if (savedId) undoUpdate(problemId, savedId);
    setSavedId(undefined);
    if (surface === "page") rememberSavedUpdate(problemId, undefined);
  }

  return { saved, fresh, played, onSave: save, undo };
}

/**
 * Add update, and Undo in its place right after a save. The change plays where it sits (Swap) when the user made it
 * (`played`). Undo arrives after the Add update sheet's exit, so it doesn't show dimmed under the sheet's backdrop and
 * then turn white (rule 9). Undo taps work the moment it shows.
 */
export function UpdateAction({ saved, played, onAdd, onUndo }: { saved: boolean; played: boolean; onAdd: () => void; onUndo: () => void }) {
  return (
    <Swap id={saved ? "undo" : "add"} play={played} afterSheet={saved}>
      <Button variant={saved ? "inverse" : "outline"} onClick={saved ? onUndo : onAdd}>{saved ? "Undo" : "Add update"}</Button>
    </Swap>
  );
}

/** Says the update was saved. `fresh` right after the save, so it arrives with Undo once the sheet has gone. */
export function UpdateConfirmation({ fresh = false }: { fresh?: boolean }) {
  const className = ["ui-row-meta ui-update-confirmation", fresh && "ui-rise is-after-sheet"].filter(Boolean).join(" ");
  return <div className={className} role="status">Thanks for checking. Update saved.</div>;
}

/** The Add update sheet. It stays mounted so it can slide away; each time it opens, it starts empty. */
export function ProblemUpdateEditor({ open, problemId, onClose, onSave }: {
  open: boolean;
  problemId: string;
  onClose: () => void;
  onSave?: (updateId: string) => void;
}) {
  const { addUpdate } = useRabbleSession();
  const formId = useId();
  const [choice, setChoice] = useState<(typeof UPDATE_CHOICES)[number]>(OTHER_UPDATE_CHOICE);
  const [customNote, setCustomNote] = useState("");
  const [customResolved, setCustomResolved] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setChoice(OTHER_UPDATE_CHOICE);
      setCustomNote("");
      setCustomResolved(false);
    }
  }
  const isOther = choice.id === "other";
  const note = isOther ? customNote : choice.label;
  const resolved = choice.id === "resolved" || (isOther && customResolved);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!note.trim()) return;
    const updateId = addUpdate(problemId, resolved ? RESOLVED : "note", note.trim());
    onSave?.(updateId);
    onClose();
  }

  return (
    <Sheet open={open} onClose={onClose} title="Add update" actions={(
      <>
        <Button type="submit" form={formId} disabled={!note.trim()}>Submit update</Button>
        <Button variant="text" onClick={onClose}>Cancel</Button>
      </>
    )}>
      <form id={formId} className="ui-update-form" onSubmit={save}>
        <div className="ui-update-options" role="group" aria-label="Update type">
          <ButtonPair>
            {UPDATE_CHOICES.map((option) => (
              <Button key={option.id} variant="outline" icon={option.id === "other" ? "pencil" : undefined}
                wide on={choice.id === option.id} onClick={() => setChoice(option)}>{option.label}</Button>
            ))}
          </ButtonPair>
        </div>
        <label className="ui-field-label" htmlFor={`${formId}-note`}>What did you see?</label>
        <TextArea id={`${formId}-note`} value={note} disabled={!isOther} onChange={(event) => setCustomNote(event.target.value)} rows={2} required />
        <Checkbox label="Mark as resolved" checked={resolved} disabled={!isOther} onChange={(event) => setCustomResolved(event.target.checked)} />
      </form>
    </Sheet>
  );
}

/**
 * Home's Is this still there?: the problem it asks about, with its Add update and Undo. Once the user saves an update,
 * the row keeps that problem, with Undo, even after the reload brings the next pick, so the answer doesn't vanish under
 * their thumb (Nielsen 1, 3). Home drops it on leaving; the next visit asks about the next problem.
 */
export function useAskedAbout(stillThere: StillThere | null) {
  const [held, setHeld] = useState<StillThere | null>(null);
  const asked = held && held.id !== stillThere?.id ? held : stillThere;
  const confirmation = useUpdateConfirmation(asked?.id ?? "", "home");

  function save(updateId: string) {
    setHeld(asked);
    confirmation.onSave(updateId);
  }

  return { asked, ...confirmation, onSave: save };
}

/**
 * Report status on a report's, problem's, or rabble's own page: where the report was sent and when, the latest problem
 * update under it, then Add update and the way to the full history. `sent` is left out when FixFinder doesn't know where
 * the first report went, rather than filling the line with a guess.
 */
export function ProblemUpdateStatus({ problemId, backLabel, sent, pending }: { problemId: string; backLabel: string; sent?: string; pending?: boolean }) {
  const { updates, refusal } = useRabbleSession();
  const [adding, setAdding] = useState(false);
  const confirmation = useUpdateConfirmation(problemId, "page");
  const newest = updates[problemId]?.[0];

  return (
    <section aria-label="Report status">
      <SectionHead title="Report status" />
      <ReportStatus
        sent={sent}
        pending={pending}
        update={newest && latestUpdate(newest)}
        fresh={confirmation.fresh}
        afterSheet
        action={<UpdateAction saved={confirmation.saved} played={confirmation.played} onAdd={() => setAdding(true)} onUndo={confirmation.undo} />}
        history={{ to: `/updates/${problemId}`, state: { backLabel } }}
      >
        {confirmation.saved && <UpdateConfirmation fresh={confirmation.fresh} />}
      </ReportStatus>
      {refusal && (refusal.route === "addUpdate" || refusal.route === "undoUpdate") && <Notice>{refusal.message}</Notice>}
      <ProblemUpdateEditor open={adding} problemId={problemId} onSave={confirmation.onSave} onClose={() => setAdding(false)} />
    </section>
  );
}

export function ProblemUpdateHistory() {
  const { id } = useParams();
  const { findItem, updates, filedReports, setHistoryOpenFor } = useRabbleSession();
  const item = findItem("Rabble", id) ?? findItem("Problem", id);
  useEffect(() => setHistoryOpenFor(id), [id, setHistoryOpenFor]);
  const back = useBack("My activity", "/reports");
  const bottom = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    bottom.current?.scrollIntoView?.({ block: "end", behavior: "instant" });
  }, [id]);
  if (item === "loading") return null;
  if (item === "unreachable") return <UnreachableScreen back={back} />;
  if (!item || item.kind === "Campaign") return <Navigate to="/reports" replace />;

  const [original, ...memberReports] = item.posts;
  const events: Array<HistoryEntry & { at: string }> = [
    ...(updates[item.id] ?? []).map((update): HistoryEntry & { at: string } => ({
      id: update.id, at: update.updatedAt, title: isResolved(update) ? "Reported resolved" : "Update",
      icon: isResolved(update) ? "check" : "message", detail: <UpdateNote entry={update} />,
    })),
    ...memberReports.map((report): HistoryEntry & { at: string } => ({
      id: `${report.when}-${report.text}`, at: report.when, title: "Report filed", icon: "send",
      detail: <TimelineNote text={report.text} author={report.yours ? "You" : report.name ?? "A member"} at={report.when} />,
    })),
    ...filedReports.filter((report) => report.problemId === item.id).map((report): HistoryEntry & { at: string } => ({
      id: report.id, at: report.filedAt, title: "Report filed", icon: "send",
      detail: <TimelineNote text={report.sent} author="You" at={report.filedAt} />,
    })),
  ];
  events.sort((left, right) => left.at.localeCompare(right.at));
  return (
    <Screen label="Problem updates" actions={<Button onClick={back.go}>Done</Button>} footer={<span ref={bottom} aria-hidden="true" />}>
      <div className="ui-title-head"><Title>Problem updates</Title><Small>{item.title} · {item.place}</Small></div>
      <HistoryTimeline entries={[
        {
          id: "submission", title: "Report filed", icon: "send", detail: (
            <>
              {item.submitted}
              {original && <TimelineNote text={original.text} author={original.yours ? "You" : original.name ?? "A member"} at={original.when} />}
            </>
          ),
        },
        ...events,
      ]} />
    </Screen>
  );
}
