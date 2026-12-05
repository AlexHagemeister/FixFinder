import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { useReportFlow } from "../flow/flow-context.ts";
import { communityPhotoCount, useRabbleSession } from "../rabbles/RabbleSession.tsx";
import { itemPath, NEARBY_ITEMS } from "../rabbles/samples.ts";
import { formatDate } from "../rabbles/updates.ts";
import {
  BrandRow, Button, Carousel, Chip, Display, Feed, FeedCard, Highlight, Notice, ReportCard, Row, Rows, Screen, SectionHead,
  SeeAllCard,
} from "../ui/index.ts";
import { ProblemUpdateEditor, UpdateAction, UpdateConfirmation, updatePreview, useUpdateConfirmation } from "./ProblemUpdates.tsx";
import { SAMPLE_REPORTS, SAMPLE_STILL_THERE, submittedLine } from "./samples.ts";
import type { OpenedFrom } from "./use-back.ts";

// Home: the first screen. The headline says what FixFinder is for; the camera button in the dock below starts a
// report (see TabScreens). Each report and problem opens its own page. The sections under it are sample content from the design-system prototype
// (design/system/prototype.html). The buttons answer a tap so the sections feel real, but nothing is saved or sent.
// Pages opened from Home say so on their Back button.
const FROM_HOME: OpenedFrom = { backLabel: "Home" };

export function Home() {
  const { notice } = useReportFlow();
  const { activity, join, startRabble, filedReports, updates } = useRabbleSession();
  const nearby = [
    ...activity.filter((item) => item.startedCampaign),
    ...NEARBY_ITEMS.map((item) => activity.find((entry) => entry.id === item.id) ?? item),
  ];
  const stillThereKind = activity.some((item) => item.id === SAMPLE_STILL_THERE.id) ? "rabble" : "problem";
  const navigate = useNavigate();
  const { hash } = useLocation();
  const nearbySection = useRef<HTMLElement>(null);
  const [addingUpdate, setAddingUpdate] = useState(false);
  const confirmation = useUpdateConfirmation(SAMPLE_STILL_THERE.id, "home");
  // Once the newest update says it's fixed, the row says so instead of asking again (Nielsen 1).
  const stillThereFix = updates[SAMPLE_STILL_THERE.id]?.[0]?.kind === "fixed" ? updates[SAMPLE_STILL_THERE.id][0] : undefined;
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

      <section className="ui-bleed" aria-label="Your latest reports">
        <SectionHead title="Your latest reports" />
        <Carousel>
          {[...filedReports, ...SAMPLE_REPORTS].map((report) => {
            const update = updates[report.problemId ?? report.id]?.[0];
            return (
              <ReportCard
                key={report.id}
                title={report.category}
                place={report.location}
                photo={report.photo}
                line={update ? updatePreview(update) : submittedLine(report)}
                update={update && {
                  byline: `${update.author} · ${formatDate(update.updatedAt)}`,
                  fixed: update.kind === "fixed",
                }}
                onClick={() => navigate(`/reports/${report.id}`, { state: FROM_HOME })}
              />
            );
          })}
          <SeeAllCard to="/reports">See all your reports</SeeAllCard>
        </Carousel>
      </section>

      <section id="near-you" ref={nearbySection} aria-label="Near you">
        <SectionHead title="Near you" end={<Chip tone="sample">Sample</Chip>} />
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
                count={item.joined === undefined ? "1 report" : `${item.joined} joined`}
                countIcon={item.joined === undefined ? "list" : "user"}
                onOpen={() => navigate(itemPath(item), { state: FROM_HOME })}
                end={item.joinedByYou ? <span role="status"><Chip tone="ok" icon="check">Joined</Chip></span> : (
                  <Button variant="outline" aria-label={`${action}: ${item.title}`} onClick={() => {
                    if (item.kind === "Problem") {
                      startRabble(item);
                      navigate(`/rabble/${item.id}`, { state: { ...FROM_HOME, offerReport: true } });
                      return;
                    }
                    join(item);
                    if (item.kind === "Rabble") navigate(itemPath(item), { state: { ...FROM_HOME, offerReport: true } });
                  }}>{action}</Button>
                )}
              />
            );
          })}
        </Feed>
      </section>

      <section aria-label="Is this still there?">
        <SectionHead title="Is this still there?" />
        <Rows>
          <Row
            title={SAMPLE_STILL_THERE.category}
            photo={SAMPLE_STILL_THERE.photo}
            meta={stillThereFix
              ? `${SAMPLE_STILL_THERE.location} · ${stillThereFix.author === "You" ? "You reported it fixed" : "Reported fixed"} · ${formatDate(stillThereFix.updatedAt)}`
              : `${SAMPLE_STILL_THERE.location} · reported ${SAMPLE_STILL_THERE.when}`}
            onOpen={() => navigate(`/${stillThereKind}/${SAMPLE_STILL_THERE.id}`, { state: FROM_HOME })}
            action={<UpdateAction saved={confirmation.saved} onAdd={() => setAddingUpdate(true)} onUndo={confirmation.undo} />}
          >
            {confirmation.saved && <UpdateConfirmation />}
          </Row>
        </Rows>
      </section>
      {addingUpdate && <ProblemUpdateEditor problemId={SAMPLE_STILL_THERE.id} onSave={confirmation.onSave} onClose={() => setAddingUpdate(false)} />}
      <section aria-label="Start a campaign">
        <Button variant="text" onClick={() => navigate("/campaign/new", { state: FROM_HOME })}>Start a campaign</Button>
      </section>
    </Screen>
  );
}
