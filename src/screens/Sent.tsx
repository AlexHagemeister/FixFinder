import { useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { photoIdFromPath } from "../data/client.ts";
import { testModeLine } from "../flow/email-report.ts";
import { buildDefaultReportText, useReportFlow } from "../flow/flow-context.ts";
import { portalTestModeLine } from "../flow/portal-handoff.ts";
import { useRabbleSession } from "../rabbles/RabbleSession.tsx";
import { reportAction } from "../signin/actions.ts";
import type { SentSnapshot } from "../signin/pending-sign-in.ts";
import { useSignIn, type SignInReturn } from "../signin/SignIn.tsx";
import { BodyText, Button, Chip, Notice, Rows, Screen, SectionHead, Small, SummaryRow, TitleHead } from "../ui/index.ts";

/** What Check the report hands Sent: the report's id, and the report text as it was sent. */
export interface SentEntry {
  reportId: string;
  reportText: string;
}

const PHOTO_URL = /^(\/|data:|blob:|https?:)/;

// Sent: confirms who received the report after the user confirms sending, says how it went (by email, or on the
// party's online portal), and saves it to My reports.
// - Signed in, Check the report already saved it, and this says so.
// - Signed out, Save to My reports opens the sign-in prompt (the only place on the way from photo to here that asks).
//   After Google the user lands back here, the report is saved, and this screen shows it from what was kept on the
//   phone, since the report in progress lived in memory.
// - With no Worker (the samples), a rabble report is kept for the session, and anything else shows a preview of what
//   saving would keep, marked Sample.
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

function SentHead({ snapshot }: { snapshot: SentSnapshot }) {
  return (
    <TitleHead alone title={`Sent to ${snapshot.responsibleParty}`} chip={snapshot.placeholder && <Chip tone="sample">Sample</Chip>}>
      <BodyText>
        {snapshot.viaForm ? "You submitted it on their online portal." : "It went by email, from your own address."}
      </BodyText>
      {snapshot.testMode && <Small>{snapshot.testMode}</Small>}
    </TitleHead>
  );
}

function SentNow() {
  const { photo, location, correctedLocation, description, result, rabbleReport, reportText } = useReportFlow();
  const { filedReports, findItem, live, refusal } = useRabbleSession();
  const { needed, guard } = useSignIn();
  const navigate = useNavigate();
  const entry = useLocation().state as SentEntry | null;
  // A report with no id from Check the report (opened another way) gets one here, made once.
  const [reportId] = useState(() => entry?.reportId ?? rabbleReport?.reportId ?? crypto.randomUUID());

  if (!photo) return null;
  if (!result || !description) return <Navigate to="/result" replace />;

  const shownLocation = correctedLocation ?? location;
  const viaForm = result.channel.kind === "form";
  const usesRabblePhoto = Boolean(rabbleReport?.usesRabblePhoto);
  const rabble = rabbleReport ? findItem("Rabble", rabbleReport.rabbleId) : undefined;
  const rabblePhoto = usesRabblePhoto && rabble && rabble !== "loading" && PHOTO_URL.test(rabble.thumb) ? rabble.thumb : undefined;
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
  // Live, the Worker keeps it: offered to everyone, asked to sign in on tap. In the samples, only a rabble report.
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
    ? (rabbleReport ? "Added to the rabble and My reports" : "Added to My reports")
    : canSave ? "Save to My reports"
    : live ? (refusedSave ? "Not saved to My reports" : "Saving to My reports")
    : "Will be saved to My reports";
  return (
    <Screen label="Sent" actions={<Button onClick={() => navigate("/")}>Done</Button>}>
      <SentHead snapshot={snapshot} />
      <section aria-label={saved || live ? (canSave ? "Save your report" : "Saved report") : "Placeholder section"}>
        <SectionHead title={heading} end={!saved && !live && <Chip tone="sample">Sample</Chip>} />
        {saved && !live && <Small>Available for this session.</Small>}
        {canSave && <Small>Keep it in My reports to follow what happens to it.</Small>}
        {live && !refusedSave && <Small>Saved reports show on the problem’s page, where anyone can see them, with your first name and last initial.</Small>}
        {!saved && !live && <Small>Saving isn't built yet.</Small>}
        <Rows>
          <SummaryRow
            photo={photo.url}
            alt={usesRabblePhoto ? "Photo from the rabble" : "Your photo"}
            title={description.text}
            meta={snapshot.location}
          />
        </Rows>
        {refusedSave && <Notice>{refusedSave}</Notice>}
        {canSave && <Button variant="outline" icon="plus" onClick={save}>Save to My reports</Button>}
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

  const { status } = returned;
  const heading = status === "done"
    ? (snapshot.rabble ? "Added to the rabble and My reports" : "Added to My reports")
    : status === "failed" || status === "signed-out" ? "Not saved to My reports" : "Saving to My reports";
  return (
    <Screen label="Sent" actions={<Button onClick={() => navigate("/")}>Done</Button>}>
      <SentHead snapshot={snapshot} />
      <section aria-label="Saved report" aria-busy={status === "waiting" || status === "sending"}>
        <SectionHead title={<span role="status">{heading}</span>} />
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
