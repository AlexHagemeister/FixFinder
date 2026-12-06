import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { isSettled, type DataRouteName } from "../data/types.ts";
import { useReportFlow } from "../flow/flow-context.ts";
import { currentDevice, isStandalone } from "../install/device.ts";
import { HomeScreenSteps, homeScreenStepsSeen, markHomeScreenStepsSeen } from "../install/HomeScreenSteps.tsx";
import { locationMayOpenSheet } from "../rabbles/feed-location.ts";
import { canJoinOrStart, itemPath } from "../rabbles/items.ts";
import { communityPhotoCount, reportsLabel, useRabbleSession } from "../rabbles/RabbleSession.tsx";
import { formatDate } from "../rabbles/updates.ts";
import { joinAction, startRabbleAction } from "../signin/actions.ts";
import { useSignIn } from "../signin/SignIn.tsx";
import { SignInButton } from "../signin/SignInButton.tsx";
import {
  BrandRow, Button, Carousel, Count, Display, Feed, FeedCard, JoinedChip, Group, GroupRow, Highlight, Notice, ReportCard, Row, Rows, Screen,
  SectionHead, SeeAllCard, EmptyState, Swap,
} from "../ui/index.ts";
import { latestUpdate, ProblemUpdateEditor, UpdateAction, UpdateConfirmation, useAskedAbout } from "./ProblemUpdates.tsx";
import { NearYouHead } from "./NearYouHead.tsx";
import { Unreachable } from "./Unreachable.tsx";
import type { CommunityEntry } from "./Rabble.tsx";
import type { OpenedFrom } from "./use-back.ts";

// Home: the first screen. The headline says what FixFinder is for; the camera button in the dock below starts a
// report (see TabScreens). Each report and problem opens its own page. The sections under it come from the shared demo
// data (RabbleSession): the user's latest reports (signed out, an empty state that invites sign-in); Is this still
// there?; and Near you, nearest first when the phone already allows location. Nothing shows until the data arrives, and
// when the Worker can't be reached the sections give way to a notice with Try again. Pages opened from Home say so on
// their Back button. The first time FixFinder opens in a phone browser, Home also opens the Home Screen steps once.
const FROM_HOME: OpenedFrom = { backLabel: "Home" };

/** What opens Home after a change: the id of the report Sent's Done just sent, or of the campaign just started. */
export interface HomeEntry {
  justSent?: string;
  justStarted?: string;
}
const NEAR_YOU_ROUTES: ReadonlySet<DataRouteName> = new Set(["join", "startRabble", "startCampaign"]);
const UPDATE_ROUTES: ReadonlySet<DataRouteName> = new Set(["addUpdate", "undoUpdate"]);

/**
 * Whether Home may open the Home Screen steps by itself now (issue #58): only in a phone browser, not launched from the
 * phone's Home Screen, not closed before on this device, and with nothing on screen that the sheet would cover. When
 * something blocks it, nothing is saved, so it can open on a later visit instead.
 */
export function mayOpenHomeScreenSteps(blocked: boolean): boolean {
  if (blocked || isStandalone() || homeScreenStepsSeen()) return false;
  if (currentDevice().browser === "computer") return false;
  // Another sheet (the sign-in prompt, Add update).
  return !document.querySelector('[role="dialog"][aria-modal="true"]');
}

