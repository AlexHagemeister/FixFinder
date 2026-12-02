import { useState } from "react";
import { Navigate, useNavigate } from "react-router";
import { buildReportMailto, openMailto } from "../flow/email-report.ts";
import { buildDefaultReportText, useReportFlow } from "../flow/flow-context.ts";
import { BackIcon, ExternalIcon } from "../icons.tsx";
import { Button, Sheet, Small } from "../ui/index.ts";

// Check the report: shows where the report goes, the photo, the description, the location, and the drafted report
// text so the user can review and edit before anything is sent (VISION invariants 4 and 5).
export function CheckReport() {
  const { photo, location, correctedLocation, description, result, reportText, setReportText } = useReportFlow();
  const navigate = useNavigate();
  const [askSentOpen, setAskSentOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  // A reload or direct visit has nothing in memory to show.
  if (!photo) return <Navigate to="/" replace />;
  if (!result || !description) return <Navigate to="/result" replace />;

  const shownLocation = correctedLocation ?? location;
  const shownText = reportText ?? buildDefaultReportText(description.text, shownLocation);
  const channel = result.reportingChannel;
  const isEmail = channel?.kind === "email";

  function handleSubmit() {
    if (!result || !description) return;
    if (channel?.kind === "email") {
      const mailtoUrl = buildReportMailto({
        responsibleParty: result.responsibleParty,
        description: description.text,
        locationName: shownLocation?.location ?? null,
        reportText: shownText,
        recipientAddress: channel.address,
      });
      openMailto(mailtoUrl);
      setAskSentOpen(true);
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
          <span className="small">
            Reporting channel:{" "}
            {isEmail
              ? "Email — opens in your mail app and goes out from your own email address."
              : (channel?.label ?? "online portal or email (placeholder until sending is built)")}
          </span>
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
              <span className="field-name">
                {isEmail ? "Attach your photo in your mail app" : "Photo attached"}
              </span>
            </div>
          </div>
          {isEmail && (
            <div className="stack">
              <p className="small">
                FixFinder can&apos;t attach your photo automatically. Save it if it isn&apos;t on your phone yet, then
                tap the attach icon (paperclip) in your mail app before you send.
              </p>
              <a className="source" href={photo.url} download="fixfinder-photo.jpg">
                Save photo
              </a>
            </div>
          )}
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
            ? "Opens in your mail app from your own email address. Nothing is sent until you send it there."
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
            <Button onClick={() => navigate("/sent")}>Yes, I sent it</Button>
            <Button variant="text" onClick={() => setAskSentOpen(false)}>
              Not yet
            </Button>
          </>
        }
      >
        <Small>
          FixFinder can&apos;t see your mail app, so it asks. If you didn&apos;t send it, your report text stays here.
        </Small>
      </Sheet>
    </main>
  );
}
