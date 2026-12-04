import { Navigate, useParams } from "react-router";
import {
  BackButton, ExternalLink, Field, Quote, ReportPhoto, Screen, SectionHead, Small, StatusTimeline, Title, TopBar, Value,
} from "../ui/index.ts";
import { findSampleReport } from "./samples.ts";
import { useBack } from "./use-back.ts";

// Report detail: one report the user sent, opened from Home's Your latest reports. Its photo, where it stands, who has
// it, and the words the user sent, so they can check on it without remembering what they wrote (Nielsen 6). Sample
// reports for now, until sent reports are saved. Layout from the design-system prototype (design/system/prototype.html).
export function ReportDetail() {
  const { id } = useParams();
  const back = useBack("My reports", "/reports");
  const report = findSampleReport(id);
  if (!report) return <Navigate to="/reports" replace />;

  return (
    <Screen label="Report">
      <TopBar>
        <BackButton onClick={back.go}>{back.label}</BackButton>
      </TopBar>
      {report.photo && <ReportPhoto src={report.photo} after={report.fixed?.photo} />}
      <div className="ui-title-head">
        <Title>{report.category}</Title>
        <Small>
          {report.location} · sent {report.when}
        </Small>
      </div>
      <section aria-label="Report status">
        <SectionHead title="Report status" />
        <StatusTimeline
          status={report.status}
          people={report.people}
          sent={`Sent to ${report.responsibleParty} · ${report.when}`}
          fixed={report.fixed && `${report.fixed.by} reported it fixed · ${report.fixed.when}`}
        />
      </section>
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
