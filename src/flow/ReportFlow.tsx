import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router";
import { phoneWillNotAskAgain } from "../location/permission.ts";
import { findLocation, type FoundLocation } from "../location/location-detail.ts";
import { getPosition, PositionError, type Position } from "../location/position.ts";
import { describePhoto } from "../lookup/describe-photo.ts";
import { draftReport, takesDraft } from "../lookup/draft-report.ts";
import { readablePhoto } from "../lookup/readable-photo.ts";
import { lookup, type LookupResponse, type OutsideBerkeley } from "../lookup/lookup.ts";
import {
  FlowContext,
  normalizeDescription,
  type FlowState,
  type FlowValue,
  type PhotoDescription,
  type PhotoProblem,
  type RabbleReport,
  type StepId,
  type StepStatus,
} from "./flow-context.ts";
import { playCue } from "../ui/chime.ts";
import { NOTICES } from "./notices.ts";
import { reloadPage } from "./reload.ts";
import { clearPhoto, loadPhoto, SAVED_PHOTO_MAX_AGE_MS, savePhoto } from "./saved-photo.ts";
import { STEP_MIN_MS } from "./timing.ts";

// A denial never reaches this: it opens the Location needed screen instead of a notice on Home.
function positionNotice(error: unknown): string {
  if (error instanceof PositionError && error.reason === "unsupported") return NOTICES.locationUnsupported;
  return NOTICES.locationFailed;
}

/** How the ask for location ended. `answeredInMs` times the ask alone, without the step's pacing pause. */
type PositionOutcome = { position: Position } | { error: unknown; answeredInMs: number };

const ALL_WAITING: Record<StepId, StepStatus> = { photo: "waiting", location: "waiting", responsibleParty: "waiting" };
const AT_LOCATION: Record<StepId, StepStatus> = { photo: "done", location: "current", responsibleParty: "waiting" };
const EMPTY: FlowState = {
  photo: null,
  steps: ALL_WAITING,
  location: null,
  description: null,
  reportText: null,
  photoProblem: null,
  result: null,
  notice: null,
  locationNeeded: null,
};

