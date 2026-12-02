import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router";
import {
  MAX_DESCRIPTION_CHARS,
  normalizeDescription,
  useReportFlow,
  type PhotoProblem,
  type StepId,
  type StepStatus,
} from "../flow/flow-context.ts";
import { AlertIcon, CheckIcon, ExternalIcon } from "../icons.tsx";
import { Icon, PhotoOverlayButton } from "../ui/index.ts";
import { PhotoInput } from "./PhotoInput.tsx";
import { ChangeLocation } from "./ChangeLocation.tsx";
import { LocationMapPreview } from "./LocationMapPreview.tsx";

// A field's name, with a chip when the value is sample output or was edited by the user.
function FieldName({ name, sample = false, edited = false }: { name: string; sample?: boolean; edited?: boolean }) {
  const chip = edited ? { label: "Your edit", tone: "edited" } : sample ? { label: "Sample", tone: "sample" } : null;
  if (!chip) return <span className="field-name">{name}</span>;
  return (
    <span className="field-head">
      <span className="field-name">{name}</span>
      <span className={`chip ${chip.tone}`}>{chip.label}</span>
    </span>
  );
}

// Each row's mark says where its step stands: a grey ring while it waits, a spinner while it runs, a green check once
// it worked, and an alert mark when it didn't (VISION invariant 7, Nielsen 1).
function StepMark({ status }: { status: StepStatus }) {
  if (status === "failed") {
    return (
      <div className="mark failed">
        <AlertIcon />
      </div>
    );
  }
  if (status === "done") {
    return (
      <div className="mark done">
        <CheckIcon />
      </div>
    );
  }
  return <div className="mark">{status === "current" ? <div className="spin" /> : <div className="wait" />}</div>;
}

// What a row says before its step has an answer.
const STEP_COPY: Record<StepId, { name: string; current: string }> = {
  photo: { name: "Description", current: "Looking at what the photo shows" },
  location: { name: "Location", current: "Getting your location" },
  responsibleParty: { name: "Responsible party", current: "Checking who maintains this location" },
};

// A row whose step has no answer yet: its mark, its name, and what the step is doing. `action` is a button on the
// row's right, where Edit and Change sit in the rows above; `children` adds what a failed step says, on its own line
// under the row's text, so a notice gets the row's full width.
function StepRow({
  id,
  status,
  detail,
  action,
  children,
}: {
  id: StepId;
  status: StepStatus;
  detail?: string;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className={["row", children && "row-wrap", status === "waiting" && "row-waiting"].filter(Boolean).join(" ")}>
      <StepMark status={status} />
      <div className="stack grow">
        <span className="field-name">{STEP_COPY[id].name}</span>
        <span className="small">{detail ?? (status === "current" ? STEP_COPY[id].current : "Waiting")}</span>
      </div>
      {action}
      {children && <div className="row-below">{children}</div>}
    </div>
  );
}

// The photo whole, on its own, opened by tapping the photo on Result. Like Change location, it is a modal dialog behind
// a search param, so the back gesture closes it instead of leaving Result (Nielsen 3).
function PhotoViewer({ url, onClose }: { url: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const modal = dialog.current!;
    const focused = document.activeElement;
    modal.showModal();
    return () => {
      modal.close();
      if (focused instanceof HTMLElement && focused.isConnected) focused.focus();
    };
  }, []);

  return (
    <dialog
      className="photo-viewer"
      ref={dialog}
      aria-label="Your photo"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <img src={url} alt="Your photo, whole" />
      <div className="result-overlay">
        <PhotoOverlayButton icon="x" onClick={onClose} autoFocus>
          Close
        </PhotoOverlayButton>
      </div>
    </dialog>
  );
}

// When the photo step does not work: what the Description row says, and the notice under it (Nielsen 9).
const PHOTO_PROBLEM_COPY: Record<PhotoProblem, { detail: string; notice: string }> = {
  unclear: {
    detail: "Couldn't tell what the problem is",
    notice: "FixFinder couldn't tell what the problem is from this photo.",
  },
  unreachable: {
    detail: "Couldn't reach the photo reader",
    notice: "FixFinder couldn't reach its photo reader. Try again, or describe the problem yourself.",
  },
};

// What Result says when a lookup again after an edit does not give a new answer. The previous answer stays (Nielsen 9).
const RECHECK_NOTICE = {
  failed: "FixFinder couldn't update who is responsible for your edit. This is still its earlier answer.",
  outsideBerkeley: "FixFinder covers Berkeley only for now, and this location is outside Berkeley. This is still its earlier answer.",
} as const;

