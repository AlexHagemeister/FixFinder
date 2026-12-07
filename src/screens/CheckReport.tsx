import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Navigate, useNavigate } from "react-router";
import { buildReportMailto, MAIL_APP_PAUSE_MS, openMailto, savedPhotoName, testModeLine } from "../flow/email-report.ts";
import { resolveReportText, useReportFlow } from "../flow/flow-context.ts";
import { copyText, portalClipboardText, portalTestModeLine } from "../flow/portal-handoff.ts";
import type { LookupChannel } from "../lookup/lookup.ts";
import { formatDate } from "../rabbles/updates.ts";
import { useRabbleSession } from "../rabbles/RabbleSession.tsx";
import { useSignIn } from "../signin/SignIn.tsx";
import type { SentEntry } from "./Sent.tsx";
import {
  ActionButton, BackButton, Button, Chip, Display, ExternalLink, Field, Icon, Notice, NumberedSteps, Rows, Screen, Sheet,
  Small, StepList, SummaryRow, TextArea, Toast, TopBar, Value,
} from "../ui/index.ts";

// Channel kinds in the glossary's words for a reporting channel.
const CHANNEL_KIND_WORDS: Record<LookupChannel["kind"], string> = {
  email: "Email",
  form: "Online portal",
  app: "App",
  text: "Text message",
  phone: "Phone",
};

