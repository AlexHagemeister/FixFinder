import { useState } from "react";
import { useNavigate } from "react-router";
import { deleteAccount } from "../data/client.ts";
import { currentDevice, isStandalone } from "../install/device.ts";
import { HomeScreenSteps, markHomeScreenStepsSeen } from "../install/HomeScreenSteps.tsx";
import { useRabbleSession } from "../rabbles/RabbleSession.tsx";
import { goTo } from "../signin/go-to.ts";
import { signOut, stillSignedIn } from "../signin/google.ts";
import { usePageRestored, useSignIn } from "../signin/SignIn.tsx";
import { BodyText, Button, Display, Group, GroupRow, Notice, Screen, Sheet, Small, playCue, useSounds } from "../ui/index.ts";

// Settings: FixFinder's own settings screen (the phone's settings are "the Settings app"). Account is real (issue
// #74): Sign in with Google when signed out, the account's name and Sign out when signed in. Under it, About holds the
// Privacy page. Nothing here is a row that does nothing: one that looks like a setting and isn't is a false signifier.
// On a phone browser, Add to Home Screen reopens the Home Screen steps (#58); it hides once FixFinder runs from the
// phone's Home Screen. On a computer the same row can't open anything, so it is a plain row that says to use a phone.
//
// Delete account (#83), signed in only, opens a sheet that names what goes and says it can't be undone. Deleting can't
// be taken back, so the sheet guards against a slip (Nielsen 5): Cancel is its primary button and the easy way out,
// and Delete account is the quieter text button under it. On success the app does a full load of Home, as sign-out
// does, so every screen forgets the account. On failure the sheet closes and a notice says nothing changed.
//
// Sounds (#135) turns every cue off or on (user control and freedom, Nielsen 3), signed in or out, kept on this device.
// Turning it on plays the found cue once, so the user hears what they turned on (feedback).

type Failure = "sign-in" | "sign-out" | "delete";

export function Settings() {
  const navigate = useNavigate();
  const { user, ready } = useRabbleSession();
  const { signInFrom } = useSignIn();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<Failure | null>(null);
  const [stepsOpen, setStepsOpen] = useState(false);
  const [askingDelete, setAskingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [sounds, setSounds] = useSounds();
  const device = currentDevice();
  const standalone = isStandalone();
  // Back from the page this one left for (Google, or Home after deleting), the browser can restore this screen as it
  // was: put the buttons and the sheet back, so nothing stays stuck on "Deleting…".
  usePageRestored(() => {
    setBusy(false);
    setDeleting(false);
    setAskingDelete(false);
  });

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

  async function confirmDelete() {
    setDeleting(true);
    setFailed(null);
    const result = await deleteAccount();
    // A full load of Home, signed out. App start also drops any action left waiting on sign-in (src/signin/SignIn.tsx).
    if (result.ok) return goTo("/");
    // The answer can be lost after the Worker has deleted everything (a dropped connection). If the session is gone,
    // the deletion went through, so carry on as if it had answered rather than say nothing changed (Nielsen 1).
    if ((await stillSignedIn()) === false) return goTo("/");
    setDeleting(false);
    setAskingDelete(false);
    setFailed("delete");
  }

  function cancelDelete() {
    if (!deleting) setAskingDelete(false);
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
          {failed === "delete" && <Notice>FixFinder couldn’t delete your account, so nothing changed. Try again in a moment.</Notice>}
          {user ? (
            <>
              <Button variant="outline" onClick={() => void leave()} disabled={busy || deleting}>{busy ? "Signing out…" : "Sign out"}</Button>
              <Group label="Delete account">
                <GroupRow icon="trash" title="Delete account" value="Your account and everything you posted"
                  onClick={() => { setFailed(null); setAskingDelete(true); }} />
              </Group>
            </>
          ) : (
            <Button variant="outline" icon="user" onClick={() => void signIn()} disabled={busy}>
              {busy ? "Opening Google…" : "Sign in with Google"}
            </Button>
          )}
        </section>
      )}
      <Group label="Sounds">
        <GroupRow icon="sound" title="Sounds" value="A soft chime when something works or doesn’t"
          toggle={{ on: sounds, onChange: (on) => {
            setSounds(on);
            if (on) playCue("found");
          } }} />
      </Group>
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
      <Sheet open={askingDelete && Boolean(user)} onClose={cancelDelete} title="Delete your account?" actions={(
        <>
          <Button onClick={cancelDelete} disabled={deleting}>Cancel</Button>
          <Button variant="text" onClick={() => void confirmDelete()} disabled={deleting}>
            {deleting ? "Deleting…" : "Delete account"}
          </Button>
        </>
      )}>
        <BodyText>
          FixFinder deletes your account, your saved reports with their photos, the campaigns you started, your campaign
          comments, and your joins. This can’t be undone.
        </BodyText>
        <Small>A rabble you reported first stays if others reported it too, with their reports.</Small>
      </Sheet>
    </Screen>
  );
}
