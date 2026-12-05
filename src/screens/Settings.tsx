import { useState } from "react";
import { useNavigate } from "react-router";
import { useRabbleSession } from "../rabbles/RabbleSession.tsx";
import { goTo } from "../signin/go-to.ts";
import { signOut } from "../signin/google.ts";
import { usePageRestored, useSignIn } from "../signin/SignIn.tsx";
import { Button, Display, Group, GroupRow, Notice, Screen } from "../ui/index.ts";

// Settings: FixFinder's own settings screen (the phone's settings are "the Settings app"). Account is real (issue
// #74): Sign in with Google when signed out, the account's name and Sign out when signed in. Under it, About holds the
// Privacy page. Nothing here is a row that does nothing: one that looks like a setting and isn't is a false signifier.

export function Settings() {
  const navigate = useNavigate();
  const { user, ready } = useRabbleSession();
  const { signInFrom } = useSignIn();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<"sign-in" | "sign-out" | null>(null);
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
      <Group label="About">
        <GroupRow icon="shield" title="Privacy" onClick={() => navigate("/privacy", { state: { backLabel: "Settings" } })} />
      </Group>
    </Screen>
  );
}
