import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useParams } from "react-router";
import { formatDate, updateText, type ProblemUpdate } from "../rabbles/updates.ts";
import { useRabbleSession } from "../rabbles/RabbleSession.tsx";
import {
  Button, ButtonPair, Checkbox, Chip, HistoryTimeline, Icon, Notice, ReportStatus, Screen, SectionHead, Sheet, Small, TextArea, Title,
  type HistoryEntry, type LatestUpdate,
} from "../ui/index.ts";
import { useBack } from "./use-back.ts";

/**
 * A problem update as Report status shows it. Its byline names the author only where updates have one (the samples;
 * live updates carry none), then the date. On a report's own page the full text shows, with the Sample chip on a
 * sample; Home's card shows the first line or so.
 */
export function latestUpdate(update: ProblemUpdate, { preview }: { preview?: boolean } = {}): LatestUpdate {
  return {
    text: preview ? updatePreview(update) : updateText(update),
    byline: (
      <>
        <span>{update.author && `${update.author} · `}{formatDate(update.updatedAt)}</span>
        {!preview && update.sample && <Chip tone="sample">Sample</Chip>}
      </>
    ),
    fixed: update.kind === "fixed",
  };
}

export function updatePreview(update: ProblemUpdate) {
  const text = updateText(update).replace(/\s+/g, " ");
  return text.length > 96 ? `${text.slice(0, 95).trimEnd()}…` : text;
}

function TimelineNote({ text, author, at, sample }: { text: string; author?: string; at: string; sample?: boolean }) {
  return (
    <>
      <span className="ui-body-text ui-status-message">{text}</span>
      <span className="ui-small ui-status-byline">
        {author && `${author} · `}{formatDate(at)} {sample && <Chip tone="sample">Sample</Chip>}
      </span>
    </>
  );
}

function UpdateNote({ entry }: { entry: ProblemUpdate }) {
  return <TimelineNote text={updateText(entry)} author={entry.author} at={entry.updatedAt} sample={entry.sample} />;
}

const OTHER_UPDATE_CHOICE = { id: "other", label: "Other" } as const;
const UPDATE_CHOICES = [
  { id: "broken", label: "Still broken" },
  { id: "fixed", label: "It’s fixed" },
  OTHER_UPDATE_CHOICE,
] as const;

/**
 * Undo replaces Add update right after a save. On a problem's page it also survives a trip to Problem updates and back
 * (Nielsen 3); leaving for anywhere else ends it, so Add update is there again for the next visit.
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

  function save(updateId: string) {
    setSavedId(updateId);
    if (surface === "page") rememberSavedUpdate(problemId, updateId);
  }

  function undo() {
    if (savedId) undoUpdate(problemId, savedId);
    setSavedId(undefined);
    if (surface === "page") rememberSavedUpdate(problemId, undefined);
  }

  return { saved, onSave: save, undo };
}

export function UpdateAction({ saved, onAdd, onUndo }: { saved: boolean; onAdd: () => void; onUndo: () => void }) {
  return <Button variant={saved ? "inverse" : "outline"} onClick={saved ? onUndo : onAdd}>{saved ? "Undo" : "Add update"}</Button>;
}

export function UpdateConfirmation() {
  return <div className="ui-row-meta ui-update-confirmation" role="status">Thanks for checking. Update saved.</div>;
}

export function ProblemUpdateEditor({ problemId, onClose, onSave }: {
  problemId: string;
  onClose: () => void;
  onSave?: (updateId: string) => void;
}) {
  const { addUpdate } = useRabbleSession();
  const formId = useId();
  const [choice, setChoice] = useState<(typeof UPDATE_CHOICES)[number]>(OTHER_UPDATE_CHOICE);
  const [customNote, setCustomNote] = useState("");
  const [customFixed, setCustomFixed] = useState(false);
  const isOther = choice.id === "other";
  const note = isOther ? customNote : choice.label;
  const fixed = choice.id === "fixed" || (isOther && customFixed);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!note.trim()) return;
    const updateId = addUpdate(problemId, fixed ? "fixed" : "note", note.trim());
    onSave?.(updateId);
    onClose();
  }

  return (
    <Sheet open onClose={onClose} title="Add update" actions={(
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
        <Checkbox label="Mark as fixed" checked={fixed} disabled={!isOther} onChange={(event) => setCustomFixed(event.target.checked)} />
      </form>
    </Sheet>
  );
}

/**
 * Report status on a report's, problem's, or rabble's own page: where the report was sent and when, the latest problem
 * update under it, then Add update and the way to the full history. `sent` is left out when FixFinder doesn't know where
 * the first report went, rather than filling the line with a guess.
 */
export function ProblemUpdateStatus({ problemId, backLabel, sent }: { problemId: string; backLabel: string; sent?: string }) {
  const { updates, refusal } = useRabbleSession();
  const [adding, setAdding] = useState(false);
  const confirmation = useUpdateConfirmation(problemId, "page");
  const newest = updates[problemId]?.[0];

  return (
    <section aria-label="Report status">
      <SectionHead title="Report status" />
      <ReportStatus sent={sent} update={newest && latestUpdate(newest)} />
      <div className="ui-status-actions">
        <UpdateAction saved={confirmation.saved} onAdd={() => setAdding(true)} onUndo={confirmation.undo} />
        <Link className="ui-link" to={`/updates/${problemId}`} state={{ backLabel }}>
          Problem updates
          <Icon name="chevron" size={16} />
        </Link>
        {confirmation.saved && <UpdateConfirmation />}
      </div>
      {refusal && (refusal.route === "addUpdate" || refusal.route === "undoUpdate") && <Notice>{refusal.message}</Notice>}
      {adding && <ProblemUpdateEditor problemId={problemId} onSave={confirmation.onSave} onClose={() => setAdding(false)} />}
    </section>
  );
}

export function ProblemUpdateHistory() {
  const { id } = useParams();
  const { findItem, updates, filedReports, setHistoryOpenFor } = useRabbleSession();
  const item = findItem("Rabble", id) ?? findItem("Problem", id);
  useEffect(() => setHistoryOpenFor(id), [id, setHistoryOpenFor]);
  const back = useBack("My reports", "/reports");
  const bottom = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    bottom.current?.scrollIntoView?.({ block: "end", behavior: "instant" });
  }, [id]);
  if (item === "loading") return null;
  if (!item || item.kind === "Campaign") return <Navigate to="/reports" replace />;

  const [original, ...memberReports] = item.posts;
  const events: Array<HistoryEntry & { at: string }> = [
    ...(updates[item.id] ?? []).map((update): HistoryEntry & { at: string } => ({
      id: update.id, at: update.updatedAt, title: update.kind === "fixed" ? "Reported fixed" : "Update",
      icon: update.kind === "fixed" ? "check" : "inbox", detail: <UpdateNote entry={update} />,
    })),
    ...memberReports.map((report): HistoryEntry & { at: string } => ({
      id: `${report.when}-${report.text}`, at: report.when, title: "Report filed", icon: "send",
      detail: <TimelineNote text={report.text} author={report.yours ? "You" : report.name ?? "A member"} at={report.when} sample={report.sample} />,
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
              {original && <TimelineNote text={original.text} author={original.yours ? "You" : original.name ?? "A member"} at={original.when} sample={original.sample} />}
            </>
          ),
        },
        ...events,
      ]} />
    </Screen>
  );
}
