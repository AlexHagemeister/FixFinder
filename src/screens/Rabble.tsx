import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import { useReportFlow } from "../flow/flow-context.ts";
import { useRabbleSession } from "../rabbles/RabbleSession.tsx";
import { findItem, isOwnReport, itemPath, type SampleItem } from "../rabbles/samples.ts";
import { keptSummary, summarize, type Summary } from "../rabbles/summarize-rabble.ts";
import {
  BackButton,
  Button,
  Chip,
  Fact,
  Notice,
  ReportPhoto,
  Row,
  Rows,
  Screen,
  SectionHead,
  Sheet,
  Small,
  StatusTimeline,
  StepList,
  TextArea,
  Title,
  TopBar,
  type FeedKind,
  type IconName,
} from "../ui/index.ts";
import { PhotoInput } from "./PhotoInput.tsx";
import { useBack } from "./use-back.ts";

// The page for one rabble, campaign, or problem, opened from My reports or from Home's Problems near you and Is this
// still there?. Back goes to whichever opened it.
// Laid out like Report detail: the photo large, the title, and where it stands with whoever is responsible. Then
// FixFinder's one-sentence summary of what members wrote, so nobody has to read every post to see what it's about,
// and the posts, so the summary can be checked against its source (VISION invariant 4). Runs on sample content and a
// stand-in summarizer for now.

const WORDS: Record<FeedKind, { heading: string; posts: string; post: string; status: string; join?: string }> = {
  Rabble: { heading: "What people are reporting", posts: "Reports", post: "report", status: "Report status", join: "Join the rabble" },
  Campaign: { heading: "What people want", posts: "Why people joined", post: "note", status: "Campaign status", join: "Join campaign" },
  Problem: { heading: "What this report says", posts: "Report", post: "report", status: "Report status" },
};

// A large icon beside each of the summary's points, so they read at a glance instead of as a block of text.
const POINT_ICON: Record<string, IconName> = {
  "Why it matters": "alert",
  "Also mentioned": "message",
  "How long": "clock",
  "Most asked for": "star",
  "Who it helps": "user",
  "Momentum": "trend",
  "Where it stands": "check",
};

const PHOTO_URL = /^(\/|data:|blob:|https?:)/;

function useSummary(item: SampleItem, fail: boolean) {
  const [summary, setSummary] = useState<Summary | "working" | undefined>(() => keptSummary(item));
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (keptSummary(item)) return;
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

function SummarySection({ item, fail }: { item: SampleItem; fail: boolean }) {
  const { summary, retry } = useSummary(item, fail);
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
      {/* The headline reads as body text, not a heading. Who drafted it sits under the points, apart from them. */}
      {done && (
        <div>
          <p className="summary-headline">{done.headline}</p>
          <div className="summary-points">
            {done.points.map((point) => (
              <Fact key={point.label} icon={POINT_ICON[point.label] ?? "list"} label={point.label}>
                {point.text}
              </Fact>
            ))}
          </div>
          <div className="summary-drafted">
            <Small>Drafted by FixFinder from {posts}.</Small>
          </div>
        </div>
      )}
    </section>
  );
}

export function CommunityPage({ kind }: { kind: FeedKind }) {
  const { id } = useParams();
  const { state } = useLocation();
  const { startedRabbles } = useRabbleSession();
  const started = startedRabbles.find((item) => item.id === id);
  if (kind === "Problem" && started) return <Navigate to={itemPath(started)} state={state} replace />;

  const item = kind === "Rabble" && started ? started : findItem(kind, id);
  if (!item) return <Navigate to="/reports" replace />;
  return <CommunityDetail key={`${item.kind}/${item.id}`} item={item} startingNote={kind === "Rabble" ? started?.startingNote : undefined} />;
}

