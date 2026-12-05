import { useState } from "react";
import { useNavigate } from "react-router";
import { communityPhotoCount, reportsLabel, useRabbleSession } from "../rabbles/RabbleSession.tsx";
import { itemPath } from "../rabbles/samples.ts";
import { reportedFixed } from "../rabbles/updates.ts";
import { usePageRestored, useSignIn } from "../signin/SignIn.tsx";
import { Button, Chip, Display, Feed, FeedCard, Notice, Screen, SectionHead, Small } from "../ui/index.ts";

// My reports: one list, newest first, of your reports and the rabbles and campaigns you've joined or started (issue
// #44's mockup). Each card opens its page, with FixFinder's summary at the top. A report of yours that became a rabble
// shows as the rabble, tagged Your report. A card says nothing about where a report stands unless the newest problem
// update marks it fixed, when it gets the same Fixed chip as on Near you; FixFinder can't see the city's case (#78).
// Signed in, the list is the user's own (issue #74). Signed out, a line says the list below is samples, with Sign in with
// Google under it, then the list under a Sample reports heading. That sign-in has no action waiting, so the user simply
// comes back here.

export function MyReports() {
  const navigate = useNavigate();
  const { myItems: items, filedReports, updates, user, ready } = useRabbleSession();
  const { signInFrom } = useSignIn();
  const [opening, setOpening] = useState(false);
  const [couldNotOpen, setCouldNotOpen] = useState(false);
  usePageRestored(() => setOpening(false));
  // Until the Worker says who is signed in, neither the Sample chip nor Sign in shows, so a signed-in user never sees them flash.
  const signedOut = ready && !user;

  async function signIn() {
    setOpening(true);
    setCouldNotOpen(false);
    if (await signInFrom("/reports")) return; // On its way to Google.
    setOpening(false);
    setCouldNotOpen(true);
  }

  return (
    <Screen label="My reports">
      <Display>My reports</Display>
      {!ready && <Small><span role="status">Loading your reports…</span></Small>}
      {user && items.length === 0 && <Small>Your reports, and the rabbles and campaigns you join or start, show here.</Small>}
      {signedOut && (
        <section aria-label="Sign in" className="ui-title-head">
          <Small>Below are sample reports. Sign in to see your own, and the rabbles and campaigns you join or start.</Small>
          {couldNotOpen && <Notice>FixFinder couldn’t open Google sign-in. Try again in a moment.</Notice>}
          <Button variant="outline" icon="user" onClick={() => void signIn()} disabled={opening}>
            {opening ? "Opening Google…" : "Sign in with Google"}
          </Button>
        </section>
      )}
      {signedOut && <SectionHead title="Sample reports" />}
      <Feed label={user ? "Your reports" : "Sample reports"}>
        {items.map((item) => {
          const hasReport = Boolean(item.yourReport);
          return (
          <FeedCard
            key={item.id}
            kind={item.kind}
            yours={hasReport}
            reportedFixed={item.kind !== "Campaign" && reportedFixed(updates[item.id] ?? [])}
            title={item.title}
            place={item.place}
            thumb={item.thumb}
            photos={communityPhotoCount(item, filedReports)}
            count={item.joined === undefined ? reportsLabel(item.reportCount ?? item.posts.length) : `${item.joined} joined`}
            countIcon={item.joined === undefined ? "list" : "user"}
            end={!hasReport && item.joinedByYou ? <Chip tone="ok" icon="check">Joined</Chip> : undefined}
            onOpen={() => navigate(itemPath(item))}
          />
          );
        })}
      </Feed>
    </Screen>
  );
}
