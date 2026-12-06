import { Navigate, useNavigate } from "react-router";
import { useReportFlow } from "../flow/flow-context.ts";
import { BigMark, BodyText, Button, Notice, Screen, SectionTitle, Small, Title } from "../ui/index.ts";
import { LocationSettingsSteps } from "./LocationSettingsSteps.tsx";

// Location needed: shown when the user denies location. FixFinder stops here and does not look anything up.
// Layout and wording follow the prototype's "FixFinder needs your location" screen.

export function LocationNeeded() {
  const { photo, locationNeeded, askAgain } = useReportFlow();
  const navigate = useNavigate();

  // A direct visit has no report in memory, so there is nothing to ask again for. After a reload, app start puts
  // the saved photo back before this screen renders (see ReportFlow).
  if (!photo || !locationNeeded) return <Navigate to="/" replace />;

  return (
    <Screen
      label="Location needed"
      actions={
        <>
          <Button onClick={askAgain}>Ask again</Button>
          {/* Not now lands on Home, which ends the report (user control and freedom, Nielsen 3). */}
          <Button variant="text" onClick={() => navigate("/")}>
            Not now
          </Button>
        </>
      }
    >
      <div className="ui-title-head is-alone">
        <BigMark icon="pinOff" />
        <Title>FixFinder needs your location</Title>
        <BodyText>
          Who fixes a problem depends on where it is. Without your location, FixFinder cannot find the responsible
          party, so it stops here.
        </BodyText>
      </div>
      {/* After Ask again, a second denial says so, so the tap visibly did something (Nielsen 1). An alert, not a
          status: the line arrives with the screen, and a status region that mounts already filled is often silent. */}
      {locationNeeded.stillOff && <Notice>Location is still off for FixFinder.</Notice>}
      <div className="ui-title-head">
        <SectionTitle>To turn it on</SectionTitle>
        {locationNeeded.phoneWillNotAsk ? (
          <LocationSettingsSteps then="Come back to FixFinder and tap Ask again." />
        ) : (
          <Small>
            Tap Ask again, then choose Allow when your phone asks. If it does not ask, turn on location for this site in
            your browser settings.
          </Small>
        )}
      </div>
    </Screen>
  );
}
