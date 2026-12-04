import { useNavigate } from "react-router";
import { useRabbleSession } from "../rabbles/RabbleSession.tsx";
import { itemPath, SAMPLE_ITEMS } from "../rabbles/samples.ts";
import { Chip, Display, Feed, FeedCard, FeedStatus, Screen } from "../ui/index.ts";

// My reports: one list, newest first, of your reports and the rabbles and campaigns you've joined (issue #44's
// mockup). Each card opens its page, with FixFinder's summary at the top. A report of yours that became a rabble shows
// as the rabble, tagged Your report, with its report status. Everything here is sample content for now and says so,
// quietly, so it doesn't stand out in a demo video.

export function MyReports() {
  const navigate = useNavigate();
  const { activity } = useRabbleSession();
  const items = [...activity, ...SAMPLE_ITEMS.filter((item) => !activity.some((entry) => entry.id === item.id))];
  return (
    <Screen label="My reports">
      <div className="ui-title-row">
        <Display>My reports</Display>
        <Chip tone="sample">Sample</Chip>
      </div>
      <Feed label="Sample reports">
        {items.map((item) => (
          <FeedCard
            key={item.id}
            kind={item.kind}
            yours={item.posts.some((post) => post.yours)}
            title={item.title}
            place={item.place}
            thumb={item.thumb}
            photos={item.photos}
            count={item.joined === undefined ? `${item.posts.length} report` : `${item.joined} joined`}
            countIcon={item.joined === undefined ? "list" : "user"}
            end={item.yourReportStatus ? <FeedStatus status={item.yourReportStatus} /> : item.joinedByYou ? <Chip tone="ok" icon="check">Joined</Chip> : undefined}
            onOpen={() => navigate(itemPath(item))}
          />
        ))}
      </Feed>
    </Screen>
  );
}