// Check the report: shows where the report goes, the photo, the description, the location, and the drafted report
// text so the user can review and edit before anything is sent (VISION invariants 4 and 5).
// Email opens the user's mail app, and an online portal gets the portal handoff: the report text is copied and the
// party's form opens. Either way FixFinder then asks whether the report went out, since it can't see.
// This screen still uses the older classes in src/styles.css; only the parts added for email and the portal handoff
// (NumberedSteps, Toast, Sheet, ActionButton, Notice) come from src/ui. Moving the whole screen to src/ui is its own
// piece of work.
export function CheckReport() {
  const { photo, location, correctedLocation, description, result, reportText, draft, rabbleReport, setReportText } = useReportFlow();
  const { recordRabbleReport, live } = useRabbleSession();
  const { needed: signInNeeded } = useSignIn();
  const navigate = useNavigate();
  const [askSentOpen, setAskSentOpen] = useState(false);
  const [openingMail, setOpeningMail] = useState(false);
  // Set while the party's form is opening: whether the report text reached the clipboard, or "pending" until the phone says.
  const [openingForm, setOpeningForm] = useState<"pending" | "copied" | "notCopied" | null>(null);
  // What the last copy did, for the Copy button's toast and the notice when the phone refused.
  const [copyResult, setCopyResult] = useState<"copied" | "notCopied" | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const askTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(
    () => () => {
      clearTimeout(askTimer.current);
      clearTimeout(copiedTimer.current);
    },
    [],
  );

  // A reload or direct visit has nothing in memory to show.
  if (!photo) return <Navigate to="/" replace />;
  if (!result || !description) return <Navigate to="/result" replace />;

  const shownLocation = correctedLocation ?? location;
  // The lookup picked one reporting channel. Email and online portals go out from here; the other kinds keep the
  // "not sent" notice.
  const isEmail = result.channel.kind === "email";
  const isForm = result.channel.kind === "form";
  // FixFinder can't attach the photo to an email or put it in a party's form, so those drafts don't claim it is
  // attached (Nielsen 5).
  const shownText = resolveReportText(reportText, draft, description.text, shownLocation, { photoAttached: !isEmail && !isForm });
  // FixFinder's AI writes the report text once the lookup answers (issue #150). Until it is in, the screen says so
  // instead of showing a box that is about to change (VISION invariant 7). Text the user already edited needs no wait.
  const writing = draft?.status === "writing" && reportText === null;
  // Only text FixFinder's AI wrote carries "Drafted by FixFinder" (labeling AI output). The short sentence on a phone,
  // text, or app report, and the short version after a failed draft, are FixFinder's template, not the AI's.
  const drafted = draft?.status === "done";
  const draftFailed = draft?.status === "failed" && reportText === null;
  // The Sample chip marks the stand-in's own words, so it goes once the user edits them.
  const sampleDraft = draft?.status === "done" && draft.sample && reportText === null;
  const testMode = isEmail ? testModeLine("check", result.channel.value) : isForm ? portalTestModeLine("check") : null;
  const copyNow = () => copyText(portalClipboardText(shownText, shownLocation?.location ?? null));

  // Saves the report to My activity when the user is signed in. Signed out, nothing is saved here and Sent offers to save it, so nothing on the way to Sent asks the
  // user to sign in (VISION invariant 3). Sent gets the report's id and text either way.
  function confirmFiled() {
    const reportId = rabbleReport?.reportId ?? crypto.randomUUID();
    if (photo && result && description && !signInNeeded && live) {
      const filedAt = new Date().toISOString();
      recordRabbleReport({
        id: reportId,
        problemId: rabbleReport?.rabbleId ?? "",
        filedAt,
        usesRabblePhoto: Boolean(rabbleReport?.usesRabblePhoto),
        category: description.text,
        location: shownLocation?.location ?? "Location name unavailable",
        responsibleParty: result.responsibleParty,
        source: result.source,
        sent: shownText,
        when: formatDate(filedAt),
      }, photo.file, rabbleReport ? undefined : shownLocation?.detail);
    }
    const entry: SentEntry = { reportId, reportText: shownText };
    navigate("/sent", { replace: true, state: entry });
  }

  function handleCopy() {
    void copyNow().then((copied) => {
      setCopyResult(copied ? "copied" : "notCopied");
      clearTimeout(copiedTimer.current);
      if (copied) copiedTimer.current = setTimeout(() => setCopyResult(null), MAIL_APP_PAUSE_MS);
    });
  }

  function handleSubmit() {
    if (!result || !description) return;
    if (isEmail) {
      if (openingMail) return;
      const mailtoUrl = buildReportMailto({
        responsibleParty: result.responsibleParty,
        description: description.text,
        locationName: shownLocation?.location ?? null,
        reportText: shownText,
        recipientAddress: result.channel.value,
      });
      // Open the mail app right away, inside the tap, so phones don't block it. Only the question waits, so the toast
      // can say what is happening first.
      openMailto(mailtoUrl);
      setOpeningMail(true);
      askTimer.current = setTimeout(() => {
        setOpeningMail(false);
        setAskSentOpen(true);
      }, MAIL_APP_PAUSE_MS);
      return;
    }
    setSubmitted(true);
  }

  // The portal handoff's button is a real link to the party's form, so the phone opens it as a link the user tapped
  // and never blocks it as a pop-up. The tap copies the report text on the way; only the question waits.
  function handleOpenForm(event: MouseEvent<HTMLAnchorElement>) {
    // A second tap while the form is opening doesn't open a second tab.
    if (openingForm) {
      event.preventDefault();
      return;
    }
    const copying = copyNow();
    setOpeningForm("pending");
    setCopyResult(null);
    void copying.then((copied) => {
      setCopyResult(copied ? null : "notCopied");
      setOpeningForm((current) => (current ? (copied ? "copied" : "notCopied") : current));
    });
    askTimer.current = setTimeout(() => {
      setOpeningForm(null);
      setAskSentOpen(true);
    }, MAIL_APP_PAUSE_MS);
  }

  return (
    <Screen
      label="Check the report"
      actions={
        <>
          {/* Right above the button, so a tester sees it before opening the real form (Nielsen 5). */}
          {isForm && testMode && (
            <div className="test-mode-line">
              <Small>{testMode}</Small>
            </div>
          )}
          {/* Off while FixFinder writes the report text, so the report can't go out before the user has seen it. */}
          {isForm && !writing ? (
            <a className="ui-btn" href={result.channel.value} target="_blank" rel="noopener noreferrer" onClick={handleOpenForm}>
              Copy and open the form
              <Icon name="external" />
            </a>
          ) : isForm ? (
            <Button disabled iconAfter="external">Copy and open the form</Button>
          ) : (
            <Button disabled={writing} onClick={handleSubmit}>{isEmail ? "Submit by email" : "Submit report"}</Button>
          )}
        </>
      }
    >
      <TopBar>
        <BackButton onClick={() => navigate("/result", { replace: true })}>Back to the guess</BackButton>
      </TopBar>
      {/* The title alone, at the large size, since nothing sits under it: the reporting channel and the button's label
          already say how the report goes out. */}
      <Display>Check the report</Display>
      <div>
        <Field first label="Goes to" icon="building">
          <Value>{result.responsibleParty}</Value>
          {/* How the report goes out, and where FixFinder found that, on one line in one size (Nielsen 8). The source
              stays a link, so the answer still shows where it came from (VISION invariant 4). */}
          <p className="ui-small goes-to-meta">
            <span>{isEmail ? "Email, from your own mail app" : CHANNEL_KIND_WORDS[result.channel.kind]}</span>
            {" · "}
            <a href={result.source.url} target="_blank" rel="noopener noreferrer">
              Source: {result.source.name}
              <Icon name="external" size={13} />
            </a>
          </p>
          {result.generalRoute && <Small>General route, not a specific match.</Small>}
          {isForm ? null : /^https?:\/\//.test(result.channel.value) ? (
            // An online portal's form opens from the button at the bottom, which copies the report text first.
            // Named for what it opens, not its web address, so it reads apart from the Source link above it (Nielsen 2).
            <ExternalLink href={result.channel.value}>Open the {CHANNEL_KIND_WORDS[result.channel.kind].toLowerCase()}</ExternalLink>
          ) : (
            <Value>
              <span className="channel-value">{result.channel.value}</span>
            </Value>
          )}
          {isEmail && testMode && <Small>{testMode}</Small>}
          {result.emergency && <Small>FixFinder read this as an emergency, so this is an emergency line.</Small>}
        </Field>
        <Rows>
          <SummaryRow
            photo={photo.url}
            alt={rabbleReport?.usesRabblePhoto ? "Photo from the rabble" : "Your photo"}
            title={description.text}
            meta={
              <>
                {shownLocation?.location ?? "Location name unavailable"}
                {rabbleReport?.usesRabblePhoto && <span className="ui-block">Photo from the rabble</span>}
                {!isEmail && !isForm && <span className="ui-block">Photo attached</span>}
              </>
            }
          />
        </Rows>
        <Field
          // Plain text while the draft is being written, since the box the label names isn't there yet.
          label={writing ? "Report text" : <label htmlFor="report-text">Report text</label>}
          action={
            writing ? undefined : isForm ? (
              <ActionButton icon="copy" onClick={handleCopy}>
                Copy
              </ActionButton>
            ) : drafted ? (
              // FixFinder wrote this draft, and the screen says so where the text is (labeling AI output). A draft from
              // the stand-in carries the Sample chip, as every stand-in answer does.
              <span className="ui-small">
                Drafted by FixFinder{sampleDraft && <> <Chip tone="sample">Sample</Chip></>}
              </span>
            ) : undefined
          }
        >
          {writing ? (
            <StepList
              label="Writing the report"
              steps={[{ title: "Writing the report", detail: "FixFinder’s AI is writing it from what it found.", status: "current" }]}
            />
          ) : (
            <TextArea
              id="report-text"
              value={shownText}
              onChange={(event) => {
                setReportText(event.target.value);
                if (submitted) setSubmitted(false);
              }}
            />
          )}
          {/* Under the box, so the text comes first. It says who wrote the text: FixFinder's AI (labeling AI output), or,
              when the AI couldn't, that this is the short version (Nielsen 9). */}
          {draftFailed ? (
            <div className="drafted-note">
              <Small>FixFinder couldn’t write a fuller draft, so this is the short version. Edit anything before you submit.</Small>
            </div>
          ) : isForm && !writing ? (
            <div className="drafted-note">
              <Small>
                {drafted ? "Drafted by FixFinder. Edit anything before you submit." : "Edit anything before you submit."}
                {sampleDraft && <> <Chip tone="sample">Sample</Chip></>}
              </Small>
            </div>
          ) : null}
        </Field>
        {isForm && copyResult === "notCopied" && (
          <Notice>
            FixFinder couldn&apos;t copy your report text. Select the text above and copy it, then paste it into the form.
          </Notice>
        )}
        {isForm && (
          <Field label="FixFinder can't fill in the form for you.">
            <NumberedSteps
              label="Finishing on the form"
              steps={[
                <>
                  <a className="ui-link" href={photo.url} download={savedPhotoName(photo.file.type)}>
                    Save photo
                  </a>{" "}
                  if it isn&apos;t on your phone yet.
                </>,
                "Tap Copy and open the form.",
                // What this party's page needs from the user, from the routing table, or the general step.
                result.channel.onThePage ?? "Find the form on the page. It may be further down.",
                "Paste the report text, and add your photo if the form takes one.",
                "Submit it there, then come back here.",
              ]}
            />
          </Field>
        )}
        {isEmail && (
          <Field label="FixFinder can't attach your photo to the email.">
            <NumberedSteps
              label="Sending your photo"
              steps={[
                <>
                  <a className="ui-link" href={photo.url} download={savedPhotoName(photo.file.type)}>
                    Save photo
                  </a>{" "}
                  if it isn&apos;t on your phone yet.
                </>,
                "Tap Submit by email.",
                "In your mail app, add the photo as an attachment before you send.",
              ]}
            />
          </Field>
        )}
      </div>
      {!isEmail && !isForm && submitted && (
        <Notice>Your report was not sent. Sending isn&apos;t built yet, so nothing left your phone.</Notice>
      )}
      <Sheet
        open={askSentOpen}
        onClose={() => setAskSentOpen(false)}
        title={isForm ? "Did you submit the form?" : "Did you send the email?"}
        actions={
          <>
            {/* Replace, so Back from Sent can't land on a live Submit for a report already sent (Nielsen 5). */}
            <Button onClick={confirmFiled}>
              {isForm ? "Yes, I submitted it" : "Yes, I sent it"}
            </Button>
            <Button variant="text" onClick={() => setAskSentOpen(false)}>
              Not yet
            </Button>
          </>
        }
      >
        {isForm ? (
          <Small>
            FixFinder can&apos;t see the form, so it asks. If you didn&apos;t submit it, your report text stays here and
            you can open the form again.
          </Small>
        ) : (
          <>
            <Small>
              FixFinder can&apos;t see your mail app, so it asks. If you didn&apos;t send it, your report text stays here.
            </Small>
            <Small>Did you attach your photo? If not, add it in your mail app before you send.</Small>
          </>
        )}
      </Sheet>
      {/* One toast slot: the newest confirmation shows, and the last one fades out. */}
      <Toast>
        {openingMail ? "Opening your mail app…"
          : openingForm ? (openingForm === "copied" ? "Report text copied. Opening the form…" : "Opening the form…")
          : copyResult === "copied" ? "Report text copied"
          : null}
      </Toast>
    </Screen>
  );
}
