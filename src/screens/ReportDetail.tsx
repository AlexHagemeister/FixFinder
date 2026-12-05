import { Navigate, useParams } from "react-router";
import { useRabbleSession } from "../rabbles/RabbleSession.tsx";
import { afterPhoto } from "../rabbles/updates.ts";
import {
  BackButton, ExternalLink, Field, Quote, ReportPhoto, Screen, Small, Title, TopBar, Value,
} from "../ui/index.ts";
import { submittedLine } from "./samples.ts";
import { ProblemUpdateStatus } from "./ProblemUpdates.tsx";
import { useBack } from "./use-back.ts";

// Report detail: one report the user sent, opened from Home's Your latest reports. Its photo, its report status, who it
// went to, and the words the user sent, so they can check on it without remembering what they wrote (Nielsen 6). Signed
// in, it is one of the user's saved reports; signed out, one of Home's sample reports, with its photo and date from the
// shared demo data where it has the same problem. Layout from the design-system prototype (design/system/prototype.html).
export function ReportDetail() {
  const { id } = useParams();
  const back = useBack("My reports", "/reports");
  const { findReport, updates } = useRabbleSession();
  const report = findReport(id);
  if (report === "loading") return null;
  if (!report) return <Navigate to="/reports" replace />;

  return (
    <Screen label="Report">
      <TopBar>
        <BackButton onClick={back.go}>{back.label}</BackButton>
      </TopBar>
      {report.photo && <ReportPhoto src={report.photo} after={afterPhoto(updates[report.problemId ?? report.id] ?? [])} />}
      <div className="ui-title-head">
        <Title>{report.category}</Title>
        <Small>
          {report.location}
        </Small>
      </div>
      <ProblemUpdateStatus problemId={report.problemId ?? report.id} backLabel="Report detail" sent={submittedLine(report)} />
      <div>
        <Field first label="Responsible party" icon="building">
          <Value>{report.responsibleParty}</Value>
          <ExternalLink href={report.source.url}>Source: {report.source.name}</ExternalLink>
        </Field>
        {report.caseNumber && (
          <Field label="Case number" icon="hash">
            <Value>{report.caseNumber}</Value>
          </Field>
        )}
        <Field label="What you sent" icon="mail">
          <Quote>{report.sent}</Quote>
        </Field>
      </div>
    </Screen>
  );
}
