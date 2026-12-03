import { useNavigate } from "react-router";
import { itemPath, SAMPLE_ITEMS } from "../rabbles/samples.ts";
import { Chip, Display, Feed, FeedCard, FeedStatus, Screen, Small } from "../ui/index.ts";

// My reports: one list, newest first, of your reports and the rabbles and campaigns you've joined (issue #44's
// mockup). Each card opens its page, with FixFinder's summary at the top. A report of yours that became a rabble shows
// as the rabble, tagged Your report, with its report status. Everything here is sample content for now and says so,
// quietly, so it doesn't stand out in a demo video.

export function MyReports() {
  const navigate = useNavigate();
  return (
    <Screen label="My reports">
      <div>
        <Display>My reports</Display>
        <Small>
          Yours, and what you've joined. Newest first. <Chip tone="sample">Sample</Chip>
        </Small>
      </div>
      <Feed label="Sample reports">
        {SAMPLE_ITEMS.map((item) => (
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
