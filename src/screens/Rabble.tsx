import { useEffect, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import { useReportFlow } from "../flow/flow-context.ts";
import { useRabbleSession } from "../rabbles/RabbleSession.tsx";
import { findItem, isOwnReport, type SampleItem } from "../rabbles/samples.ts";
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
  Thumb,
  Title,
  TopBar,
  type FeedKind,
  type IconName,
} from "../ui/index.ts";
import { PhotoInput } from "./PhotoInput.tsx";
import { useBack, type OpenedFrom } from "./use-back.ts";

type CommunityEntry = Partial<OpenedFrom> & { offerReport?: boolean };

// The page for one rabble, campaign, or problem, opened from My reports or from Home's Near you and Is this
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
  const { activity } = useRabbleSession();
  const entry = activity.find((item) => item.id === id);
  // An earlier link to a problem still opens its detail after the problem becomes a rabble.
  const item = entry?.kind === kind || (kind === "Problem" && entry?.kind === "Rabble") ? entry : findItem(kind, id);
  if (!item) return <Navigate to="/reports" replace />;
  return <CommunityDetail key={`${kind}/${item.id}`} item={item} />;
}

function CommunityDetail({ item }: { item: SampleItem }) {
  const [params] = useSearchParams();
  const location = useLocation();
  const state = location.state as CommunityEntry | null;
  const navigate = useNavigate();
  const back = useBack("My reports", "/reports");
  const { startRabble, join } = useRabbleSession();
  const { startReport } = useReportFlow();
  const photoInput = useRef<HTMLInputElement>(null);
  const photoLoad = useRef<AbortController | null>(null);
  const [offerReport, setOfferReport] = useState(Boolean(state?.offerReport));
  const [choosingPhoto, setChoosingPhoto] = useState(false);
  const [rabblePhotoStatus, setRabblePhotoStatus] = useState<"loading" | "failed" | null>(null);
  const reportLocation = item.locationDetail && { location: item.place, detail: item.locationDetail };
  const rabblePhoto = PHOTO_URL.test(item.thumb) ? item.thumb : undefined;

  useEffect(() => () => photoLoad.current?.abort(), []);

  function closeReportPrompt() {
    setOfferReport(false);
    if (state?.offerReport) navigate(location.pathname, { state: { backLabel: state.backLabel }, replace: true });
  }

  function closePhotoChoice() {
    photoLoad.current?.abort();
    photoLoad.current = null;
    setRabblePhotoStatus(null);
    setChoosingPhoto(false);
  }

  function startRabbleReport(file: File, usesRabblePhoto = false) {
    if (reportLocation) startReport(file, { location: reportLocation, description: item.title, usesRabblePhoto });
  }

  async function useRabblePhoto() {
    if (!rabblePhoto || photoLoad.current) return;
    const controller = new AbortController();
    photoLoad.current = controller;
    setRabblePhotoStatus("loading");
    try {
      const response = await fetch(rabblePhoto, { signal: controller.signal });
      if (!response.ok) throw new Error("Photo unavailable");
      const blob = await response.blob();
      if (!blob.type.startsWith("image/")) throw new Error("Photo unavailable");
      if (controller.signal.aborted) return;
      const filename = new URL(rabblePhoto, window.location.href).pathname.split("/").pop() || "rabble-photo";
      startRabbleReport(new File([blob], filename, { type: blob.type }), true);
    } catch {
      if (!controller.signal.aborted) setRabblePhotoStatus("failed");
    } finally {
      if (photoLoad.current === controller) photoLoad.current = null;
    }
  }

  const words = WORDS[item.kind];

  // One step forward at the bottom: join it, or once in a rabble, file your own report. A problem can become a rabble.
  let action = null;
  if (!item.joinedByYou && words.join) action = (
    <Button icon="plus" onClick={() => {
      join(item);
      if (item.kind === "Rabble") setOfferReport(true);
    }}>{words.join}</Button>
  );
  else if (item.kind === "Rabble" && !item.yourReportStatus && reportLocation) {
    action = (
      <Button icon="camera" onClick={() => setChoosingPhoto(true)}>
        File your own report
      </Button>
    );
  }
  else if (item.kind === "Problem" && !isOwnReport(item) && item.status !== "Fixed") {
    action = <Button icon="plus" onClick={() => {
      startRabble(item);
      navigate(`/rabble/${item.id}`, { state: { backLabel: state?.backLabel, offerReport: true }, replace: true });
    }}>Start a rabble</Button>;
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
          {item.joinedByYou && (
            <Chip tone="ok" icon="check">
              Joined
            </Chip>
          )}
        </div>
        <Title>{item.title}</Title>
        <Small>
          {item.place} · {item.joined === undefined ? `${item.posts.length} report` : `${item.joined} joined`}
        </Small>
      </div>
      {item.status && item.responsibleParty && <section aria-label={words.status}>
        <SectionHead title={words.status} />
        <StatusTimeline
          status={item.status}
          people={item.joined === undefined ? 1 : item.joined}
          verb={item.kind === "Campaign" ? "joined" : "reported"}
          sent={`Sent to ${item.responsibleParty} · ${item.posts[0].when}`}
          lastReported={`Last ${item.kind === "Campaign" ? "joined" : "reported"} ${item.posts[item.posts.length - 1].when}`}
          fixed={item.fixed && `${item.fixed.by} reported it fixed · ${item.fixed.when}`}
        />
      </section>}
      {item.posts.length > 0 && <SummarySection item={item} fail={params.get("summary") === "fail"} />}
      {item.posts.length > 0 && <section className="posts" aria-labelledby="posts-title">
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
      </section>}
      {item.kind === "Rabble" && <PhotoInput ref={photoInput} onPick={(file) => startRabbleReport(file)} />}
      <Sheet open={offerReport && Boolean(reportLocation)} onClose={closeReportPrompt} title="File your own report?" actions={(
        <>
          <Button onClick={() => {
            closeReportPrompt();
            setChoosingPhoto(true);
          }}>File a report</Button>
          <Button variant="text" onClick={closeReportPrompt}>Not now</Button>
        </>
      )}>
        <Small>You’ve joined the rabble.</Small>
      </Sheet>
      <Sheet open={choosingPhoto} onClose={closePhotoChoice} title="Photo for your report" actions={(
        <>
          {rabblePhoto && (
            <Button onClick={() => void useRabblePhoto()} disabled={rabblePhotoStatus === "loading"}>
              {rabblePhotoStatus === "loading" ? "Opening photo…" : "Use the rabble’s photo"}
            </Button>
          )}
          <Button variant={rabblePhoto ? "text" : "primary"} onClick={() => photoInput.current?.click()} disabled={rabblePhotoStatus === "loading"}>Take a new photo</Button>
          <Button variant="text" onClick={closePhotoChoice}>Cancel</Button>
        </>
      )}>
        <Small>{item.title} · {item.place}</Small>
        {rabblePhoto && <Thumb src={rabblePhoto} alt="Photo from the rabble" />}
        {rabblePhotoStatus === "failed" && <Notice>FixFinder couldn’t open the rabble’s photo. Try again or take a new one.</Notice>}
      </Sheet>
    </Screen>
  );
}
