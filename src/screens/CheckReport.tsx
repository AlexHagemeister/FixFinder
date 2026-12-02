import { useEffect, useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router";
import { buildReportMailto, MAIL_APP_PAUSE_MS, openMailto, savedPhotoName, testModeLine } from "../flow/email-report.ts";
import { buildDefaultReportText, useReportFlow } from "../flow/flow-context.ts";
import { BackIcon, ExternalIcon } from "../icons.tsx";
import type { LookupChannel } from "../lookup/lookup.ts";
import { Button, NumberedSteps, Sheet, Small, Toast } from "../ui/index.ts";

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
// This screen still uses the older classes in src/styles.css; only the parts added for email (NumberedSteps, Toast,
// Sheet) come from src/ui. Moving the whole screen to src/ui is its own piece of work.
export function CheckReport() {
  const { photo, location, correctedLocation, description, result, reportText, setReportText } = useReportFlow();
  const navigate = useNavigate();
  const [askSentOpen, setAskSentOpen] = useState(false);
  const [openingMail, setOpeningMail] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const askTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(askTimer.current), []);

  // A reload or direct visit has nothing in memory to show.
  if (!photo) return <Navigate to="/" replace />;
  if (!result || !description) return <Navigate to="/result" replace />;

  const shownLocation = correctedLocation ?? location;
  // The lookup picked one reporting channel. Only email is sent from here; the other kinds keep the "not sent" notice.
  const isEmail = result.channel.kind === "email";
  // FixFinder can't attach the photo to an email, so the email draft doesn't claim it is attached (Nielsen 5).
  const shownText = reportText ?? buildDefaultReportText(description.text, shownLocation, { photoAttached: !isEmail });
  const testMode = isEmail ? testModeLine("check", result.channel.value) : null;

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

  return (
    <main className="screen">
      <div className="scroll">
        <div className="top">
          <button type="button" className="back" onClick={() => navigate("/result", { replace: true })}>
            <BackIcon />
            Back to the guess
          </button>
        </div>
        <h1 className="h-l">Check the report</h1>
        <div className="card pad stack">
          <span className="field-head">
            <span className="field-name">Goes to</span>
            {result.placeholder && <span className="chip sample">Sample</span>}
          </span>
          <span className="value">{result.responsibleParty}</span>
          {result.generalRoute && <span className="small">General route, not a specific match.</span>}
          <span className="small">
            Reporting channel: {isEmail ? "Email, from your own mail app" : CHANNEL_KIND_WORDS[result.channel.kind]}
          </span>
          {/^https?:\/\//.test(result.channel.value) ? (
            // Named for what it opens, not its web address, so it reads apart from the Source link under it (Nielsen 2).
            // The party's name is right above it.
            <a className="source channel-value" href={result.channel.value} target="_blank" rel="noopener noreferrer">
              Open the {CHANNEL_KIND_WORDS[result.channel.kind].toLowerCase()}
              <ExternalIcon />
            </a>
          ) : (
            <span className="value channel-value">{result.channel.value}</span>
          )}
          {testMode && <span className="small">{testMode}</span>}
          {result.emergency && (
            <span className="small">FixFinder read this as an emergency, so this is an emergency line.</span>
          )}
          <a className="source" href={result.source.url} target="_blank" rel="noopener noreferrer">
            Source: {result.source.name}
            <ExternalIcon />
          </a>
        </div>
        <div className="card pad stack report-draft-card">
          <div className="photo-row">
            <img className="thumb" src={photo.url} alt="Your photo" />
            <div className="stack grow">
              <strong className="report-title">{description.text}</strong>
              <span className="small">{shownLocation?.location ?? "Location name unavailable"}</span>
              {!isEmail && <span className="field-name">Photo attached</span>}
            </div>
          </div>
          <div className="stack report-text-field">
            <label className="field-label" htmlFor="report-text">
              Report text
            </label>
            <span className="small">Drafted by FixFinder. Edit anything before you submit.</span>
            <textarea
              id="report-text"
              className="text-input report-textarea"
              value={shownText}
              onChange={(event) => {
                setReportText(event.target.value);
                if (submitted) setSubmitted(false);
              }}
            />
          </div>
          {isEmail && (
            <div className="stack">
              <span className="small">FixFinder can&apos;t attach your photo to the email.</span>
              <NumberedSteps
                label="Sending your photo"
                steps={[
                  <>
                    <a className="link-btn" href={photo.url} download={savedPhotoName(photo.file.type)}>
                      Save photo
                    </a>{" "}
                    if it isn&apos;t on your phone yet.
                  </>,
                  "Tap Submit by email.",
                  "In your mail app, add the photo as an attachment before you send.",
                ]}
              />
            </div>
          )}
        </div>
        {!isEmail && submitted && (
          <p className="notice" role="alert">
            Your report was not sent. Sending isn&apos;t built yet, so nothing left your phone.
          </p>
        )}
      </div>
      <div className="actions">
        <p className="small center">
          {isEmail
            ? "Opens in your mail app and goes out from your own email address. Nothing is sent until you send it there."
            : "Nothing is sent until you tap Submit."}
        </p>
        <button type="button" className="btn primary" onClick={handleSubmit}>
          {isEmail ? "Submit by email" : "Submit report"}
        </button>
      </div>
      <Sheet
        open={askSentOpen}
        onClose={() => setAskSentOpen(false)}
        title="Did you send the email?"
        actions={
          <>
            {/* Replace, so Back from Sent can't land on a live Submit for a report already sent (Nielsen 5). */}
            <Button onClick={() => navigate("/sent", { replace: true })}>Yes, I sent it</Button>
            <Button variant="text" onClick={() => setAskSentOpen(false)}>
              Not yet
            </Button>
          </>
        }
      >
        <Small>
          FixFinder can&apos;t see your mail app, so it asks. If you didn&apos;t send it, your report text stays here.
        </Small>
        <Small>Did you attach your photo? If not, add it in your mail app before you send.</Small>
      </Sheet>
      {openingMail && <Toast>Opening your mail app…</Toast>}
    </main>
  );
}
