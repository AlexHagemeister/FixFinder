import { Navigate, useNavigate } from "react-router";
import { useReportFlow } from "../flow/flow-context.ts";
import { BodyText, Button, Chip, Row, Rows, Screen, SectionHead, Small, Thumb, Title } from "../ui/index.ts";

// Sent: confirms who received the report after the user confirms sending, and shows a placeholder section previewing
// what will be saved to My reports once saving is built (issue #38).
export function Sent() {
  const { photo, location, correctedLocation, description, result } = useReportFlow();
  const navigate = useNavigate();

  // A reload or direct visit has nothing in memory to show.
  if (!photo) return <Navigate to="/" replace />;
  if (!result || !description) return <Navigate to="/result" replace />;

  const shownLocation = correctedLocation ?? location;

  return (
    <Screen
      label="Sent"
      actions={
        <>
          <Button onClick={() => navigate("/")}>Done</Button>
          <Button variant="text" onClick={() => navigate("/reports")}>
            See My reports
          </Button>
        </>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <Title>Sent to {result.responsibleParty}</Title>
          {result.placeholder && <Chip tone="sample">Sample</Chip>}
        </div>
        <BodyText>It went by email, from your own address.</BodyText>
      </div>
      <section aria-label="Placeholder section" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <SectionHead title="Saved to My reports" end={<Chip tone="sample">Sample</Chip>} />
        <Small>This is what will be saved to My reports once saving is built.</Small>
        <Rows>
          <Row title={description.text} meta={shownLocation?.location ?? "Location name unavailable"}>
            <div style={{ marginTop: 12 }}>
              <Thumb src={photo.url} alt="Your photo" />
            </div>
          </Row>
        </Rows>
      </section>
    </Screen>
  );
}
