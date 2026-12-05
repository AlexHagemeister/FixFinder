import { useNavigate } from "react-router";
import { itemPath } from "../rabbles/items.ts";
import { communityPhotoCount, reportsLabel, useRabbleSession } from "../rabbles/RabbleSession.tsx";
import { reportedFixed } from "../rabbles/updates.ts";
import { SignInButton } from "../signin/SignInButton.tsx";
import { Chip, Display, EmptyState, Feed, FeedCard, Screen, Small } from "../ui/index.ts";
import { Unreachable } from "./Unreachable.tsx";

// My reports: one list, newest first, of your reports and the rabbles and campaigns you've joined or started (issue
// #44's mockup). Each card opens its page. A report of yours that became a rabble shows as the rabble, tagged Your
// report. A card says nothing about where a report stands unless the newest problem update marks it fixed, when it gets
// the same Fixed chip as on Near you; FixFinder can't see the city's case (#78).
// Signed in, the list is the user's own (issue #74), or No reports yet. Signed out, an empty state invites sign-in, with
// Sign in with Google under it. That sign-in has no action waiting, so the user simply comes back here.

export function MyReports() {
  const navigate = useNavigate();
  const { myItems: items, filedReports, updates, user, ready, unreachable } = useRabbleSession();

  return (
    <Screen label="My reports">
      <Display>My reports</Display>
      {!ready && <Small><span role="status">Loading your reports…</span></Small>}
      {unreachable && <Unreachable />}
      {ready && !unreachable && !user && (
        <section aria-label="Sign in" className="ui-title-head">
          <EmptyState icon="user" title="Sign in to see your reports">
            Your reports, and the rabbles and campaigns you join or start, show here.
          </EmptyState>
          <SignInButton from="/reports" />
        </section>
      )}
      {user && items.length === 0 && (
        <EmptyState icon="camera" title="No reports yet">
          Tap the camera to report something broken. Rabbles and campaigns you join or start show here too.
        </EmptyState>
      )}
      {user && items.length > 0 && <Feed label="Your reports">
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
      </Feed>}
    </Screen>
  );
}
