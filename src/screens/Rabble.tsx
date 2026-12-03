import { useEffect, useState } from "react";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router";
import { findItem, type SampleItem } from "../rabbles/samples.ts";
import { keptSummary, summarize, type Summary } from "../rabbles/summarize-rabble.ts";
import {
  BackButton,
  Button,
  Chip,
  FeedCard,
  FeedStatus,
  Field,
  Notice,
  Quote,
  Row,
  Rows,
  Screen,
  SectionHead,
  Small,
  StepList,
  TopBar,
  Value,
  type FeedKind,
} from "../ui/index.ts";

// The page for one rabble, campaign, or problem, opened from My reports (later also from Home's Near you feed, #44).
// It opens with the same card the feed shows, then FixFinder's summary of what members wrote, so nobody has to read
// every post to see what it's about. The posts follow, so the summary can be checked against its source (VISION
// invariant 4). Runs on sample content and a stand-in summarizer for now.

const WORDS: Record<FeedKind, { heading: string; posts: string; post: string; join?: string }> = {
  Rabble: { heading: "What people are reporting", posts: "Reports", post: "report", join: "Join the rabble" },
  Campaign: { heading: "What people want", posts: "Why people joined", post: "note", join: "Join campaign" },
  Problem: { heading: "What this report says", posts: "Report", post: "report" },
};

function useSummary(item: SampleItem | undefined, fail: boolean) {
  const [summary, setSummary] = useState<Summary | "working" | undefined>(() => (item ? keptSummary(item) : undefined));
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!item || keptSummary(item)) return;
    let current = true;
    setSummary("working");
    // A retry after a failure asks for real, so the failed state can be shown and then recovered from.
    summarize(item, { fail: fail && attempt === 0 }).then((answer) => current && setSummary(answer));
    return () => {
      current = false;
    };
  }, [item, fail, attempt]);
  return { summary, retry: () => setAttempt((n) => n + 1) };
}

function SummarySection({ item, summary, retry }: { item: SampleItem; summary: Summary | "working" | undefined; retry: () => void }) {
  const words = WORDS[item.kind];
  const count = item.posts.length;
  const posts = `${count} ${count === 1 ? words.post : `${words.post}s`}`;
  const done = summary !== "working" && summary?.outcome === "summarized" ? summary : undefined;
  return (
    <section aria-labelledby="summary-title" aria-busy={summary === "working"}>
      <SectionHead title={<span id="summary-title">{words.heading}</span>} end={done?.sample ? <Chip tone="sample">Sample</Chip> : undefined} />
      {(summary === "working" || summary === undefined) && (
        <StepList label="Summarizing" steps={[{ title: `Reading ${posts}`, detail: "FixFinder is summing up what members wrote.", status: "current" }]} />
      )}
      {summary !== "working" && summary?.outcome === "unreachable" && (
        <div>
          <Notice>FixFinder couldn't sum this up right now. Everything members wrote is still below.</Notice>
          <Button variant="outline" icon="retry" onClick={retry}>
            Try again
          </Button>
        </div>
      )}
      {done && (
        <div>
          <Value>{done.headline}</Value>
          <Small>Drafted by FixFinder from {posts}. Check {count === 1 ? "it" : "them"} below.</Small>
          {done.points.map((point) => (
            <Field key={point.label} label={point.label}>
              {point.text}
            </Field>
          ))}
        </div>
      )}
    </section>
  );
}

export function CommunityPage({ kind }: { kind: FeedKind }) {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const found = findItem(kind, id);
  const [joined, setJoined] = useState(found?.joinedByYou ?? false);
  const { summary, retry } = useSummary(found, params.get("summary") === "fail");

  if (!found) return <Navigate to="/reports" replace />;
  const item = found;
  const words = WORDS[item.kind];
  const people = (item.joined ?? 0) + (joined && !item.joinedByYou ? 1 : 0);

  // One step forward at the bottom: join it, or once in a rabble, file your own report. A problem can become a rabble.
  let action = null;
  if (!joined && words.join) action = <Button icon="plus" onClick={() => setJoined(true)}>{words.join}</Button>;
  else if (item.kind === "Rabble" && !item.yourReportStatus) action = <Button icon="camera" onClick={() => navigate("/")}>File your own report</Button>;
  else if (item.kind === "Problem" && item.yourReportStatus !== "Resolved") action = <Button icon="plus">Start a rabble</Button>;

  return (
    <Screen label={item.kind} actions={action ?? undefined}>
      <TopBar>
        <BackButton onClick={() => navigate("/reports")}>My reports</BackButton>
      </TopBar>
      <FeedCard
        header
        kind={item.kind}
        yours={item.posts.some((post) => post.yours)}
        title={item.title}
        place={item.place}
        thumb={item.thumb}
        photos={item.photos}
        count={item.joined === undefined ? `${item.posts.length} report` : `${people} joined`}
        countIcon={item.joined === undefined ? "list" : "user"}
        end={item.yourReportStatus ? <FeedStatus status={item.yourReportStatus} /> : joined ? <Chip tone="ok" icon="check">Joined</Chip> : undefined}
      />
      <SummarySection item={item} summary={summary} retry={retry} />
      <section aria-labelledby="posts-title">
        <SectionHead title={<span id="posts-title">{words.posts}</span>} end={item.posts.length} />
        <Rows>
          {item.posts.map((post) => (
            <Row key={post.when + post.text} title={post.yours ? (item.kind === "Campaign" ? "You" : "Your report") : "A member"} action={<Small>{post.when}</Small>}>
              <Quote>{post.text}</Quote>
            </Row>
          ))}
        </Rows>
      </section>
    </Screen>
  );
}