export function Home() {
  const { notice, photo } = useReportFlow();
  const { ready, unreachable, user, feedLocation, nearby, stillThere: picked, latestReports, join, startRabble, filedReports, updates, refusal } = useRabbleSession();
  const { guard, checkingReturn, returned } = useSignIn();
  const navigate = useNavigate();
  const { hash, pathname, state } = useLocation();
  // The report the user just sent, when Sent's Done opened Home: its card rises in at the front (rule 9). Read once and
  // cleared from the history entry, so a reload or coming back to Home doesn't play it again. The same for a campaign
  // the user just started (justStarted, below).
  const [justSent] = useState(() => (state as HomeEntry | null)?.justSent ?? null);
  const [justStarted] = useState(() => (state as HomeEntry | null)?.justStarted ?? null);
  useEffect(() => {
    if (justSent || justStarted) navigate(pathname + hash, { replace: true, state: null });
    // Only on arrival.
  }, []);
  const nearbySection = useRef<HTMLElement>(null);
  const [addingUpdate, setAddingUpdate] = useState(false);
  const [stepsOpen, setStepsOpen] = useState(false);
  // The card the user just joined from, so its Join turns into Joined in front of them (only a tap plays it, never a
  // reload), or the campaign they just started, whose Joined chip plays the beat on arrival. Cleared once it has played.
  const [justJoined, setJustJoined] = useState<string | null>(justStarted);
  // Home still loading, the can't-reach notice, a notice, a report in progress, a sign-in being picked back up, another
  // sheet, or Near you's location (still settling, or about to open its settings steps) keeps the steps from opening.
  const stepsBlocked = !ready || unreachable || Boolean(notice) || photo !== null || checkingReturn || returned !== null || addingUpdate
    || locationMayOpenSheet(feedLocation);
  useEffect(() => {
    if (stepsOpen || !mayOpenHomeScreenSteps(stepsBlocked)) return;
    // Seen as soon as Home shows it, so leaving with the back gesture (or a reload) counts as closing it and it doesn't
    // open again on the next visit (#88). Only opens; closing is the user's, and a later blocker doesn't take it away.
    markHomeScreenStepsSeen();
    setStepsOpen(true);
  }, [stepsBlocked, stepsOpen]);
  function closeSteps() {
    markHomeScreenStepsSeen();
    setStepsOpen(false);
  }
  // Is this still there?: the Worker's pick, or the problem the user just answered, held with Undo until they leave Home.
  const { asked: stillThere, ...confirmation } = useAskedAbout(picked);
  const stillThereId = stillThere?.id ?? "";
  // Once the newest update says it's Resolved, the row says so instead of asking again (Nielsen 1).
  const stillThereResolved = isSettled(updates[stillThereId]?.[0]) ? updates[stillThereId][0] : undefined;
  useEffect(() => {
    if (hash === "#near-you") nearbySection.current?.scrollIntoView?.();
  }, [hash]);

  return (
    <Screen label="Home">
      <BrandRow />
      <div className="ui-title-head">
        <Display size="hero">
          See something <Highlight>broken?</Highlight>
        </Display>
        {notice && <Notice>{notice}</Notice>}
      </div>

      {unreachable && <Unreachable />}

      {ready && !unreachable && <>
      <section className="ui-bleed" aria-label="Your latest reports">
        <SectionHead title="Your latest reports" />
        {/* Nothing until the data arrives: a carousel holding only See all would snap to it, and keep it in view (scrolled
            to the end) once the cards load in front of it. Signed out: an invitation to sign in. Signed in with no reports
            yet: say so, instead of a lone See all card that leads to an empty list. */}
        {!user ? (
          <div className="ui-title-head">
            <EmptyState icon="user" title="Sign in to see your reports">Reports you send show here.</EmptyState>
            <SignInButton from="/" />
          </div>
        ) : latestReports.length === 0 ? (
          <EmptyState icon="camera" title="No reports yet">Tap the camera to report something broken.</EmptyState>
        ) : (
        <Carousel>
          {latestReports.map((report) => {
            const update = updates[report.problemId]?.[0];
            return (
              <ReportCard
                key={report.id}
                title={report.category}
                place={report.location}
                photo={report.photo}
                sent={`Sent to ${report.responsibleParty}`}
                sentOn={report.when}
                update={update && latestUpdate(update, { preview: true })}
                fresh={report.id === justSent}
                onClick={() => navigate(`/reports/${report.id}`, { state: FROM_HOME })}
              />
            );
          })}
          <SeeAllCard to="/reports">See all your reports</SeeAllCard>
        </Carousel>
        )}
      </section>

      {/* A main action, so it sits with the fixed-size sections at the top, above the long Near you feed (#79). */}
      <section aria-label="Start a campaign">
        <Group>
          <GroupRow icon="users" title="Start a campaign" value="Gather neighbors around something your area needs"
            onClick={() => navigate("/campaign/new", { state: FROM_HOME })} />
        </Group>
      </section>

      {/* One quick ask about a nearby problem, so it sits with the short sections above the long Near you feed, where
          it gets seen (Nielsen 7). */}
      {stillThere && <section aria-label="Is this still there?">
        <SectionHead title="Is this still there?" />
        {refusal && UPDATE_ROUTES.has(refusal.route) && <Notice>{refusal.message}</Notice>}
        <Rows>
          <Row
            title={stillThere.category}
            photo={stillThere.photo}
            meta={stillThereResolved
              ? `${stillThere.location} · Reported resolved · ${formatDate(stillThereResolved.updatedAt)}`
              : `${stillThere.location} · reported ${stillThere.when}`}
            onOpen={() => navigate(`/${stillThere.kind.toLowerCase()}/${stillThere.id}`, { state: FROM_HOME })}
            action={<UpdateAction saved={confirmation.saved} played={confirmation.played} onAdd={() => setAddingUpdate(true)} onUndo={confirmation.undo} />}
          >
            {confirmation.saved && <UpdateConfirmation fresh={confirmation.fresh} />}
          </Row>
        </Rows>
      </section>}

      <section id="near-you" ref={nearbySection} aria-label="Near you">
        <NearYouHead />
        {/* A refused join or start shows here, by the cards it came from (Nielsen 1). */}
        {refusal && NEAR_YOU_ROUTES.has(refusal.route) && <Notice>{refusal.message}</Notice>}
        {nearby.length === 0 && (
          <EmptyState icon="pin" title="Nothing near you yet">Report something broken, or start a campaign above.</EmptyState>
        )}
        <Feed label="Nearby problems, rabbles, and campaigns">
          {nearby.map((item) => {
            // As on the item's own page: no Start a rabble on the user's own problem or a settled one, and no Join the rabble
            // on a settled rabble. A member still sees their Joined chip.
            const offered = item.joinedByYou || canJoinOrStart(item, updates[item.id] ?? []);
            const action = item.kind === "Problem" ? "Start a rabble" : item.kind === "Rabble" ? "Join the rabble" : "Join campaign";
            return (
              <FeedCard
                key={item.id}
                kind={item.kind}
                yours={Boolean(item.yourReport)}
                reportedResolved={item.kind !== "Campaign" && isSettled(updates[item.id]?.[0])}
                title={item.title}
                place={item.distanceMiles === undefined ? item.place : `${item.place} · ${item.distanceMiles} mi`}
                thumb={item.thumb}
                photos={communityPhotoCount(item, filedReports)}
                count={item.joined === undefined
                  ? reportsLabel(item.reportCount ?? item.posts.length)
                  : <><Count value={item.joined} play={justJoined === item.id} /> joined</>}
                countIcon={item.joined === undefined ? "list" : "user"}
                onOpen={() => navigate(itemPath(item), { state: FROM_HOME })}
                end={!offered ? undefined : (
                  // Join turns into Joined where it sits (Swap); joining a rabble or starting one opens its page, where the
                  // moment plays on arrival (moment in the page's state).
                  <Swap id={item.joinedByYou ? "joined" : "join"} play={justJoined === item.id} enter={false} align="end">
                    {item.joinedByYou ? (
                      <JoinedChip fresh={justJoined === item.id} onSettled={() => setJustJoined((id) => id === item.id ? null : id)} />
                    ) : (
                      <Button variant="outline" aria-label={`${action}: ${item.title}`} onClick={() => {
                        // Signed out, the sign-in prompt asks first, and the user lands back here in Near you after Google.
                        if (item.kind === "Problem") {
                          guard({ action: startRabbleAction(item.id), after: "/#near-you" }, () => {
                            startRabble(item);
                            navigate(`/rabble/${item.id}`, { state: { ...FROM_HOME, offerReport: true, moment: "started" } satisfies CommunityEntry });
                          });
                          return;
                        }
                        guard({ action: joinAction({ kind: item.kind, id: item.id }), after: "/#near-you" }, () => {
                          setJustJoined(item.id);
                          join(item);
                          if (item.kind === "Rabble") navigate(itemPath(item), { state: { ...FROM_HOME, offerReport: true, moment: "joined" } satisfies CommunityEntry });
                        });
                      }}>{action}</Button>
                    )}
                  </Swap>
                )}
              />
            );
          })}
        </Feed>
      </section>

      {stillThere && <ProblemUpdateEditor open={addingUpdate} problemId={stillThere.id} onSave={confirmation.onSave} onClose={() => setAddingUpdate(false)} />}
      </>}
      <HomeScreenSteps open={stepsOpen} onClose={closeSteps} device={currentDevice()} />
    </Screen>
  );
}