function CommunityDetail({ item, startingNote }: { item: SampleItem; startingNote?: { text: string; when: string } }) {
  const [params] = useSearchParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const back = useBack("My reports", "/reports");
  const { startRabble } = useRabbleSession();
  const { startReport } = useReportFlow();
  const photoInput = useRef<HTMLInputElement>(null);
  const [joined, setJoined] = useState(item.joinedByYou);
  const [starting, setStarting] = useState(false);
  const [note, setNote] = useState("");
  const formId = useId();

  function closeStart() {
    setStarting(false);
    setNote("");
  }

  function confirmStart(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = note.trim();
    if (!text) return;
    startRabble(item, text);
    navigate(`/rabble/${item.id}`, { state, replace: true });
  }

  const words = WORDS[item.kind];
  const people = (item.joined ?? 0) + (joined && !item.joinedByYou ? 1 : 0);

  // One step forward at the bottom: join it, or once in a rabble, file your own report. A problem can become a rabble.
  let action = null;
  if (!joined && words.join) action = <Button icon="plus" onClick={() => setJoined(true)}>{words.join}</Button>;
  else if (item.kind === "Rabble" && !item.yourReportStatus) {
    action = (
      <Button icon="camera" onClick={() => startingNote ? photoInput.current?.click() : navigate("/")}>
        File your own report
      </Button>
    );
  }
  else if (item.kind === "Problem" && !isOwnReport(item) && item.status !== "Fixed") {
    action = <Button icon="plus" onClick={() => setStarting(true)}>Start a rabble</Button>;
  }

  return (
    <Screen label={item.kind} actions={action ?? undefined}>
      <TopBar>
        <BackButton onClick={back.go}>{back.label}</BackButton>
      </TopBar>
      <ReportPhoto
        src={PHOTO_URL.test(item.thumb) ? item.thumb : undefined}
        photos={item.photos}
        icon={item.thumb === "pin" ? "pin" : "camera"}
        word={item.thumb === "pin" ? item.place : item.thumb}
        after={item.fixed?.photo}
      />
      {/* Every tag together above the title, then the title on its own line, so none is left alone on a row. */}
      <div className="ui-title-head">
        <div className="ui-title-row">
          <Chip tone="kind">{item.kind}</Chip>
          {item.posts.some((post) => post.yours) && <Chip tone="yours">Your report</Chip>}
          {joined && (
            <Chip tone="ok" icon="check">
              Joined
            </Chip>
          )}
        </div>
        <Title>{item.title}</Title>
        <Small>
          <span role={startingNote ? "status" : undefined}>
            {item.place} · {item.joined === undefined ? `${item.posts.length} report` : `${people} joined`}
          </span>
        </Small>
      </div>
      <section aria-label={words.status}>
        <SectionHead title={words.status} />
        <StatusTimeline
          status={item.status}
          people={item.joined === undefined ? 1 : people}
          verb={item.kind === "Campaign" ? "joined" : "reported"}
          sent={`Sent to ${item.responsibleParty} · ${item.posts[0].when}`}
          lastReported={`Last ${item.kind === "Campaign" ? "joined" : "reported"} ${item.posts[item.posts.length - 1].when}`}
          fixed={item.fixed && `${item.fixed.by} reported it fixed · ${item.fixed.when}`}
        />
      </section>
      {startingNote ? (
        <section aria-label="What you saw">
          <SectionHead title="What you saw" />
          <Rows>
            <Row title="You" action={<Small>{startingNote.when}</Small>}>
              <p className="post-text">{startingNote.text}</p>
            </Row>
          </Rows>
        </section>
      ) : <SummarySection item={item} fail={params.get("summary") === "fail"} />}
      <section className="posts" aria-labelledby="posts-title">
        <SectionHead title={<span id="posts-title">{words.posts}</span>} end={item.posts.length} />
        <Rows>
          {item.posts.map((post) => (
            <Row
              key={post.when + post.text}
              title={post.yours ? (item.kind === "Campaign" ? "You" : "Your report") : (post.name ?? "A member")}
              action={<Small>{post.when}</Small>}
            >
              <p className="post-text">{post.text}</p>
            </Row>
          ))}
        </Rows>
      </section>
      {startingNote && <PhotoInput ref={photoInput} onPick={startReport} />}
      <Sheet
        open={starting}
        onClose={closeStart}
        title="Start a rabble"
        actions={(
          <>
            <Button type="submit" form={formId} disabled={!note.trim()}>Start a rabble</Button>
            <Button variant="text" onClick={closeStart}>Cancel</Button>
          </>
        )}
      >
        <form id={formId} onSubmit={confirmStart}>
          <label className="ui-field-label" htmlFor={`${formId}-note`}>What do you see?</label>
          <TextArea id={`${formId}-note`} value={note} onChange={(event) => setNote(event.target.value)} rows={2} required />
        </form>
        <Small>Your note stays in FixFinder.</Small>
      </Sheet>
    </Screen>
  );
}
