import { useState } from "react";
import { Navigate, useNavigate } from "react-router";
import { buildDefaultReportText, useReportFlow } from "../flow/flow-context.ts";
import { BackIcon, ExternalIcon } from "../icons.tsx";
import type { LookupChannel } from "../lookup/lookup.ts";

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
export function CheckReport() {
  const { photo, location, correctedLocation, description, result, reportText, setReportText } = useReportFlow();
  const navigate = useNavigate();
  const [submitted, setSubmitted] = useState(false);

  // A reload or direct visit has nothing in memory to show.
  if (!photo) return <Navigate to="/" replace />;
  if (!result || !description) return <Navigate to="/result" replace />;

  const shownLocation = correctedLocation ?? location;
  const shownText = reportText ?? buildDefaultReportText(description.text, shownLocation);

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
          <span className="small">Reporting channel: {CHANNEL_KIND_WORDS[result.channel.kind]}</span>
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
              <span className="field-name">Photo attached</span>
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
        </div>
        {submitted && (
          <p className="notice" role="alert">
            Your report was not sent. Sending isn't built yet, so nothing left your phone.
          </p>
        )}
      </div>
      <div className="actions">
        <p className="small center">Nothing is sent until you tap Submit.</p>
        <button type="button" className="btn primary" onClick={() => setSubmitted(true)}>
          Submit report
        </button>
      </div>
    </main>
  );
}
