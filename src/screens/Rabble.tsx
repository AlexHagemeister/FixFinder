import { useEffect, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import { useReportFlow } from "../flow/flow-context.ts";
import { communityPhotoCount, reportsLabel, useRabbleSession, type SessionItem } from "../rabbles/RabbleSession.tsx";
import { isOwnReport } from "../rabbles/samples.ts";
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
  StepList,
  Thumb,
  Title,
  TopBar,
  type FeedKind,
  type IconName,
} from "../ui/index.ts";
import { PhotoInput } from "./PhotoInput.tsx";
import { ProblemUpdateStatus } from "./ProblemUpdates.tsx";
import { CampaignCommentEditor, CampaignComments } from "./CampaignComments.tsx";
import { submittedLine } from "./samples.ts";
import { afterPhoto, formatDate, reportedFixed } from "../rabbles/updates.ts";
import { useBack, type OpenedFrom } from "./use-back.ts";
import { joinAction, startRabbleAction } from "../signin/actions.ts";
import { useSignIn } from "../signin/SignIn.tsx";

type CommunityEntry = Partial<OpenedFrom> & { offerReport?: boolean };

// The page for one rabble, campaign, or problem, opened from My reports or from Home's Near you and Is this
// still there?. Back goes to whichever opened it.
// Laid out like Report detail: the photo large, the title, and where it stands with whoever is responsible. Then
// FixFinder's one-sentence summary of what members wrote, so nobody has to read every post to see what it's about,
// and the posts, so the summary can be checked against its source (VISION invariant 4). The item comes from the shared
// demo data (RabbleSession), or from the samples when the Worker can't be reached; the summary is still a stand-in,
// so it carries a Sample chip.