// Result: the one screen of the report flow after the photo. It fills in the description, the location, and the
// responsible party in place, each row with its mark (VISION invariant 7). Once the description and location are done,
// the user checks them and taps Next, and only then does FixFinder look up who is responsible (invariants 5 and 8).
export function Result() {
  const {
    photo,
    steps,
    location,
    correctedLocation,
    description,
    photoProblem,
    result,
    lookupLocation,
    recheck,
    startReport,
    retryPhoto,
    next,
    editDescription,
    tryLookupAgain,
    setCorrectedLocation,
  } = useReportFlow();
  const rechecking = recheck === "running";
  const recheckProblem = recheck === "failed" || recheck === "outsideBerkeley" ? recheck : null;
  const navigate = useNavigate();
  const photoInput = useRef<HTMLInputElement>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const answerRowRef = useRef<HTMLDivElement>(null);
  const recheckProblemRef = useRef<HTMLDivElement>(null);
  const shouldRestoreFocusRef = useRef(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  // A HEIC photo can't be shown until it has become a JPEG, so an empty photo box stands in for it instead of a broken image.
  const [unshownUrl, setUnshownUrl] = useState<string | null>(null);

  const [searchParams, setSearchParams] = useSearchParams();
  const editingLocation = searchParams.has("change-location");
  const viewingPhoto = searchParams.has("photo");
  const shownLocation = correctedLocation ?? location;

  useEffect(() => {
    if (!editing && shouldRestoreFocusRef.current) {
      shouldRestoreFocusRef.current = false;
      editButtonRef.current?.focus();
    }
  }, [editing]);

  function openLocationPicker() {
    const next = new URLSearchParams(searchParams);
    next.set("change-location", "");
    setSearchParams(next);
  }

  function openPhotoViewer() {
    const next = new URLSearchParams(searchParams);
    next.set("photo", "");
    setSearchParams(next);
  }

  // When the answer lands, its row is brought into view, in case a long description or location pushed it down
  // (visibility of system status, Nielsen 1). Optional call: test DOMs have no scrollIntoView.
  const found = steps.responsibleParty === "done" && result !== null;
  useEffect(() => {
    if (found) answerRowRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [found]);
  // Likewise a notice that the lookup again did not work, which sits under the answer.
  useEffect(() => {
    if (recheckProblem) recheckProblemRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [recheckProblem]);

  // A reload or a direct visit has nothing in memory to show.
  if (!photo) return <Navigate to="/" replace />;

  // The description and location are in, and the lookup waits for the user's Next.
  const readyForNext = steps.photo === "done" && steps.location === "done" && steps.responsibleParty === "waiting";

  function startEditing() {
    if (!description) return;
    setDraft(description.text);
    setEditing(true);
  }

  function cancelEditing() {
    shouldRestoreFocusRef.current = true;
    setEditing(false);
  }

  function onSave(event: FormEvent) {
    event.preventDefault();
    const trimmed = normalizeDescription(draft);
    if (trimmed) editDescription(trimmed);
    shouldRestoreFocusRef.current = true;
    setEditing(false);
  }

  return (
    <main className="screen result-screen">
      {/* The photo is a short strip so all three rows and the one current action fit on a phone without scrolling
          (aesthetic and minimalist design, Nielsen 8). It is shown whole, letterboxed over a blurred copy of itself, so
          a portrait photo's problem is never cropped out; tapping it opens it full screen. */}
      <div className="result-photo-wrap">
        {unshownUrl === photo.url ? (
          <div className="result-photo" role="img" aria-label="Your photo" />
        ) : (
          <>
            <img className="result-photo-backdrop" src={photo.url} alt="" aria-hidden="true" />
            <img className="result-photo" src={photo.url} alt="Your photo" onError={() => setUnshownUrl(photo.url)} />
            <button type="button" className="result-photo-open" aria-label="Show the whole photo" onClick={openPhotoViewer} />
          </>
        )}
        {/* The way out sits on the photo instead of its own bar, to give the rows the room. Until there is an answer,
            Cancel lands on Home, which ends the report (user control and freedom, Nielsen 3). Once there is one,
            Retake photo opens the camera, as its label says, and a new photo starts a new report; if the user closes
            the camera without a photo, Result stays. Done goes back to Home. Cancel and Done step aside while the
            description editor is open, which has its own Cancel. */}
        <div className="result-overlay">
          {found ? (
            <PhotoOverlayButton icon="camera" onClick={() => photoInput.current?.click()}>
              Retake photo
            </PhotoOverlayButton>
          ) : (
            !editing && (
              <PhotoOverlayButton icon="x" onClick={() => navigate("/")}>
                Cancel
              </PhotoOverlayButton>
            )
          )}
          {found && !editing && (
            <PhotoOverlayButton icon="check" onClick={() => navigate("/")}>
              Done
            </PhotoOverlayButton>
          )}
        </div>
        <PhotoInput ref={photoInput} onPick={startReport} />
      </div>
      <div className="scroll result-scroll">
        <div className="result-details">
          {/* One heading that stays the same from the photo to the answer, so nothing below it moves (Nielsen 8). */}
          <h1 className="h-l">Your report</h1>
          <div className="card rows">
            {steps.photo !== "done" || !description ? (
              <StepRow
                id="photo"
                status={steps.photo}
                detail={steps.photo === "failed" && photoProblem ? PHOTO_PROBLEM_COPY[photoProblem].detail : undefined}
              >
                {photoProblem && (
                  <p className="notice" role="alert">
                    {PHOTO_PROBLEM_COPY[photoProblem].notice}
                  </p>
                )}
              </StepRow>
            ) : editing ? (
              <div className="row">
                <StepMark status="done" />
                <form className="stack grow edit-description-form" onSubmit={onSave}>
                  <label className="field-name" htmlFor="edit-description">
                    Description
                  </label>
                  <input
                    id="edit-description"
                    className="text-input"
                    type="text"
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") cancelEditing();
                    }}
                    maxLength={MAX_DESCRIPTION_CHARS}
                    autoComplete="off"
                    enterKeyHint="done"
                    autoFocus
                  />
                  <div className="btn-row">
                    <button type="button" className="btn small" onClick={cancelEditing}>
                      Cancel
                    </button>
                    <button type="submit" className="btn small primary">
                      Save
                    </button>
                  </div>
                </form>
              </div>
            ) : (
              <button ref={editButtonRef} type="button" className="row row-button" onClick={startEditing}>
                <StepMark status="done" />
                <span className="stack grow">
                  {/* A Sample chip marks stand-in output; "Your edit" marks a description the user changed here. */}
                  <FieldName name="Description" sample={description.sample} edited={description.edited} />
                  <span className="value">{description.text}</span>
                </span>
                <span className="row-action">Edit</span>
              </button>
            )}
            {steps.location !== "done" || !shownLocation ? (
              <StepRow id="location" status={steps.location} />
            ) : (
              <div className="row">
                <StepMark status="done" />
                <div className="stack grow">
                  <button
                    type="button"
                    className="location-change"
                    aria-label="Change location"
                    aria-describedby="result-location"
                    onClick={openLocationPicker}
                  >
                    <span className="stack grow">
                      <span className="field-name">Location</span>
                      <span className="value" id="result-location">{shownLocation.location ?? "Location name unavailable"}</span>
                    </span>
                    <span className="location-change-signifier">Change</span>
                  </button>
                  {correctedLocation && <span className="chip location-pick">Your pick</span>}
                  {!shownLocation.location && (correctedLocation ? (
                    <span className="small">FixFinder saved the pin you chose.</span>
                  ) : (
                    <span className="small">
                      FixFinder couldn't put this location into words. It still uses where your phone was to find who
                      is responsible.
                    </span>
                  ))}
                  <LocationMapPreview location={shownLocation} onChange={openLocationPicker} />
                </div>
              </div>
            )}
            {/* The check gate: once the description and location are in, it sits between them and the step it holds
                back, so the user sees the check blocks the lookup (Nielsen 1). Next is the one way past it, and it goes
                away once tapped. While the description editor is open it steps aside, since the editor has its own
                Save and Cancel. */}
            {readyForNext && !editing && (
              <div className="result-gate" role="group" aria-label="Check before the lookup">
                {/* The arrow points at the two rows to check; their own Edit and Change say how to fix them, so the
                    words only need to ask. */}
                <span className="result-gate-text">
                  <Icon name="arrowUp" size={18} strokeWidth={2} />
                  Look right?
                </span>
                <button type="button" className="btn small primary row-next" onClick={next}>
                  Next
                </button>
              </div>
            )}
            {!found ? (
              <StepRow
                id="responsibleParty"
                status={steps.responsibleParty}
                detail={steps.responsibleParty === "failed" ? "Couldn't finish the lookup" : undefined}
                action={
                  // A failed first lookup puts Try again on the row's right, where Edit and Change sit in the rows
                  // above (Nielsen 9). Old .btn, like the description editor's buttons.
                  steps.responsibleParty === "failed" ? (
                    <button type="button" className="btn small row-next" onClick={tryLookupAgain}>
                      Try again
                    </button>
                  ) : undefined
                }
              >
                {/* The first lookup failed, so there is no earlier answer to keep: a notice here, on the same screen,
                    instead of ending the report (Nielsen 9). */}
                {steps.responsibleParty === "failed" && (
                  <p className="notice" role="alert">
                    FixFinder couldn't look up who is responsible. Try again.
                  </p>
                )}
              </StepRow>
            ) : (
              <div className={recheckProblem ? "row row-wrap" : "row"} ref={answerRowRef}>
                {/* The lookup again after an edit spins like the first lookup; a failed one keeps the earlier answer. */}
                <StepMark status={rechecking ? "current" : "done"} />
                <div className="stack grow">
                  <FieldName name="Responsible party" sample={!rechecking && result.placeholder} />
                  {/* While the lookup runs again for an edited description, the old answer is not shown as the answer. */}
                  <span className="value" aria-live="polite">
                    {rechecking ? "Checking again with your edit" : result.responsibleParty}
                  </span>
                  {/* Old .small, not src/ui's Small: Small's muted grey is set for the dark design system and reads
                      too pale on this screen's light card. */}
                  {!rechecking && result.generalRoute && (
                    <span className="small">
                      General route, not a specific match: FixFinder couldn't tell who is responsible
                      {result.emergency ? "." : ", so this goes to the City's general 311 form."}
                    </span>
                  )}
                  {!rechecking && correctedLocation && lookupLocation !== correctedLocation && (
                    <span className="small">FixFinder used its original location for this lookup.</span>
                  )}
                  {!rechecking && (
                    <a className="source" href={result.source.url} target="_blank" rel="noopener noreferrer">
                      Source: {result.source.name}
                      <ExternalIcon />
                    </a>
                  )}
                </div>
                {/* A lookup again that did not give a new answer: the earlier answer stays above, and the notice and
                    Try again go under it at the row's full width (Nielsen 9). */}
                {recheckProblem && (
                  <div className="row-below stack recheck-problem" ref={recheckProblemRef}>
                    <p className="notice" role="alert">
                      {RECHECK_NOTICE[recheckProblem]}
                    </p>
                    {recheckProblem === "failed" && (
                      <button type="button" className="btn small" onClick={tryLookupAgain}>
                        Try again
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      {/* The bottom area is there from the start, empty until it has something to hold, so its arrival never moves the
          rows or covers the answer (Nielsen 8). It holds the next steps when the photo could not be read, and the step
          forward once there is an answer. Old .btn classes, like the rest of this screen. */}
      <div className="actions result-actions">
        {!editing && photoProblem && (
          // The next steps keep the photo: Try again reads it again, and Describe it yourself carries on with it. A
          // photo FixFinder couldn't make out leads with Retake photo, since reading the same photo again would not help.
          <>
            {photoProblem === "unclear" ? (
              <button type="button" className="btn primary" onClick={() => photoInput.current?.click()}>
                Retake photo
              </button>
            ) : (
              <button type="button" className="btn primary" onClick={retryPhoto}>
                Try again
              </button>
            )}
            <button type="button" className="btn text" onClick={() => navigate("/describe")}>
              Describe it yourself
            </button>
          </>
        )}
        {!editing && found && (
          // Off while the lookup runs again, so a report cannot be drafted for an answer that is about to change.
          <button type="button" className="btn primary" disabled={rechecking} onClick={() => navigate("/report")}>
            Looks right, draft the report
          </button>
        )}
      </div>
      {viewingPhoto && <PhotoViewer url={photo.url} onClose={() => navigate(-1)} />}
      {editingLocation && shownLocation && (
        <ChangeLocation
          location={shownLocation}
          onCancel={() => navigate(-1)}
          onConfirm={(picked) => {
            setCorrectedLocation(picked);
            navigate(-1);
          }}
        />
      )}
    </main>
  );
}
