import { useState } from "react";
import { useNavigate } from "react-router";
import { currentDevice, isStandalone } from "../install/device.ts";
import { HomeScreenSteps, markHomeScreenStepsSeen } from "../install/HomeScreenSteps.tsx";
import { useRabbleSession } from "../rabbles/RabbleSession.tsx";
import { goTo } from "../signin/go-to.ts";
import { signOut } from "../signin/google.ts";
import { usePageRestored, useSignIn } from "../signin/SignIn.tsx";
import { Button, Display, Group, GroupRow, Notice, Screen } from "../ui/index.ts";

// Settings: FixFinder's own settings screen (the phone's settings are "the Settings app"). Account is real (issue
// #74): Sign in with Google when signed out, the account's name and Sign out when signed in. Under it, About holds the
// Privacy page. Nothing here is a row that does nothing: one that looks like a setting and isn't is a false signifier.
// On a phone browser, Add to Home Screen reopens the Home Screen steps (#58); it hides once FixFinder runs from the
// phone's Home Screen. On a computer the same row can't open anything, so it is a plain row that says to use a phone.

export function Settings() {
  const navigate = useNavigate();
  const { user, ready } = useRabbleSession();
  const { signInFrom } = useSignIn();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<"sign-in" | "sign-out" | null>(null);
  const [stepsOpen, setStepsOpen] = useState(false);
  const device = currentDevice();
  const standalone = isStandalone();
  usePageRestored(() => setBusy(false));

  async function signIn() {
    setBusy(true);
    setFailed(null);
    if (await signInFrom("/settings")) return; // On its way to Google.
    setBusy(false);
    setFailed("sign-in");
  }

  async function leave() {
    setBusy(true);
    setFailed(null);
    // A full load afterwards, so every screen drops what belonged to the account.
    if (await signOut()) return goTo("/settings");
    setBusy(false);
    setFailed("sign-out");
  }

  return (
    <Screen label="Settings">
      <Display>Settings</Display>
      {ready && (
        <section aria-label="Account" className="ui-title-head">
          <Group label="Account">
            <GroupRow icon="user" title={user ? user.name : "Not signed in"}
              value={user ? "Signed in with Google" : "Sign in to keep your reports, joins, and comments."} />
          </Group>
          {failed === "sign-in" && <Notice>FixFinder couldn’t open Google sign-in. Try again in a moment.</Notice>}
          {failed === "sign-out" && <Notice>FixFinder couldn’t sign you out. Try again in a moment.</Notice>}
          {user ? (
            <Button variant="outline" onClick={() => void leave()} disabled={busy}>{busy ? "Signing out…" : "Sign out"}</Button>
          ) : (
            <Button variant="outline" icon="user" onClick={() => void signIn()} disabled={busy}>
              {busy ? "Opening Google…" : "Sign in with Google"}
            </Button>
          )}
        </section>
      )}
      {!standalone && (
        <Group label="On your phone">
          {device.browser === "computer" ? (
            <GroupRow icon="plus" title="Add to Home Screen"
              value={`FixFinder is made for the phone. Open ${window.location.host} on one to add it to its Home Screen.`} />
          ) : (
            <GroupRow icon="plus" title="Add to Home Screen" value="Open FixFinder like any other app" onClick={() => setStepsOpen(true)} />
          )}
        </Group>
      )}
      <Group label="About">
        <GroupRow icon="shield" title="Privacy" onClick={() => navigate("/privacy", { state: { backLabel: "Settings" } })} />
      </Group>
      <HomeScreenSteps open={stepsOpen} onClose={() => { markHomeScreenStepsSeen(); setStepsOpen(false); }} device={device} />
    </Screen>
  );
}
