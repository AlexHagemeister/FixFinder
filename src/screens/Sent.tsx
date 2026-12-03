import { Navigate, useNavigate } from "react-router";
import { testModeLine } from "../flow/email-report.ts";
import { useReportFlow } from "../flow/flow-context.ts";
import { portalTestModeLine } from "../flow/portal-handoff.ts";
import { BodyText, Button, Chip, Rows, Screen, SectionHead, Small, SummaryRow, TitleHead } from "../ui/index.ts";

// Sent: confirms who received the report after the user confirms sending, says how it went (by email, or on the
// party's online portal), and shows a placeholder section previewing what will be saved to My reports once saving is
// built (issues #38 and #39).
export function Sent() {
  const { photo, location, correctedLocation, description, result } = useReportFlow();
  const navigate = useNavigate();

  // A reload or direct visit has nothing in memory to show.
  if (!photo) return <Navigate to="/" replace />;
  if (!result || !description) return <Navigate to="/result" replace />;

  const shownLocation = correctedLocation ?? location;
  const viaForm = result.channel.kind === "form";
  const testMode = viaForm ? portalTestModeLine("sent") : testModeLine("sent", result.responsibleParty);

  return (
    <Screen label="Sent" actions={<Button onClick={() => navigate("/")}>Done</Button>}>
      <TitleHead
        alone
        title={`Sent to ${result.responsibleParty}`}
        chip={result.placeholder && <Chip tone="sample">Sample</Chip>}
      >
        <BodyText>
          {viaForm ? "You submitted it on their online portal." : "It went by email, from your own address."}
        </BodyText>
        {testMode && <Small>{testMode}</Small>}
      </TitleHead>
      <section aria-label="Placeholder section">
        <SectionHead title="Will be saved to My reports" end={<Chip tone="sample">Sample</Chip>} />
        <Small>Saving isn&apos;t built yet.</Small>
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
