import { useEffect, useRef, useState, type FormEvent } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router";
import {
  MAX_DESCRIPTION_CHARS,
  normalizeDescription,
  useReportFlow,
  type PhotoProblem,
  type StepId,
  type StepStatus,
} from "../flow/flow-context.ts";
import { AlertIcon, CheckIcon } from "../icons.tsx";
import {
  ActionButton,
  BackButton,
  Button,
  ButtonPair,
  Chip,
  Display,
  ExternalLink,
  Field,
  Notice,
  PhotoOverlayButton,
  ReportPhoto,
  Screen,
  Small,
  StepList,
  TextInput,
  Title,
  TopBar,
  Value,
  afterMotion,
  playCue,
  useArrival,
  useMorph,
} from "../ui/index.ts";
import { FOUND_HOLD_MS } from "../flow/timing.ts";
import { PhotoInput } from "./PhotoInput.tsx";
import { ChangeLocation } from "./ChangeLocation.tsx";
import { LocationMapPreview } from "./LocationMapPreview.tsx";

// A field's name, with a chip when the value is sample output or was edited by the user.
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
// `name` labels the answer's field; `working` names the step while FixFinder is on it.
const STEP_COPY: Record<StepId, { name: string; working: string; current: string }> = {
  photo: { name: "Description", working: "Reading the photo", current: "Looking at what the photo shows" },
  location: { name: "Location", working: "Pinning down the location", current: "Getting your location" },
  responsibleParty: { name: "Responsible party", working: "Finding who is responsible", current: "Checking who maintains this location" },
};

