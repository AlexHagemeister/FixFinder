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
import { AlertIcon, BackIcon, CheckIcon, ExternalIcon } from "../icons.tsx";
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

// A row whose step has no answer yet: its mark, its name, and what the step is doing. `children` adds what a failed
// step offers.
function StepRow({ id, status, detail, children }: { id: StepId; status: StepStatus; detail?: string; children?: ReactNode }) {
  return (
    <div className="row">
      <StepMark status={status} />
      <div className="stack grow">
        <span className="field-name">{STEP_COPY[id].name}</span>
        <span className="small">{detail ?? (status === "current" ? STEP_COPY[id].current : "Waiting")}</span>
        {children}
      </div>
    </div>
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
  const navigate = useNavigate();
  const photoInput = useRef<HTMLInputElement>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const shouldRestoreFocusRef = useRef(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  // A HEIC photo can't be shown until it has become a JPEG, so an empty photo box stands in for it instead of a broken image.
  const [unshownUrl, setUnshownUrl] = useState<string | null>(null);

  const [searchParams, setSearchParams] = useSearchParams();
  const editingLocation = searchParams.has("change-location");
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

  // A reload or a direct visit has nothing in memory to show.
  if (!photo) return <Navigate to="/" replace />;

  const found = steps.responsibleParty === "done" && result !== null;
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
    <main className="screen">
      <div className="top result-top">
        {/* Until there is an answer, Cancel lands on Home, which ends the report (user control and freedom, Nielsen 3).
            Once there is one, Retake photo opens the camera, as its label says, and a new photo starts a new report;
            if the user closes the camera without a photo, Result stays. Hidden while the description editor is open,
            which has its own Cancel. */}
        {found ? (
          <button type="button" className="back" onClick={() => photoInput.current?.click()}>
            <BackIcon />
            Retake photo
          </button>
        ) : (
          !editing && (
            <button type="button" className="back" onClick={() => navigate("/")}>
              Cancel
            </button>
          )
        )}
        <PhotoInput ref={photoInput} onPick={startReport} />
      </div>
      {/* The photo sits above the details, which scroll under its bottom edge, so it stays in view the whole time. */}
      {unshownUrl === photo.url ? (
        <div className="result-photo" role="img" aria-label="Your photo" />
      ) : (
        <img className="result-photo" src={photo.url} alt="Your photo" onError={() => setUnshownUrl(photo.url)} />
      )}
      <div className="scroll result-scroll">
        <div className="result-details">
          <h1 className="h-l">{found ? "Here is what FixFinder found" : "Working on your report"}</h1>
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
                  <a
                    className="source"
                    href="https://www.openstreetmap.org/copyright"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    © OpenStreetMap contributors
                    <ExternalIcon />
                  </a>
                </div>
              </div>
            )}
            {!found ? (
              <StepRow
                id="responsibleParty"
                status={steps.responsibleParty}
                detail={steps.responsibleParty === "failed" ? "Couldn't finish the lookup" : undefined}
              >
                {/* The first lookup failed, so there is no earlier answer to keep: a notice and Try again here, on the
                    same screen, instead of ending the report (Nielsen 9). Old .btn, like the description editor's
                    Cancel: src/ui's outline button has light text set for the dark design system, which would not
                    read on this screen's light card. */}
                {steps.responsibleParty === "failed" && (
                  <>
                    <p className="notice" role="alert">
                      FixFinder couldn't look up who is responsible. Try again.
                    </p>
                    <button type="button" className="btn small" onClick={tryLookupAgain}>
                      Try again
                    </button>
                  </>
                )}
              </StepRow>
            ) : (
              <div className="row">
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
                  {(recheck === "failed" || recheck === "outsideBerkeley") && (
                    <>
                      <p className="notice" role="alert">
                        {RECHECK_NOTICE[recheck]}
                      </p>
                      {recheck === "failed" && (
                        <button type="button" className="btn small" onClick={tryLookupAgain}>
                          Try again
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      {/* The bottom actions follow where the report stands. Old .btn classes, like the rest of this screen. */}
      {!editing && photoProblem && (
        // The next steps keep the photo: Try again reads it again, and Describe it yourself carries on with it. A photo
        // FixFinder couldn't make out leads with Retake photo, since reading the same photo again would not help.
        <div className="actions">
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
        </div>
      )}
      {/* The check: one plain line over Next, not a popup, so the user can still see and fix what it asks them to check. */}
      {!editing && readyForNext && (
        <div className="actions">
          <p className="small center">
            Check the description and location. Edit them if needed, then tap Next.
          </p>
          <button type="button" className="btn primary" onClick={next}>
            Next
          </button>
        </div>
      )}
      {!editing && found && (
        <div className="actions">
          {/* Off while the lookup runs again, so a report cannot be drafted for an answer that is about to change. */}
          <button type="button" className="btn primary" disabled={rechecking} onClick={() => navigate("/report")}>
            Looks right, draft the report
          </button>
          <button type="button" className="btn text" onClick={() => navigate("/")}>
            Done
          </button>
        </div>
      )}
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
