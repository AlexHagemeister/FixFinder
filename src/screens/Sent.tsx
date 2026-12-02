import { Navigate, useNavigate } from "react-router";
import { testModeLine } from "../flow/email-report.ts";
import { useReportFlow } from "../flow/flow-context.ts";
import { BodyText, Button, Chip, Rows, Screen, SectionHead, Small, SummaryRow, TitleHead } from "../ui/index.ts";

// Sent: confirms who received the report after the user confirms sending, and shows a placeholder section previewing
// what will be saved to My reports once saving is built (issue #38).
export function Sent() {
  const { photo, location, correctedLocation, description, result } = useReportFlow();
  const navigate = useNavigate();

  // A reload or direct visit has nothing in memory to show.
  if (!photo) return <Navigate to="/" replace />;
  if (!result || !description) return <Navigate to="/result" replace />;

  const shownLocation = correctedLocation ?? location;
  const testMode = testModeLine("sent", result.responsibleParty);

  return (
    <Screen label="Sent" actions={<Button onClick={() => navigate("/")}>Done</Button>}>
      <TitleHead
        alone
        title={`Sent to ${result.responsibleParty}`}
        chip={result.placeholder && <Chip tone="sample">Sample</Chip>}
      >
        <BodyText>It went by email, from your own address.</BodyText>
        {testMode && <Small>{testMode}</Small>}
      </TitleHead>
      <section aria-label="Placeholder section">
        <SectionHead title="Will be saved to My reports" end={<Chip tone="sample">Sample</Chip>} />
        <Small>This is what will be saved to My reports once saving is built.</Small>
        <Rows>
          <SummaryRow
            photo={photo.url}
            alt="Your photo"
            title={description.text}
            meta={shownLocation?.location ?? "Location name unavailable"}
          />
        </Rows>
      </section>
    </Screen>
  );
}