// The photo whole, on its own, opened by tapping the photo on Result. Like Change location, it is a modal dialog behind
// a search param, so the back gesture closes it instead of leaving Result (Nielsen 3).
function PhotoViewer({ url, label, onClose }: { url: string; label: string; onClose: () => void }) {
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
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <img src={url} alt={`${label}, whole`} />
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

// Result: the one screen of the report flow after the photo. First it shows Working on your report: the photo and
// one step at a time, each with its mark, as FixFinder reads the photo, pins down the location, and finds who is
// responsible (VISION invariant 7). Once the lookup has an answer, or has failed, it shows the answer: the photo on
// top, then the description, location, and responsible party, which the user checks and can correct (invariant 8).
export function Result() {
  const {
    photo,
    steps,
    location,
    correctedLocation,
    rabbleReport,
    description,
    photoProblem,
    result,
    recheck,
    outsideBerkeley,
    startReport,
    retryPhoto,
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
  // The answer grows out of the steps (system image, Nielsen 1): the photo grows from its card on Working on your
  // report to full width, and the answer's sheet slides up, but only when the answer arrives while Result shows, not
  // when Result opens on it again. Neither waits: the answer is in place, and tappable, from its first frame. Before
  // that, the step that found it plays its beat (below).
  const photoRef = useMorph(photo?.url ?? "");
  const sheetRef = useRef<HTMLDivElement>(null);
  const arrival = useArrival();

  const [searchParams, setSearchParams] = useSearchParams();
  const editingLocation = searchParams.has("change-location");
  const viewingPhoto = searchParams.has("photo");
  const shownLocation = correctedLocation ?? location;
  const photoLabel = rabbleReport?.usesRabblePhoto ? "Photo from the rabble" : "Your photo";

  function retakePhoto(file: File) {
    startReport(file, rabbleReport && {
      ...rabbleReport,
      description: description?.text ?? rabbleReport.description,
      usesRabblePhoto: false,
    });
  }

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

  const found = steps.responsibleParty === "done" && result !== null;
  // When the answer arrives while Result shows, the steps stay up while Finding who is responsible settles: its mark
  // turns green, its check draws on, and the found cue (rule 9) plays at that moment. Only once that beat has played
  // (the StepList's onSettled, as the Joined chip holds the report sheet) does the answer open, so the user sees the
  // step work before the answer replaces it (Nielsen 1, VISION invariant 7). Not when Result opens on the answer again,
  // and not for a lookup again after an edit, which keeps the answer it had. A lookup from scratch at a new location
  // (Change location) finds again, so it plays again.
  // The answer then waits out FOUND_HOLD_MS too, from the moment the step turns green, so the user can read who it found.
  const foundNow = arrival("found", found);
  const [stepSettled, setStepSettled] = useState(false);
  const [heldLongEnough, setHeldLongEnough] = useState(false);
  if (!found && (stepSettled || heldLongEnough)) {
    setStepSettled(false);
    setHeldLongEnough(false);
  }
  // A hold of 0 (as in tests) waits only for the step.
  const holdingSteps = foundNow && !(stepSettled && (heldLongEnough || FOUND_HOLD_MS <= 0));
  useEffect(() => {
    if (!foundNow) return;
    playCue("found");
    if (FOUND_HOLD_MS <= 0) return;
    const hold = setTimeout(() => setHeldLongEnough(true), FOUND_HOLD_MS);
    return () => clearTimeout(hold);
  }, [foundNow]);

  // Until FixFinder has the description and the location, and the lookup has an answer or has failed, Result shows
  // what it is doing, one step at a time (VISION invariant 7, Nielsen 1). A photo it couldn't read stops here too.
  const working =
    steps.photo !== "done" ||
    !description ||
    steps.location !== "done" ||
    !shownLocation ||
    (steps.responsibleParty !== "done" && steps.responsibleParty !== "failed") ||
    (steps.responsibleParty === "done" && !result);
  const showSteps = working || holdingSteps;
  const answerArrived = arrival("answer", !showSteps);
  // When the answer opens, its row is brought into view, in case a long description or location pushed it down
  // (visibility of system status, Nielsen 1), once the photo and sheet have moved into place, so it measures where the
  // row lands. Optional call: test DOMs have no scrollIntoView.
  const answerShown = found && !showSteps;
  useEffect(() => {
    if (answerShown) afterMotion([photoRef.current, sheetRef.current], () => answerRowRef.current?.scrollIntoView?.({ block: "nearest" }));
  }, [answerShown, photoRef]);
  // Likewise a notice that the lookup again did not work, which sits under the answer.
  useEffect(() => {
    if (recheckProblem) recheckProblemRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [recheckProblem]);

  // A reload or a direct visit has nothing in memory to show.
  if (!photo) return <Navigate to="/" replace />;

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

  // The description editor, the same whether FixFinder is still working or has its answer. While it works, the user
  // can correct the description as soon as it is in, and the lookup uses the edit (VISION invariants 5 and 8).
  // `big` edits the headline in place on the answer; the step list on the working screen uses the normal size.
  const descriptionForm = (big: boolean) => (
    <form className="edit-description-form" onSubmit={onSave}>
      <TextInput
        id="edit-description"
        label="Description"
        big={big}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") cancelEditing();
        }}
        maxLength={MAX_DESCRIPTION_CHARS}
        enterKeyHint="done"
        autoFocus
      />
      <ButtonPair>
        <Button variant="outline" wide onClick={cancelEditing}>
          Cancel
        </Button>
        <Button variant="outline-accent" wide type="submit">
          Save
        </Button>
      </ButtonPair>
    </form>
  );

  if (showSteps) {
    const stepOrder = [steps.photo, steps.location, steps.responsibleParty];
    const at = stepOrder.findIndex((status) => status !== "done");
    return (
      <Screen
        label="Result"
        actions={
          photoProblem ? (
            // The next steps keep the photo: Try again reads it again, and Describe it yourself carries on with it. A
            // photo FixFinder couldn't make out leads with Retake photo, since reading the same photo again would not help.
            <>
              {photoProblem === "unclear" ? (
                <Button icon="camera" onClick={() => photoInput.current?.click()}>
                  Retake photo
                </Button>
              ) : (
                <Button icon="retry" onClick={retryPhoto}>
                  Try again
                </Button>
              )}
              <Button variant="text" onClick={() => navigate("/describe")}>
                Describe it yourself
              </Button>
            </>
          ) : undefined
        }
      >
        {/* Cancel lands on Home, which ends the report (user control and freedom, Nielsen 3). */}
        <TopBar end={!photoProblem && at >= 0 && <Small>Step {at + 1} of 3</Small>}>
          <BackButton arrow={false} onClick={() => navigate("/")}>
            Cancel
          </BackButton>
        </TopBar>
        {unshownUrl === photo.url ? (
          <div ref={photoRef} className="ui-detail-photo" role="img" aria-label={photoLabel} />
        ) : (
          <ReportPhoto ref={photoRef} src={photo.url} alt={photoLabel} scanning={!photoProblem && !rabbleReport} onError={() => setUnshownUrl(photo.url)} />
        )}
        <Title>Working on your report</Title>
        <StepList
          label="Steps"
          onSettled={holdingSteps ? () => setStepSettled(true) : undefined}
          steps={[
            {
              title: rabbleReport ? "Using the rabble’s description" : STEP_COPY.photo.working,
              status: steps.photo,
              // What FixFinder read, with Your edit once the user changed it, and Edit beside it (Nielsen 3, 6).
              detail:
                steps.photo === "done" && description
                  ? editing
                    ? descriptionForm(false)
                    : (
                        <span className="step-found">
                          <span>{description.text}</span>
                          {description.edited && (
                            <Chip tone="yours" icon="pencil">
                              Your edit
                            </Chip>
                          )}
                        </span>
                      )
                  : steps.photo === "failed" && photoProblem
                    ? PHOTO_PROBLEM_COPY[photoProblem].detail
                    : steps.photo === "current"
                      ? (rabbleReport ? "Preparing the photo" : STEP_COPY.photo.current)
                      : "Waiting",
              action:
                steps.photo === "done" && description && !editing ? (
                  <ActionButton ref={editButtonRef} aria-label="Edit description" onClick={startEditing}>
                    Edit
                  </ActionButton>
                ) : undefined,
            },
            {
              title: STEP_COPY.location.working,
              status: steps.location,
              detail:
                steps.location === "done" && shownLocation
                  ? (shownLocation.location ?? "Location name unavailable")
                  : steps.location === "current"
                    ? STEP_COPY.location.current
                    : "Waiting",
            },
            {
              title: STEP_COPY.responsibleParty.working,
              status: steps.responsibleParty,
              detail:
                found
                  ? (
                      // A stand-in's answer says so wherever it shows, here too (rule 6).
                      <span className="step-found">
                        <span>{result.responsibleParty}</span>
                        {result.placeholder && <Chip tone="sample">Sample</Chip>}
                      </span>
                    )
                  : steps.responsibleParty === "current"
                    ? STEP_COPY.responsibleParty.current
                    : "Waiting",
            },
          ]}
        />
        {photoProblem && <Notice>{PHOTO_PROBLEM_COPY[photoProblem].notice}</Notice>}
        <PhotoInput ref={photoInput} onPick={retakePhoto} />
      </Screen>
    );
  }

  // The answer, laid out like the prototype: the photo big on top, and a sheet over its lower edge with what FixFinder
  // found. The description is the sheet's headline, since it is what the user checks first (Nielsen 8).
  return (
    <Screen
      label="Result"
      actions={
        !editing && found ? (
          <>
            {/* Off while the lookup runs again, so a report cannot be drafted for an answer that is about to change. */}
            <Button disabled={rechecking} iconAfter="arrow" onClick={() => navigate("/report")}>
              Draft the report
            </Button>
            <Button variant="text" onClick={() => navigate("/")}>
              Done for now
            </Button>
          </>
        ) : undefined
      }
    >
      {/* The photo fills its box; tapping it opens it whole, so nothing cropped out is lost. Retake photo opens the
          camera, and a new photo starts a new report; if the user closes the camera without a photo, Result stays.
          Without an answer (the lookup failed) the photo carries Cancel instead, which goes back to Home and ends the
          report (Nielsen 3). Both step aside while the description editor, with its own Cancel, is open. */}
      <div ref={photoRef} className="ui-bleed result-hero">
        {unshownUrl === photo.url ? (
          <div className="result-hero-photo" role="img" aria-label={photoLabel} />
        ) : (
          <>
            <img className="result-hero-photo" src={photo.url} alt={photoLabel} onError={() => setUnshownUrl(photo.url)} />
            <button type="button" className="result-photo-open" aria-label="Show the whole photo" onClick={openPhotoViewer} />
          </>
        )}
        {!editing && (
          <span className="result-hero-float">
            {found ? (
              <PhotoOverlayButton icon="camera" onClick={() => photoInput.current?.click()}>
                Retake photo
              </PhotoOverlayButton>
            ) : (
              <PhotoOverlayButton icon="x" onClick={() => navigate("/")}>
                Cancel
              </PhotoOverlayButton>
            )}
          </span>
        )}
        <PhotoInput ref={photoInput} onPick={retakePhoto} />
      </div>
      <div ref={sheetRef} className={answerArrived ? "ui-bleed result-sheet is-arriving" : "ui-bleed result-sheet"}>
        <div className="result-grab" />
        <p className="result-kicker">{rabbleReport ? "Check the problem from the rabble" : "Here is what FixFinder found"}</p>
        {description &&
          (editing ? (
            <div className="result-desc">{descriptionForm(true)}</div>
          ) : (
            <div className="result-desc" role="group" aria-label="Description">
              <div className="result-desc-row">
                <Display>{description.text}</Display>
                <ActionButton ref={editButtonRef} icon="pencil" aria-label="Edit description" onClick={startEditing}>
                  Edit
                </ActionButton>
              </div>
              {/* "Your edit" marks a description the user changed here. */}
              {description.edited && (
                <Chip tone="yours" icon="pencil">
                  Your edit
                </Chip>
              )}
            </div>
          ))}
        {shownLocation && (
          <Field
            label="Location"
            icon="pin"
            chip={
              correctedLocation && (
                <Chip tone="yours" icon="pin">
                  Your pick
                </Chip>
              )
            }
            action={
              <ActionButton aria-label="Change location" aria-describedby="result-location" onClick={openLocationPicker}>
                Change
              </ActionButton>
            }
          >
            <Value id="result-location">{shownLocation.location ?? "Location name unavailable"}</Value>
            {rabbleReport && !correctedLocation && <Small>Location from the rabble</Small>}
            {!shownLocation.location && (
              <Small>
                {correctedLocation
                  ? "FixFinder saved the pin you chose."
                  : "FixFinder couldn't put this location into words. It still uses where your phone was to find who is responsible."}
              </Small>
            )}
            <LocationMapPreview location={shownLocation} onChange={openLocationPicker} />
          </Field>
        )}
        <div ref={answerRowRef}>
          <Field
            label="Responsible party"
            icon="building"
            chip={found && !rechecking && result.placeholder && <Chip tone="sample">Sample</Chip>}
          >
            {!found ? (
              // The first lookup failed, so there is no earlier answer to keep: a notice here, on the same screen,
              // instead of ending the report (Nielsen 9). Outside Berkeley says so plainly, not a guess, and has no Try
              // again, since looking again would give the same answer.
              <div className="result-party-problem">
                <span className="result-party-status">
                  <StepMark status="failed" />
                  <Value>{outsideBerkeley ? "Outside Berkeley" : "Couldn't finish the lookup"}</Value>
                </span>
                <Notice>
                  {outsideBerkeley
                    ? "FixFinder covers Berkeley only for now, and this location is outside Berkeley. If the problem is in Berkeley, tap Change location."
                    : "FixFinder couldn't look up who is responsible. Try again."}
                </Notice>
                {!outsideBerkeley && (
                  <Button variant="outline" icon="retry" onClick={tryLookupAgain}>
                    Try again
                  </Button>
                )}
              </div>
            ) : (
              <>
                {/* While the lookup runs again for an edited description, it spins like the first lookup, and the old
                    answer is not shown as the answer. */}
                <span className="result-party-status" aria-live="polite">
                  {rechecking && <StepMark status="current" />}
                  <Value>{rechecking ? "Checking again with your edit" : result.responsibleParty}</Value>
                </span>
                {!rechecking && result.generalRoute && (
                  <Small>
                    General route, not a specific match: FixFinder couldn't tell who is responsible
                    {result.emergency ? "." : ", so this goes to the City's general 311 form."}
                  </Small>
                )}
                {/* An emergency says so here, with the number to call, not first on Check the report (Nielsen 1).
                    Emergency channels are phone lines, so the number is a tap to call. */}
                {!rechecking && result.emergency && (
                  <Small>
                    <strong>FixFinder read this as an emergency.</strong> Call{" "}
                    <a href={`tel:${result.channel.value.replace(/[^\d+]/g, "")}`}>{result.channel.value}</a>.
                  </Small>
                )}
                {!rechecking && <ExternalLink href={result.source.url}>Source: {result.source.name}</ExternalLink>}
                {/* A lookup again that did not give a new answer: the earlier answer stays above, with the notice and
                    Try again under it (Nielsen 9). */}
                {recheckProblem && (
                  <div className="result-party-problem" ref={recheckProblemRef}>
                    <Notice>{RECHECK_NOTICE[recheckProblem]}</Notice>
                    {recheckProblem === "failed" && (
                      <Button variant="outline" icon="retry" onClick={tryLookupAgain}>
                        Try again
                      </Button>
                    )}
                  </div>
                )}
              </>
            )}
          </Field>
        </div>
      </div>
      {viewingPhoto && <PhotoViewer url={photo.url} label={photoLabel} onClose={() => navigate(-1)} />}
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
    </Screen>
  );
}
