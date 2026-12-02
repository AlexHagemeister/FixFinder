import { useEffect, useRef, useState, type FormEvent } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router";
import { MAX_DESCRIPTION_CHARS, normalizeDescription, useReportFlow } from "../flow/flow-context.ts";
import { BackIcon, BuildingIcon, ExternalIcon, PinIcon, TagIcon } from "../icons.tsx";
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

// What Result says when a lookup again after an edit does not give a new answer. The previous answer stays (Nielsen 9).
const RECHECK_NOTICE = {
  failed: "FixFinder couldn't update who is responsible for your edit. This is still its earlier answer.",
  outsideBerkeley: "FixFinder covers Berkeley only for now, and this location is outside Berkeley. This is still its earlier answer.",
} as const;

// Result: shows what FixFinder found, with the photo, the description, the location, the responsible party, and its source.
export function Result() {
  const {
    photo,
    location,
    correctedLocation,
    description,
    result,
    lookupLocation,
    recheck,
    startReport,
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
  // A photo with no result is Retake photo starting a new report, on its way to Working. Sending the user Home here
  // would end that report, so the screen stays blank for the moment it takes.
  if (!result || !description) return null;

  const currentDescription = description;

  function startEditing() {
    setDraft(currentDescription.text);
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
      <div className="scroll result-scroll">
        <div className="top">
          {/* Retake photo opens the camera, as its label says, and a new photo starts a new report. If the user closes
              the camera without a photo, Result stays. */}
          <button type="button" className="back" onClick={() => photoInput.current?.click()}>
            <BackIcon />
            Retake photo
          </button>
          <PhotoInput ref={photoInput} onPick={startReport} />
        </div>
        <img className="result-photo" src={photo.url} alt="Your photo" />
        <div className="result-details">
          <h1 className="h-l">Here is what FixFinder found</h1>
          <div className="card rows">
            {editing ? (
              <div className="row">
                <TagIcon />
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
                <TagIcon />
                <span className="stack grow">
                  {/* A Sample chip marks stand-in output; "Your edit" marks a description the user changed here. */}
                  <FieldName name="Description" sample={currentDescription.sample} edited={currentDescription.edited} />
                  <span className="value">{currentDescription.text}</span>
                </span>
                <span className="row-action">Edit</span>
              </button>
            )}
            {shownLocation && (
              <div className="row">
                <PinIcon />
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
            <div className="row">
              <BuildingIcon />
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
                    {/* Old .btn, like the description editor's Cancel above: src/ui's outline button has light text set
                        for the dark design system, which would not read on this screen's light card. */}
                    {recheck === "failed" && (
                      <button type="button" className="btn small" onClick={tryLookupAgain}>
                        Try again
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
      {!editing && (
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
          onConfirm={(found) => {
            setCorrectedLocation(found);
            navigate(-1);
          }}
        />
      )}
    </main>
  );
}
