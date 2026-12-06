import { useEffect, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate, useParams } from "react-router";
import { useReportFlow } from "../flow/flow-context.ts";
import { communityPhotoCount, reportsLabel, useRabbleSession, type SessionItem } from "../rabbles/RabbleSession.tsx";
import { isOwnReport, postKey, sentLine } from "../rabbles/items.ts";
import {
  BackButton,
  Button,
  Chip,
  Notice,
  ReportPhoto,
  Row,
  Rows,
  Screen,
  SectionHead,
  Sheet,
  Small,
  Thumb,
  Title,
  TopBar,
  useAppear,
  type FeedKind,
} from "../ui/index.ts";
import { PhotoInput } from "./PhotoInput.tsx";
import { ProblemUpdateStatus } from "./ProblemUpdates.tsx";
import { CampaignCommentEditor, CampaignComments } from "./CampaignComments.tsx";
import { UnreachableScreen } from "./Unreachable.tsx";
import { afterPhoto, formatDate } from "../rabbles/updates.ts";
import { useBack, type OpenedFrom } from "./use-back.ts";
import { joinAction, startRabbleAction } from "../signin/actions.ts";
import { useSignIn } from "../signin/SignIn.tsx";

type CommunityEntry = Partial<OpenedFrom> & { offerReport?: boolean };

// The page for one rabble, campaign, or problem, opened from My activity or from Home's Near you and Is this
// still there?. Back goes to whichever opened it.
// Laid out like Report detail: the photo large, the title, and Report status (where it was sent and the latest problem
// update). Then what members wrote: a rabble's or problem's reports, or a campaign's comments. Everything comes from
// the shared demo data (RabbleSession).

const WORDS: Record<FeedKind, { posts: string; join?: string; leave?: string }> = {
  Rabble: { posts: "Reports", join: "Join the rabble", leave: "Leave rabble" },
  Campaign: { posts: "Comments", join: "Join campaign", leave: "Leave campaign" },
  Problem: { posts: "Report" },
};

const PHOTO_URL = /^(\/|data:|blob:|https?:)/;

export function CommunityPage({ kind }: { kind: FeedKind }) {
  const { id } = useParams();
  const { findItem } = useRabbleSession();
  const back = useBack("My activity", "/reports");
  // An earlier link to a problem still opens its detail after the problem becomes a rabble.
  const item = findItem(kind, id);
  if (item === "loading") return <Screen label="Loading"><Small><span role="status">Loading…</span></Small></Screen>;
  if (item === "unreachable") return <UnreachableScreen back={back} />;
  if (!item) return <Navigate to="/reports" replace />;
  return <CommunityDetail key={`${kind}/${item.id}`} item={item} />;
}

function CommunityDetail({ item }: { item: SessionItem }) {
  const location = useLocation();
  const state = location.state as CommunityEntry | null;
  const navigate = useNavigate();
  const back = useBack("My activity", "/reports");
  const { startRabble, join, leave, joining, filedReports, updates, refusal } = useRabbleSession();
  const { guard } = useSignIn();
  const ownReports = filedReports.filter((report) => report.problemId === item.id);
  const { startReport } = useReportFlow();
  const photoInput = useRef<HTMLInputElement>(null);
  const photoLoad = useRef<AbortController | null>(null);
  const [offerReport, setOfferReport] = useState(Boolean(state?.offerReport));
  const [choosingPhoto, setChoosingPhoto] = useState(false);
  const [addingComment, setAddingComment] = useState(false);
  const [askingLeave, setAskingLeave] = useState(false);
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
  const postsAppear = useAppear(item.loaded !== false);
  const yourReportHere = ownReports.length > 0 || item.posts.some((post) => post.yours);
  // A report is public and part of its rabble, so a rabble the user filed a report in offers no Leave (decision, Dec 5).
  const reportKeepsYou = item.kind === "Rabble" && (yourReportHere || Boolean(item.yourReport));
  // Not while the join is still saving: a leave sent first would arrive before the join (Nielsen 5).
  const canLeave = item.joinedByYou && Boolean(words.leave) && !reportKeepsYou && !joining[item.id];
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

  // A refused join, leave, start, or comment shows right above the button it came from (Nielsen 1).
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
          {yourReportHere && <Chip tone="yours">Your report</Chip>}
          {item.joinedByYou && (
            <Chip tone="ok" icon="check" onClick={canLeave ? () => setAskingLeave(true) : undefined}>
              Joined
            </Chip>
          )}
        </div>
        <Title>{item.title}</Title>
        <Small>
          {item.place} · {item.joined === undefined ? reportsLabel(reportTotal) : `${item.joined} joined`}
        </Small>
        {item.joinedByYou && reportKeepsYou && <Small>Your report is part of this rabble, so you stay in it.</Small>}
      </div>
      {item.kind !== "Campaign" && (
        <ProblemUpdateStatus problemId={item.id} backLabel={item.kind} pending={item.loaded === false} sent={ownReports[0] ? sentLine(ownReports[0].responsibleParty, ownReports[0].filedAt) : item.submitted} />
      )}
      {item.kind === "Campaign" ? <CampaignComments item={item} /> : <section className="posts" aria-labelledby="posts-title">
        {/* No count until the reports arrive, rather than a 0 that changes (Nielsen 8). */}
        <SectionHead title={<span id="posts-title">{words.posts}</span>} end={item.loaded === false ? undefined : item.posts.length + ownReports.length} />
        <Rows>
          {ownReports.map((report) => (
            <Row key={report.id} title="Your report" meta={report.when}
              onOpen={() => navigate(`/reports/${report.id}`, { state: { backLabel: item.kind } })}>
              <p className="post-text">{report.sent}</p>
            </Row>
          ))}
          {item.posts.map((post) => (
            <Row
              className={postsAppear(postKey(post))}
              key={postKey(post)}
              title={post.yours ? "Your report" : (post.name ?? "A member")}
              action={<Small>{formatDate(post.when)}</Small>}
            >
              <p className="post-text">{post.text}</p>
            </Row>
          ))}
        </Rows>
      </section>}
      {item.kind === "Campaign" && <CampaignCommentEditor open={addingComment} item={item} onClose={() => setAddingComment(false)} />}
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
      <Sheet open={askingLeave && canLeave} onClose={() => setAskingLeave(false)} title={item.kind === "Campaign" ? "Leave this campaign?" : "Leave this rabble?"} actions={(
        <>
          <Button onClick={() => {
            setAskingLeave(false);
            leave(item);
          }}>{words.leave}</Button>
          <Button variant="text" onClick={() => setAskingLeave(false)}>Cancel</Button>
        </>
      )}>
        <Small>{item.kind === "Campaign" ? "Your comments stay. " : ""}You can join again later.</Small>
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