const WORDS: Record<FeedKind, { heading: string; posts: string; post: string; join?: string }> = {
  Rabble: { heading: "What people are reporting", posts: "Reports", post: "report", join: "Join the rabble" },
  Campaign: { heading: "What people want", posts: "Comments", post: "comment", join: "Join campaign" },
  Problem: { heading: "What this report says", posts: "Report", post: "report" },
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

function useSummary(item: SessionItem, fail: boolean) {
  const [summary, setSummary] = useState<Summary | "working" | undefined>(() => keptSummary(item));
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    // A kept summary shows straight away, with its Momentum from the item as it is now (after a join, say).
    const done = keptSummary(item);
    if (done) {
      setSummary(done);
      return;
    }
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

function SummarySection({ item, fail }: { item: SessionItem; fail: boolean }) {
  const { summary, retry } = useSummary(item, fail);
  const words = WORDS[item.kind];
  const count = item.posts.length;
  const posts = `${count} ${count === 1 ? words.post : `${words.post}s`}`;
  const done = summary !== "working" && summary?.outcome === "summarized" ? summary : undefined;
  // The summary reads members' posts, not problem updates. Once the newest update says it's fixed, How long would
  // still describe a problem that's there, so it's left out rather than contradict Report status (Nielsen 1).
  const { updates } = useRabbleSession();
  const fixed = reportedFixed(updates[item.id] ?? []);
  const points = done?.points.filter((point) => !(fixed && point.label === "How long")) ?? [];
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
            {points.map((point) => (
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
  const { findItem } = useRabbleSession();
  // An earlier link to a problem still opens its detail after the problem becomes a rabble.
  const item = findItem(kind, id);
  if (item === "loading") return <Screen label="Loading"><Small><span role="status">Loading…</span></Small></Screen>;
  if (!item) return <Navigate to="/reports" replace />;
  return <CommunityDetail key={`${kind}/${item.id}`} item={item} />;
}

function CommunityDetail({ item }: { item: SessionItem }) {
  const [params] = useSearchParams();
  const location = useLocation();
  const state = location.state as CommunityEntry | null;
  const navigate = useNavigate();
  const back = useBack("My reports", "/reports");
  const { startRabble, join, filedReports, updates, refusal } = useRabbleSession();
  const { guard } = useSignIn();
  const ownReports = filedReports.filter((report) => report.problemId === item.id);
  const { startReport } = useReportFlow();
  const photoInput = useRef<HTMLInputElement>(null);
  const photoLoad = useRef<AbortController | null>(null);
  const [offerReport, setOfferReport] = useState(Boolean(state?.offerReport));
  const [choosingPhoto, setChoosingPhoto] = useState(false);
  const [addingComment, setAddingComment] = useState(false);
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
    if (reportLocation) startReport(file, {
      rabbleId: item.id, reportId: crypto.randomUUID(), location: reportLocation, description: item.title, usesRabblePhoto,
    });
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
  // The problem's reports from the Worker, plus any the user filed here that it hasn't confirmed yet.
  const reportTotal = (item.reportCount ?? item.posts.length) + ownReports.filter((report) => !report.saved).length;

  // The bottom action follows the page and membership state.
  let action = null;
  // Signed out, joining and starting ask to sign in first, and the user lands back on this page after Google.
  if (!item.joinedByYou && words.join) action = (
    <Button icon="plus" onClick={() => guard({ action: joinAction({ kind: item.kind as "Rabble" | "Campaign", id: item.id }), after: location.pathname }, () => {
      join(item);
      if (item.kind === "Rabble") setOfferReport(true);
    })}>{words.join}</Button>
  );
  else if (item.kind === "Campaign" && item.joinedByYou) {
    action = <Button icon="plus" onClick={() => setAddingComment(true)}>Add comment</Button>;
  }
  else if (item.kind === "Rabble" && !item.posts.some((post) => post.yours) && ownReports.length === 0 && reportLocation) {
    action = (
      <Button icon="camera" onClick={() => setChoosingPhoto(true)}>
        File your own report
      </Button>
    );
  }
  else if (item.kind === "Problem" && !isOwnReport(item)) {
    action = <Button icon="plus" onClick={() => guard({ action: startRabbleAction(item.id), after: `/rabble/${item.id}` }, () => {
      startRabble(item);
      navigate(`/rabble/${item.id}`, { state: { backLabel: state?.backLabel, offerReport: true }, replace: true });
    })}>Start a rabble</Button>;
  }

  // A refused join, start, or comment shows right above the button it came from (Nielsen 1).
  const refusedHere = refusal && refusal.route !== "addUpdate" && refusal.route !== "undoUpdate" ? refusal.message : null;
  const actions = action || refusedHere ? <>{refusedHere && <Notice>{refusedHere}</Notice>}{action}</> : undefined;

  return (
    <Screen label={item.kind} actions={actions}>
      <TopBar>
        <BackButton onClick={back.go}>{back.label}</BackButton>
      </TopBar>
      <ReportPhoto
        src={PHOTO_URL.test(item.thumb) ? item.thumb : undefined}
        photos={communityPhotoCount(item, ownReports)}
        icon={item.thumb === "pin" ? "pin" : "camera"}
        word={item.thumb === "pin" ? item.place : item.thumb}
        after={item.kind === "Campaign" ? undefined : afterPhoto(updates[item.id] ?? [])}
      />
      {/* Every tag together above the title, then the title on its own line, so none is left alone on a row. */}
      <div className="ui-title-head">
        <div className="ui-title-row">
          <Chip tone="kind">{item.kind}</Chip>
          {(ownReports.length > 0 || item.posts.some((post) => post.yours)) && <Chip tone="yours">Your report</Chip>}
          {item.joinedByYou && (
            <Chip tone="ok" icon="check">
              Joined
            </Chip>
          )}
        </div>
        <Title>{item.title}</Title>
        <Small>
          {item.place} · {item.joined === undefined ? reportsLabel(reportTotal) : `${item.joined} joined`}
        </Small>
      </div>
      {item.kind !== "Campaign" && (
        <ProblemUpdateStatus problemId={item.id} backLabel={item.kind} sent={ownReports[0] ? submittedLine(ownReports[0]) : item.submitted} />
      )}
      {item.posts.length > 0 && <SummarySection item={item} fail={params.get("summary") === "fail"} />}
      {item.kind === "Campaign" ? <CampaignComments item={item} /> : <section className="posts" aria-labelledby="posts-title">
        <SectionHead title={<span id="posts-title">{words.posts}</span>} end={item.posts.length + ownReports.length} />
        <Rows>
          {ownReports.map((report) => (
            <Row key={report.id} title="Your report" meta={report.when}
              onOpen={() => navigate(`/reports/${report.id}`, { state: { backLabel: item.kind } })}>
              <p className="post-text">{report.sent}</p>
            </Row>
          ))}
          {item.posts.map((post) => (
            <Row
              key={post.when + post.text}
              title={post.yours ? "Your report" : (post.name ?? "A member")}
              action={<Small>{formatDate(post.when)}</Small>}
            >
              <p className="post-text">{post.text}</p>
            </Row>
          ))}
        </Rows>
      </section>}
      {addingComment && <CampaignCommentEditor item={item} onClose={() => setAddingComment(false)} />}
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
