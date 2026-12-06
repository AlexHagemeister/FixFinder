import { useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { photoIdFromPath } from "../data/client.ts";
import type { RecordReportRequest } from "../data/types.ts";
import { testModeLine } from "../flow/email-report.ts";
import { buildDefaultReportText, useReportFlow } from "../flow/flow-context.ts";
import { portalTestModeLine } from "../flow/portal-handoff.ts";
import { useRabbleSession } from "../rabbles/RabbleSession.tsx";
import { reportAction } from "../signin/actions.ts";
import type { SentSnapshot } from "../signin/pending-sign-in.ts";
import { useSignIn, type SignInReturn } from "../signin/SignIn.tsx";
import type { HomeEntry } from "./Home.tsx";
import {
  BigMark, BodyText, Button, CheckBadge, Chip, Notice, Rows, Screen, SectionHead, Small, SummaryRow, TitleHead, useArrival,
} from "../ui/index.ts";

/** What Check the report hands Sent: the report's id, and the report text as it was sent. */
export interface SentEntry {
  reportId: string;
  reportText: string;
}

const PHOTO_URL = /^(\/|data:|blob:|https?:)/;

// Sent: confirms who received the report after the user confirms sending, says how it went (by email, or on the
// party's online portal), and saves it to My activity.
// - Signed in, Check the report already saved it, and this says so.
// - Signed out, Save to My activity opens the sign-in prompt (the only place on the way from photo to here that asks).
//   After Google the user lands back here, the report is saved, and this screen shows it from what was kept on the
//   phone, since the report in progress lived in memory.
// - When FixFinder can't reach its data, the report still went out, and this says it couldn't be saved to My activity.
export function Sent() {
  const { photo } = useReportFlow();
  const { checkingReturn, returned } = useSignIn();
  if (!photo) {
    // Back from Google: wait for the saved report, then show it. A reload or direct visit has nothing to show.
    if (checkingReturn) return null;
    if (returned?.record.sent) return <SentAfterSignIn returned={returned} snapshot={returned.record.sent} />;
    return <Navigate to="/" replace />;
  }
  return <SentNow />;
}

/**
 * The top of Sent: a big green check, then who received it. `fresh` when the user just sent it (Check the report opened
 * this screen): the check draws itself on, a big burst of sparks flies out of it, the sent cue plays, and what's under
 * it rises in (rule 9). Back from Google, or back on Sent again, it is simply there, so the send isn't celebrated twice.
 */
function SentHead({ snapshot, fresh }: { snapshot: SentSnapshot; fresh: boolean }) {
  return (
    <TitleHead alone mark={<BigMark tone="ok" fresh={fresh} />} title={`Sent to ${snapshot.responsibleParty}`}
      chip={snapshot.placeholder && <Chip tone="sample">Sample</Chip>}>
      <BodyText>
        {snapshot.viaForm ? "You submitted it on their online portal." : "It went by email, from your own address."}
      </BodyText>
      {snapshot.testMode && <Small>{snapshot.testMode}</Small>}
    </TitleHead>
  );
}

/**
 * The small green check by "Added to My activity". It draws itself on when the save lands while Sent shows (signed out,
 * after sign-in), and is simply there when the report was already saved as Sent opened (signed in).
 */
function SavedMark({ saved }: { saved: boolean }) {
  const arrived = useArrival();
  const fresh = arrived("saved", saved);
  return saved ? <CheckBadge fresh={fresh} /> : null;
}

/** Sent's Done: Home, where the report just saved rises in at the front of Your latest reports. */
function homeAfterSent(reportId: string | undefined): { state: HomeEntry } | undefined {
  return reportId ? { state: { justSent: reportId } } : undefined;
}

/**
 * The reports whose send Sent has already celebrated, by id. Coming back to Sent (back to Result, then forward) shows the
 * check simply there, so one send never plays its beat, sparks, and sent cue twice (rule 9).
 */
const celebrated = new Set<string>();

function SentNow() {
  const { photo, location, correctedLocation, description, result, rabbleReport, reportText } = useReportFlow();
  const { filedReports, findItem, live, refusal } = useRabbleSession();
  const { needed, guard } = useSignIn();
  const navigate = useNavigate();
  const entry = useLocation().state as SentEntry | null;
  // A report with no id from Check the report (opened another way) gets one here, made once.
  const [reportId] = useState(() => entry?.reportId ?? rabbleReport?.reportId ?? crypto.randomUUID());
  const [fresh] = useState(() => !celebrated.has(reportId));
  useEffect(() => {
    celebrated.add(reportId);
  }, [reportId]);

  if (!photo) return null;
  if (!result || !description) return <Navigate to="/result" replace />;

  const shownLocation = correctedLocation ?? location;
  const viaForm = result.channel.kind === "form";
  const usesRabblePhoto = Boolean(rabbleReport?.usesRabblePhoto);
  const rabble = rabbleReport ? findItem("Rabble", rabbleReport.rabbleId) : undefined;
  const rabblePhoto = usesRabblePhoto && typeof rabble === "object" && PHOTO_URL.test(rabble.thumb) ? rabble.thumb : undefined;
  const snapshot: SentSnapshot = {
    responsibleParty: result.responsibleParty,
    viaForm,
    placeholder: Boolean(result.placeholder),
    testMode: viaForm ? portalTestModeLine("sent") : testModeLine("sent", result.responsibleParty),
    description: description.text,
    location: shownLocation?.location ?? "Location name unavailable",
    rabble: Boolean(rabbleReport),
    ...(rabblePhoto ? { photoUrl: rabblePhoto } : {}),
  };
  const saved = filedReports.some((report) => report.id === reportId);
  // The Worker keeps it: offered to everyone, asked to sign in on tap.
  const canSave = live && needed && !saved;

  function save() {
    if (!photo || !result || !description) return;
    const text = entry?.reportText ?? reportText
      ?? buildDefaultReportText(description.text, shownLocation, { photoAttached: false });
    const action = reportAction({
      id: reportId,
      ...(rabbleReport ? { problemId: rabbleReport.rabbleId } : {}),
      description: description.text,
      location: snapshot.location,
      ...(!rabbleReport && shownLocation ? { locationDetail: shownLocation.detail } : {}),
      responsibleParty: result.responsibleParty,
      source: result.source,
      reportText: text,
      usesRabblePhoto,
    }, photo.file, rabblePhoto && photoIdFromPath(rabblePhoto));
    // `needed` is true here, so this always asks; the act is for a sign-in that ended while the screen was open.
    guard({ action, after: "/sent", sent: snapshot }, () => undefined);
  }

  const refusedSave = refusal?.route === "recordReport" ? refusal.message : null;
  const heading = saved
    ? (rabbleReport ? "Added to the rabble and My activity" : "Added to My activity")
    : canSave ? "Save to My activity"
    : live && !refusedSave ? "Saving to My activity"
    : "Not saved to My activity";
  return (
    <Screen label="Sent" actions={<Button onClick={() => navigate("/", homeAfterSent(saved ? reportId : undefined))}>Done</Button>}>
      <SentHead snapshot={snapshot} fresh={fresh} />
      <section aria-label={canSave ? "Save your report" : "Saved report"}>
        <SectionHead mark={<SavedMark saved={saved} />} title={heading} />
        {canSave && <Small>Keep it in My activity to follow what happens to it.</Small>}
        {live && !refusedSave && <Small>Saved reports show on the problem’s page, where anyone can see them, with your first name and last initial.</Small>}
        {!saved && !live && <Notice>FixFinder can’t reach its data right now, so it couldn’t save this report to My activity.</Notice>}
        <Rows>
          <SummaryRow
            photo={photo.url}
            alt={usesRabblePhoto ? "Photo from the rabble" : "Your photo"}
            title={description.text}
            meta={snapshot.location}
          />
        </Rows>
        {refusedSave && <Notice>{refusedSave}</Notice>}
        {canSave && <Button variant="outline" icon="plus" onClick={save}>Save to My activity</Button>}
      </section>
    </Screen>
  );
}

/** Sent after the Google round trip, from what was kept on the phone, while the report is saved. */
function SentAfterSignIn({ returned, snapshot }: { returned: SignInReturn; snapshot: SentSnapshot }) {
  const { refusal } = useRabbleSession();
  const navigate = useNavigate();
  const photoBlob = returned.record.action.photo;
  const [photoUrl, setPhotoUrl] = useState<string | undefined>(snapshot.photoUrl);
  useEffect(() => {
    if (!photoBlob) return;
    const url = URL.createObjectURL(photoBlob);
    setPhotoUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photoBlob]);

  const { status, record } = returned;
  // The report's id, as reportAction kept it across the round trip.
  const reportId = record.action.route === "recordReport" ? (record.action.body as RecordReportRequest).id : undefined;
  const heading = status === "done"
    ? (snapshot.rabble ? "Added to the rabble and My activity" : "Added to My activity")
    : status === "failed" || status === "signed-out" ? "Not saved to My activity" : "Saving to My activity";
  return (
    <Screen label="Sent" actions={<Button onClick={() => navigate("/", homeAfterSent(status === "done" ? reportId : undefined))}>Done</Button>}>
      <SentHead snapshot={snapshot} fresh={false} />
      <section aria-label="Saved report" aria-busy={status === "waiting" || status === "sending"}>
        <SectionHead mark={<SavedMark saved={status === "done"} />} title={<span role="status">{heading}</span>} />
        <Rows>
          <SummaryRow
            photo={photoUrl}
            alt={snapshot.photoUrl ? "Photo from the rabble" : "Your photo"}
            title={snapshot.description}
            meta={snapshot.location}
          />
        </Rows>
        {status === "signed-out" && <Notice>You aren’t signed in, so FixFinder didn’t save it.</Notice>}
        {status === "failed" && <Notice>{refusal?.message ?? "FixFinder couldn’t save it. Try again later."}</Notice>}
      </section>
    </Screen>
  );
}
