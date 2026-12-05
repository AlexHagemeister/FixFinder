import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import type { DataRouteName } from "../data/types.ts";
import { useReportFlow } from "../flow/flow-context.ts";
import { itemPath } from "../rabbles/items.ts";
import { communityPhotoCount, reportsLabel, useRabbleSession } from "../rabbles/RabbleSession.tsx";
import { formatDate } from "../rabbles/updates.ts";
import { joinAction, startRabbleAction } from "../signin/actions.ts";
import { useSignIn } from "../signin/SignIn.tsx";
import { SignInButton } from "../signin/SignInButton.tsx";
import {
  BrandRow, Button, Carousel, Chip, Display, Feed, FeedCard, Group, GroupRow, Highlight, Notice, ReportCard, Row, Rows, Screen,
  SectionHead, SeeAllCard, EmptyState,
} from "../ui/index.ts";
import { latestUpdate, ProblemUpdateEditor, UpdateAction, UpdateConfirmation, useUpdateConfirmation } from "./ProblemUpdates.tsx";
import { Unreachable } from "./Unreachable.tsx";
import type { OpenedFrom } from "./use-back.ts";

// Home: the first screen. The headline says what FixFinder is for; the camera button in the dock below starts a
// report (see TabScreens). Each report and problem opens its own page. The sections under it come from the shared demo
// data (RabbleSession): the user's latest reports (signed out, an empty state that invites sign-in); Near you, nearest
// first when the phone already allows location; and Is this still there?. Nothing shows until the data arrives, and
// when the Worker can't be reached the sections give way to a notice with Try again. Pages opened from Home say so on
// their Back button.
const FROM_HOME: OpenedFrom = { backLabel: "Home" };
const NEAR_YOU_ROUTES: ReadonlySet<DataRouteName> = new Set(["join", "startRabble", "startCampaign"]);
const UPDATE_ROUTES: ReadonlySet<DataRouteName> = new Set(["addUpdate", "undoUpdate"]);

export function Home() {
  const { notice } = useReportFlow();
  const { ready, unreachable, user, nearby, stillThere, latestReports, join, startRabble, filedReports, updates, refusal } = useRabbleSession();
  const { guard } = useSignIn();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const nearbySection = useRef<HTMLElement>(null);
  const [addingUpdate, setAddingUpdate] = useState(false);
  const stillThereId = stillThere?.id ?? "";
  const confirmation = useUpdateConfirmation(stillThereId, "home");
  // Once the newest update says it's fixed, the row says so instead of asking again (Nielsen 1).
  const stillThereFix = updates[stillThereId]?.[0]?.kind === "fixed" ? updates[stillThereId][0] : undefined;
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

      <section id="near-you" ref={nearbySection} aria-label="Near you">
        <SectionHead title="Near you" />
        {/* A refused join or start shows here, by the cards it came from (Nielsen 1). */}
        {refusal && NEAR_YOU_ROUTES.has(refusal.route) && <Notice>{refusal.message}</Notice>}
        {nearby.length === 0 && (
          <EmptyState icon="pin" title="Nothing near you yet">Report something broken, or start a campaign above.</EmptyState>
        )}
        <Feed label="Nearby problems, rabbles, and campaigns">
          {nearby.map((item) => {
            const action = item.kind === "Problem" ? "Start a rabble" : item.kind === "Rabble" ? "Join the rabble" : "Join campaign";
            return (
              <FeedCard
                key={item.id}
                kind={item.kind}
                reportedFixed={item.kind !== "Campaign" && updates[item.id]?.[0]?.kind === "fixed"}
                title={item.title}
                place={item.distanceMiles === undefined ? item.place : `${item.place} · ${item.distanceMiles} mi`}
                thumb={item.thumb}
                photos={communityPhotoCount(item, filedReports)}
                count={item.joined === undefined ? reportsLabel(item.reportCount ?? item.posts.length) : `${item.joined} joined`}
                countIcon={item.joined === undefined ? "list" : "user"}
                onOpen={() => navigate(itemPath(item), { state: FROM_HOME })}
                end={item.joinedByYou ? <span role="status"><Chip tone="ok" icon="check">Joined</Chip></span> : (
                  <Button variant="outline" aria-label={`${action}: ${item.title}`} onClick={() => {
                    // Signed out, the sign-in prompt asks first, and the user lands back here in Near you after Google.
                    if (item.kind === "Problem") {
                      guard({ action: startRabbleAction(item.id), after: "/#near-you" }, () => {
                        startRabble(item);
                        navigate(`/rabble/${item.id}`, { state: { ...FROM_HOME, offerReport: true } });
                      });
                      return;
                    }
                    guard({ action: joinAction({ kind: item.kind, id: item.id }), after: "/#near-you" }, () => {
                      join(item);
                      if (item.kind === "Rabble") navigate(itemPath(item), { state: { ...FROM_HOME, offerReport: true } });
                    });
                  }}>{action}</Button>
                )}
              />
            );
          })}
        </Feed>
      </section>

      {stillThere && <section aria-label="Is this still there?">
        <SectionHead title="Is this still there?" />
        {refusal && UPDATE_ROUTES.has(refusal.route) && <Notice>{refusal.message}</Notice>}
        <Rows>
          <Row
            title={stillThere.category}
            photo={stillThere.photo}
            meta={stillThereFix
              ? `${stillThere.location} · Reported fixed · ${formatDate(stillThereFix.updatedAt)}`
              : `${stillThere.location} · reported ${stillThere.when}`}
            onOpen={() => navigate(`/${stillThere.kind.toLowerCase()}/${stillThere.id}`, { state: FROM_HOME })}
            action={<UpdateAction saved={confirmation.saved} onAdd={() => setAddingUpdate(true)} onUndo={confirmation.undo} />}
          >
            {confirmation.saved && <UpdateConfirmation />}
          </Row>
        </Rows>
      </section>}
      {addingUpdate && stillThere && <ProblemUpdateEditor problemId={stillThere.id} onSave={confirmation.onSave} onClose={() => setAddingUpdate(false)} />}
      </>}
    </Screen>
  );
}