/** Where a run starts: a new report reads the photo, and a report picked back up already has its description. */
type RunStart = { from: "photo"; rabbleReport?: RabbleReport } | { from: "location"; description: PhotoDescription };

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// Holds the report in progress for the Result, Location needed, and Describe it yourself screens, and runs its steps.
// It is the root route's element, so every screen (and every test that renders `routes`) sits inside it.
export function ReportFlow() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [state, setState] = useState<FlowState>(EMPTY);
  // Each run gets a number. A run that is no longer the latest (cancelled or replaced) stops quietly.
  const runRef = useRef(0);
  // Each lookup gets a number too: the first one, an edit after it, and Try again. A newer one supersedes an older one still on
  // its way, and a new run or leaving Result ends it.
  const lookupRef = useRef(0);
  // The description as Result shows it now. A denial during the location step saves this one, so an edit made while
  // the location step ran is not lost across Ask again.
  const descriptionRef = useRef<PhotoDescription | null>(null);
  const photoUrlRef = useRef<string | null>(null);
  // True while Ask again is saving the photo before its reload, so a second tap does nothing.
  const askingRef = useRef(false);
  // App start reads the saved photo once. The ref keeps StrictMode's second effect run from reading it again.
  const restoreStartedRef = useRef(false);
  // Where app start is taking the user: undefined while it reads the saved photo, a path while it navigates there,
  // and null once it is done. Screens wait for it, so Result and Location needed do not send the user Home
  // before the photo is back in memory.
  const [restoreTarget, setRestoreTarget] = useState<string | null | undefined>(undefined);
  const restoring = restoreTarget === undefined || (restoreTarget !== null && pathname !== restoreTarget);

  const releasePhoto = useCallback(() => {
    if (photoUrlRef.current) {
      URL.revokeObjectURL(photoUrlRef.current);
      photoUrlRef.current = null;
    }
  }, []);

  // Landing on Home ends any report in progress, however the user got there: Cancel, Not now, Retake photo, Done, the
  // back gesture, or a run that stopped early. A stopped run's notice stays so Home can show it. The saved photo goes
  // too. While app start is still restoring, Home is not a landing: the saved photo may be on its way back.
  useEffect(() => {
    if (pathname !== "/" || restoring) return;
    runRef.current += 1;
    lookupRef.current += 1;
    askingRef.current = false;
    releasePhoto();
    void clearPhoto();
    setState((current) => ({ ...EMPTY, notice: current.notice }));
  }, [pathname, restoring, releasePhoto]);

  // Leaving Home for another tab clears a stopped run's notice. Home re-mounts on every tab switch, so a kept notice
  // would come back on the return and be announced again as if something had just failed (Nielsen 1).
  useEffect(() => {
    if (pathname !== "/reports" && pathname !== "/settings") return;
    setState((current) => (current.notice ? { ...current, notice: null } : current));
  }, [pathname]);

  // Once app start reaches the screen it was heading for, it is done.
  useEffect(() => {
    if (restoreTarget && pathname === restoreTarget) setRestoreTarget(null);
  }, [restoreTarget, pathname]);

  const holdPhoto = useCallback(
    (file: File) => {
      releasePhoto();
      const url = URL.createObjectURL(file);
      photoUrlRef.current = url;
      return { file, url };
    },
    [releasePhoto],
  );

  // Runs the first two steps for `file`, reading the photo and pinning down the location. The lookup starts on its own
  // once both are done (see below). A new report starts at the photo step. Ask again starts at the location step, so the photo step stays
  // done, its description is kept, and the same photo goes to the lookup.
  const runSteps = useCallback(
    (taken: File, start: RunStart) => {
      let file = taken;
      const run = ++runRef.current;
      lookupRef.current += 1;
      const isLatest = () => runRef.current === run;
      // A run that stops plays the fail cue as it records why (rule 9): here, where it happens, and never where the
      // notice shows, so Home showing it again (a tab switch, a reload) stays quiet.
      const stop = (notice: string) => {
        if (!isLatest()) return;
        playCue("fail");
        setState((current) => ({ ...current, notice }));
        navigate("/", { replace: true });
      };

      void (async () => {
        let description: PhotoDescription;
        if (start.from === "photo") {
          // Step 1: reading the photo. Some phones leave the file's kind blank, so only a known non-photo stops here.
          if (file.type && !file.type.startsWith("image/")) return stop(NOTICES.notAPhoto);
          // A HEIC photo this browser cannot show becomes a JPEG, and the report carries on with that one.
          const readable = await readablePhoto(file);
          if (!isLatest()) return;
          if (readable !== file) {
            file = readable;
            // Held outside the updater: holdPhoto revokes the previous URL, and an updater can run twice.
            const held = holdPhoto(readable);
            setState((current) => ({ ...current, photo: held }));
          }
          // A rabble report uses the rabble's description and reads no photo, so it doesn't wait as if it did (Nielsen 1).
          const [reading] = start.rabbleReport
            ? [{ outcome: "described" as const, description: start.rabbleReport.description, sample: false }]
            : await Promise.all([describePhoto(file), pause(STEP_MIN_MS)]);
          if (!isLatest()) return;
          if (reading.outcome !== "described") {
            // The run stops on Result, which says what went wrong and offers next steps with the same photo.
            const photoProblem: PhotoProblem = reading.outcome;
            playCue("fail");
            setState((current) => ({ ...current, photoProblem, steps: { ...current.steps, photo: "failed" } }));
            return;
          }
          description = { text: reading.description, sample: reading.sample };
          descriptionRef.current = description;
          setState((current) => ({
            ...current,
            description,
            steps: { ...current.steps, photo: "done", location: start.rabbleReport ? "done" : "current" },
          }));
          if (start.rabbleReport) return;
        } else {
          description = start.description;
          descriptionRef.current = description;
        }

        // Step 2: pinning down the location. A failure also waits out the step's pause, so after Ask again Result
        // shows "Getting your location" before a second denial leads back.
        const askedAt = Date.now();
        const [outcome] = await Promise.all([
          getPosition().then(
            (position): PositionOutcome => ({ position }),
            (error: unknown): PositionOutcome => ({ error, answeredInMs: Date.now() - askedAt }),
          ),
          pause(STEP_MIN_MS),
        ]);
        if (!isLatest()) return;
        if ("error" in outcome) {
          if (!(outcome.error instanceof PositionError && outcome.error.reason === "denied")) {
            return stop(positionNotice(outcome.error));
          }
          // Denied: FixFinder stops here and does not look anything up. The photo stays in memory for Ask again, and
          // is saved on the phone too, in case the phone closes FixFinder while the user is in the Settings app.
          const phoneWillNotAsk = await phoneWillNotAskAgain(outcome.answeredInMs);
          if (!isLatest()) return;
          // The description as Result shows it now, with any edit the user made while the location step ran.
          void savePhoto(file, { phoneWillNotAsk, resumeAtLocation: false, description: descriptionRef.current ?? description });
          // The run stops here like stop()'s, so it plays the fail cue once, where the denial is recorded (rule 9), and
          // never when Location needed shows again. Ask again denied again is a new action, so it plays again.
          playCue("fail");
          // A denial that answers Ask again says so on screen, so the tap visibly did something (Nielsen 1).
          const stillOff = start.from === "location";
          setState((current) => ({ ...current, locationNeeded: { phoneWillNotAsk, stillOff } }));
          // Replace, so the back gesture from Location needed goes to Home.
          navigate("/location-needed", { replace: true });
          return;
        }
        const { position } = outcome;
        // Puts the position into words. This never fails: without a name, the report carries on with the exact position.
        const found = await findLocation(position);
        if (!isLatest()) return;
        // The denial is behind us now. Clearing it here, not in Ask again, keeps Location needed from sending the
        // user Home while the navigation to Result is still on its way.
        setState((current) => ({
          ...current,
          location: found,
          locationNeeded: null,
          steps: { ...current.steps, location: "done" },
        }));
        // The report no longer needs a saved photo: Result holds it in memory, and a reload there goes Home.
        void clearPhoto();
      })();
    },
    [navigate, holdPhoto],
  );

  const startReport = useCallback(
    (file: File, rabbleReport?: RabbleReport) => {
      askingRef.current = false;
      setState({
        photo: holdPhoto(file),
        steps: { ...ALL_WAITING, photo: "current", location: rabbleReport ? "done" : "waiting" },
        location: rabbleReport?.location ?? null,
        correctedLocation: pathname === "/result" && rabbleReport ? state.correctedLocation : undefined,
        rabbleReport,
        description: null,
        reportText: null,
        photoProblem: null,
        result: null,
        notice: null,
        locationNeeded: null,
      });
      // Retake photo on Result replaces it, so the back gesture goes Home and not to the earlier report.
      navigate("/result", { replace: pathname === "/result" });
      runSteps(file, { from: "photo", rabbleReport });
    },
    [navigate, pathname, holdPhoto, runSteps, state.correctedLocation],
  );

  // App start: if a photo was saved for a report on the Location needed screen, and it is fresh, pick that report
  // back up. After Ask again's reload, it runs the location step. After the app was closed and opened again, it goes
  // back to Location needed with the photo. A stale record is removed and the app starts on Home as usual.
  useEffect(() => {
    if (restoreStartedRef.current) return;
    restoreStartedRef.current = true;
    void (async () => {
      const saved = await loadPhoto();
      if (!saved || Date.now() - saved.savedAt > SAVED_PHOTO_MAX_AGE_MS) {
        if (saved) void clearPhoto();
        setRestoreTarget(null);
        return;
      }
      const { photo: file, phoneWillNotAsk, resumeAtLocation, description } = saved;
      // Location needed stays set until the location step works, so that screen never sends the user Home on the way.
      setState({
        photo: holdPhoto(file),
        steps: AT_LOCATION,
        location: null,
        description,
        reportText: null,
        photoProblem: null,
        result: null,
        notice: null,
        locationNeeded: { phoneWillNotAsk, stillOff: false },
      });
      if (resumeAtLocation) {
        // The resume is used up. If the page loads again before the step ends, it opens Location needed instead.
        void savePhoto(file, { phoneWillNotAsk, resumeAtLocation: false, description });
        setRestoreTarget("/result");
        // Replace, so the back gesture from Result goes to Home and not to the Location needed screen.
        navigate("/result", { replace: true });
        runSteps(file, { from: "location", description });
      } else {
        setRestoreTarget("/location-needed");
        navigate("/location-needed", { replace: true });
      }
    })();
  }, [navigate, holdPhoto, runSteps]);

  const photo = state.photo;
  const description = state.description;
  const phoneWillNotAsk = state.locationNeeded?.phoneWillNotAsk ?? false;
  const askAgain = useCallback(() => {
    if (!photo || !description || askingRef.current) return;
    askingRef.current = true;
    void (async () => {
      // Safari keeps a denial for the life of the page, so the ask happens after a reload. The saved photo carries
      // the report across it, and app start runs the location step.
      if (await savePhoto(photo.file, { phoneWillNotAsk, resumeAtLocation: true, description })) {
        reloadPage();
        return;
      }
      // The photo could not be saved, so the report carries on in memory, on this page.
      askingRef.current = false;
      setState((current) => ({ ...current, steps: AT_LOCATION, location: null, result: null }));
      // Replace, so the back gesture from Result goes to Home and not to the Location needed screen.
      navigate("/result", { replace: true });
      runSteps(photo.file, { from: "location", description });
    })();
  }, [photo, description, phoneWillNotAsk, navigate, runSteps]);


  const retryPhoto = useCallback(() => {
    if (!photo) return;
    setState((current) => ({
      ...current,
      photoProblem: null,
      steps: { ...ALL_WAITING, photo: "current", location: current.rabbleReport ? "done" : "waiting" },
    }));
    runSteps(photo.file, { from: "photo", rabbleReport: state.rabbleReport });
  }, [photo, runSteps, state.rabbleReport]);

  const describeItYourself = useCallback(
    (text: string) => {
      if (!photo) return;
      const own: PhotoDescription = { text, sample: false, byUser: true };
      setState((current) => ({ ...current, description: own, photoProblem: null, steps: AT_LOCATION }));
      // Replace, so the back gesture from Result goes to Home and not back to Describe it yourself.
      navigate("/result", { replace: true });
      runSteps(photo.file, { from: "location", description: own });
    },
    [photo, navigate, runSteps],
  );

  // Finds who is responsible, with the same photo, `text`, and `place`. The first lookup fills the Responsible party
  // row: it spins, then shows the answer, or a failed mark with a notice and Try again on Result (Nielsen 9). Once there
  // is an answer, a lookup again keeps it until a new one comes, and keeps it for good if the lookup fails or lands
  // outside Berkeley, with a notice and Try again.
  // `fresh` drops the answer there is, for a lookup at a new location: an answer for another place is not one to keep.
  const lookUp = useCallback(
    (text: string, place: FoundLocation, fresh = false) => {
      if (!photo) return;
      const attempt = ++lookupRef.current;
      const isLatest = () => lookupRef.current === attempt;
      // Whether there is an answer to keep decides how the row shows this lookup.
      const again = !fresh && state.result !== null;
      setState((current) =>
        again
          ? { ...current, recheck: "running" }
          : {
              ...current,
              result: null,
              recheck: undefined,
              outsideBerkeley: undefined,
              steps: { ...current.steps, responsibleParty: "current" },
            },
      );
      void (async () => {
        let answer: LookupResponse | OutsideBerkeley;
        try {
          [answer] = await Promise.all([
            lookup({ photo: photo.file, description: text, location: place.detail }),
            again ? undefined : pause(STEP_MIN_MS),
          ]);
        } catch {
          if (!isLatest()) return;
          // A first lookup that fails stops the report, so it plays the fail cue. A lookup again keeps its earlier
          // answer, so it stays quiet, as does outside Berkeley (below), which is a limit of FixFinder, not a failure.
          if (!again) playCue("fail");
          setState((current) =>
            again
              ? { ...current, recheck: "failed" }
              : { ...current, steps: { ...current.steps, responsibleParty: "failed" } },
          );
          return;
        }
        if (!isLatest()) return;
        if ("outsideBerkeley" in answer) {
          if (again) {
            setState((current) => ({ ...current, recheck: "outsideBerkeley" }));
            return;
          }
          // Outside Berkeley with no answer yet: the Responsible party row says so plainly, not a guess. The check runs
          // before any model call.
          setState((current) => ({ ...current, outsideBerkeley: true, steps: { ...current.steps, responsibleParty: "failed" } }));
          return;
        }
        const result = answer;
        setState((current) => ({
          ...current,
          result,
          recheck: undefined,
          steps: { ...current.steps, responsibleParty: "done" },
        }));
      })();
    },
    [photo, state.result],
  );

  // The place the report uses now: Change location's pick, if the user made one, or the one the location step found.
  const place = state.correctedLocation ?? state.location;

  // Once the description and location are in, the lookup starts on its own, with them as Result shows them. The user
  // checks the answer, not a gate before it: an edit afterwards looks the party up again (Nielsen 3 and 9), and nothing
  // goes out until they tap Draft the report (invariant 5).
  const lookupReady =
    state.steps.photo === "done" && state.steps.location === "done" && state.steps.responsibleParty === "waiting";
  useEffect(() => {
    if (lookupReady && description && place) lookUp(description.text, place);
  }, [lookupReady, description, place, lookUp]);

  // Before the lookup starts, an edit only changes what it will use. After, an edit can still change who is
  // responsible, so the lookup runs again with it: the user can fix FixFinder's misreading at any point (Nielsen 3 and 9).
  const editDescription = useCallback(
    (text: string) => {
      const trimmed = normalizeDescription(text);
      if (!trimmed || !description || description.text === trimmed) return;
      const edited: PhotoDescription = { ...description, text: trimmed, sample: false, edited: true };
      descriptionRef.current = edited;
      setState((current) => ({ ...current, description: edited }));
      if (place && state.steps.responsibleParty !== "waiting") lookUp(trimmed, place);
    },
    [description, place, state.steps.responsibleParty, lookUp],
  );

  // A pick on Change location before the lookup starts only changes where it will look. After, the party is looked up
  // again at the new place, from scratch, since who is responsible depends on where the problem is (Nielsen 3).
  const setCorrectedLocation = useCallback(
    (location: FoundLocation) => {
      setState((current) => ({ ...current, correctedLocation: location }));
      if (description && state.steps.responsibleParty !== "waiting") lookUp(description.text, location, true);
    },
    [description, state.steps.responsibleParty, lookUp],
  );

  const tryLookupAgain = useCallback(() => {
    if (description && place) lookUp(description.text, place);
  }, [description, place, lookUp]);

  // Once there is an answer, FixFinder's AI writes the report text from what Result shows (issue #150), so it is
  // usually ready by the time the user taps Draft the report. Only reports that go out as written text get a draft.
  // A new answer, an edited description, or a new location writes it again; while a lookup again runs it waits for the
  // answer that run brings. A draft that comes back after a newer one started is dropped, and text the user has edited
  // always wins over a draft (resolveReportText).
  const draftRef = useRef<string | null>(null);
  const placeName = place?.location ?? null;
  const draftKey = state.draft?.key;
  useEffect(() => {
    const result = state.result;
    if (!result || !description || !photo || !takesDraft(result.channel.kind, result.emergency)) {
      if (draftKey !== undefined) {
        draftRef.current = null;
        setState((current) => ({ ...current, draft: undefined }));
      }
      return;
    }
    if (state.recheck === "running") return;
    const key = JSON.stringify([description.text, placeName, result.responsibleParty, result.channel.id]);
    if (draftKey === key) return;
    draftRef.current = key;
    setState((current) => ({ ...current, draft: { status: "writing", key } }));
    const channel = result.channel.kind;
    void draftReport({
      photo: photo.file,
      description: description.text,
      location: placeName,
      responsibleParty: result.responsibleParty,
      channel,
    })
      .then((draft) => {
        if (draftRef.current !== key) return;
        setState((current) => ({
          ...current,
          draft: draft ? { status: "done", key, reportText: draft.reportText, sample: draft.sample } : { status: "failed", key },
        }));
      });
  }, [state.result, state.recheck, description, photo, placeName, draftKey]);

  const setReportText = useCallback((text: string) => {
    setState((current) => ({ ...current, reportText: text }));
  }, []);

  const value = useMemo<FlowValue>(
    () => ({
      ...state,
      startReport,
      askAgain,
      retryPhoto,
      describeItYourself,
      editDescription,
      tryLookupAgain,
      setCorrectedLocation,
      setReportText,
    }),
    [
      state,
      startReport,
      askAgain,
      retryPhoto,
      describeItYourself,
      editDescription,
      tryLookupAgain,
      setCorrectedLocation,
      setReportText,
    ],
  );

  return (
    <FlowContext value={value}>
      {/* Blank for the moment app start takes to look for a saved photo. */}
      {restoring ? null : <Outlet />}
    </FlowContext>
  );
}
