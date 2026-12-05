import { useNavigate } from "react-router";
import { communityPhotoCount, useRabbleSession } from "../rabbles/RabbleSession.tsx";
import { itemPath, SAMPLE_ITEMS } from "../rabbles/samples.ts";
import { reportStatus } from "../rabbles/updates.ts";
import { Chip, Display, Feed, FeedCard, FeedStatus, Screen } from "../ui/index.ts";

// My reports: one list, newest first, of your reports and the rabbles and campaigns you've joined (issue #44's
// mockup). Each card opens its page, with FixFinder's summary at the top. A report of yours that became a rabble shows
// as the rabble, tagged Your report, with its report status. Everything here is sample content for now and says so,
// quietly, so it doesn't stand out in a demo video.

export function MyReports() {
  const navigate = useNavigate();
  const { activity, filedReports, updates } = useRabbleSession();
  const items = [...activity, ...SAMPLE_ITEMS.filter((item) => !activity.some((entry) => entry.id === item.id))];
  return (
    <Screen label="My reports">
      <div className="ui-title-row">
        <Display>My reports</Display>
        <Chip tone="sample">Sample</Chip>
      </div>
      <Feed label="Sample reports">
        {items.map((item) => {
          const hasReport = item.posts.some((post) => post.yours) || filedReports.some((report) => report.problemId === item.id);
          return (
          <FeedCard
            key={item.id}
            kind={item.kind}
            yours={hasReport}
            title={item.title}
            place={item.place}
            thumb={item.thumb}
            photos={communityPhotoCount(item, filedReports)}
            count={item.joined === undefined ? `${item.posts.length} report` : `${item.joined} joined`}
            countIcon={item.joined === undefined ? "list" : "user"}
            end={hasReport ? <FeedStatus status={reportStatus(updates[item.id] ?? [])} /> : item.joinedByYou ? <Chip tone="ok" icon="check">Joined</Chip> : undefined}
            onOpen={() => navigate(itemPath(item))}
          />
          );
        })}
      </Feed>
    </Screen>
  );
}
