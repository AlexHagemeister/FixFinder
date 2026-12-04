import { useState } from "react";
import { useNavigate } from "react-router";
import { useReportFlow } from "../flow/flow-context.ts";
import { useRabbleSession } from "../rabbles/RabbleSession.tsx";
import {
  BrandRow, Button, ButtonPair, Carousel, Display, Highlight, Notice, ReportCard, Row, Rows, Screen, SectionHead,
  SeeAllCard, Small,
} from "../ui/index.ts";
import { SAMPLE_NEARBY, SAMPLE_REPORTS, SAMPLE_STILL_THERE, statusLine } from "./samples.ts";
import type { OpenedFrom } from "./use-back.ts";

// Home: the first screen. The headline says what FixFinder is for; the camera button in the dock below starts a
// report (see TabScreens). Each report and problem opens its own page. The sections under it are sample content from the design-system prototype
// (design/system/prototype.html). The buttons answer a tap so the sections feel real, but nothing is saved or sent.
// Pages opened from Home say so on their Back button.
const FROM_HOME: OpenedFrom = { backLabel: "Home" };

export function Home() {
  const { notice } = useReportFlow();
  const { startedRabbles } = useRabbleSession();
  const stillThereKind = startedRabbles.some((item) => item.id === SAMPLE_STILL_THERE.id) ? "rabble" : "problem";
  const navigate = useNavigate();
  const [followed, setFollowed] = useState<Record<string, boolean>>({});
  const [stillAnswer, setStillAnswer] = useState<string | null>(null);

  return (
    <Screen label="Home">
      <BrandRow />
      <div className="ui-title-head">
        <Display size="hero">
          See something <Highlight>broken?</Highlight>
        </Display>
        {notice && <Notice>{notice}</Notice>}
      </div>

      <section className="ui-bleed" aria-label="Your latest report">
        <SectionHead title="Your latest report" />
        <Carousel>
          {SAMPLE_REPORTS.map((report) => (
            <ReportCard
              key={report.id}
              title={report.category}
              place={report.location}
              photo={report.photo}
              status={report.status}
              line={statusLine(report)}
              onClick={() => navigate(`/reports/${report.id}`, { state: FROM_HOME })}
            />
          ))}
          <SeeAllCard to="/reports">See all your reports</SeeAllCard>
        </Carousel>
      </section>

      <section aria-label="Problems near you">
        <SectionHead title="Problems near you" />
        <Rows>
          {SAMPLE_NEARBY.map((problem) => {
            const on = followed[problem.category] ?? false;
            return (
              <Row
                key={problem.id}
                title={problem.category}
                onOpen={() => navigate(`/${problem.kind.toLowerCase()}/${problem.id}`, { state: FROM_HOME })}
                meta={
                  <>
                    {problem.location}
                    <br />
                    Reported by {problem.people} people · {problem.when}
                  </>
                }
                action={
                  <Button
                    variant="outline"
                    icon={on ? "check" : "plus"}
                    on={on}
                    aria-label={`${on ? "Following" : "Follow"} ${problem.category}`}
                    onClick={() => setFollowed((current) => ({ ...current, [problem.category]: !on }))}
                  >
                    {on ? "Following" : "Follow"}
                  </Button>
                }
              />
            );
          })}
        </Rows>
      </section>

      <section aria-label="Is this still there?">
        <SectionHead title="Is this still there?" />
        <Rows>
          <Row
            title={SAMPLE_STILL_THERE.category}
            meta={`${SAMPLE_STILL_THERE.location} · reported ${SAMPLE_STILL_THERE.when}`}
            onOpen={() => navigate(`/${stillThereKind}/${SAMPLE_STILL_THERE.id}`, { state: FROM_HOME })}
          >
            {stillAnswer ? (
              <Small>
                <span role="status">Thanks for checking.</span>
              </Small>
            ) : (
              <ButtonPair>
                <Button variant="outline" icon="check" wide onClick={() => setStillAnswer("still there")}>
                  Still there
                </Button>
                <Button variant="outline" icon="x" wide onClick={() => setStillAnswer("it is gone")}>
                  It is gone
                </Button>
              </ButtonPair>
            )}
          </Row>
        </Rows>
      </section>
    </Screen>
  );
}
