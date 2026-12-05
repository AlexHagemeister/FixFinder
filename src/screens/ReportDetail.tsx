import { Navigate, useParams } from "react-router";
import { useRabbleSession } from "../rabbles/RabbleSession.tsx";
import { afterPhoto } from "../rabbles/updates.ts";
import {
  BackButton, ExternalLink, Field, Quote, ReportPhoto, Screen, Small, Title, TopBar, Value,
} from "../ui/index.ts";
import { sentLine } from "../rabbles/items.ts";
import { UnreachableScreen } from "./Unreachable.tsx";
import { ProblemUpdateStatus } from "./ProblemUpdates.tsx";
import { useBack } from "./use-back.ts";

// Report detail: one report the user sent, opened from Home's Your latest reports or My activity. Its photo, its report
// status, who it went to, and the words the user sent, so they can check on it without remembering what they wrote
// (Nielsen 6). Only the user's own saved reports open here; any other id goes to My activity. Layout from the
// design-system prototype (design/system/prototype.html).
export function ReportDetail() {
  const { id } = useParams();
  const back = useBack("My activity", "/reports");
  const { findReport, updates } = useRabbleSession();
  const report = findReport(id);
  if (report === "loading") return null;
  if (report === "unreachable") return <UnreachableScreen back={back} />;
  if (!report) return <Navigate to="/reports" replace />;

  return (
    <Screen label="Report">
      <TopBar>
        <BackButton onClick={back.go}>{back.label}</BackButton>
      </TopBar>
      {report.photo && <ReportPhoto src={report.photo} after={afterPhoto(updates[report.problemId] ?? [])} />}
      <div className="ui-title-head">
        <Title>{report.category}</Title>
        <Small>
          {report.location}
        </Small>
      </div>
      <ProblemUpdateStatus problemId={report.problemId} backLabel="Report detail" sent={sentLine(report.responsibleParty, report.filedAt)} />
      <div>
        <Field first label="Responsible party" icon="building">
          <Value>{report.responsibleParty}</Value>
          <ExternalLink href={report.source.url}>Source: {report.source.name}</ExternalLink>
        </Field>
        <Field label="What you sent" icon="mail">
          <Quote>{report.sent}</Quote>
        </Field>
      </div>
    </Screen>
  );
}
