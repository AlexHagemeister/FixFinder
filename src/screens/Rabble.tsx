import { useEffect, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate, useParams } from "react-router";
import { useReportFlow } from "../flow/flow-context.ts";
import { communityPhotoCount, reportsLabel, useRabbleSession, type SessionItem } from "../rabbles/RabbleSession.tsx";
import { canJoinOrStart, hasYourReport, postKey, sentLine } from "../rabbles/items.ts";
import {
  BackButton,
  Button,
  Chip,
  Count,
  JoinedChip,
  Notice,
  ReportPhoto,
  Row,
  Rows,
  Screen,
  SectionHead,
  Sheet,
  Small,
  Swap,
  Thumb,
  Title,
  TopBar,
  useAppear,
  playCue,
  useToast,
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

/**
 * What a page is opened with. `moment` says the tap that opened it just changed it (Join the rabble or Start a rabble
 * on Home or the problem's page), so the page plays that change on arrival instead of showing up already changed.
 */
export type CommunityEntry = Partial<OpenedFrom> & { offerReport?: boolean; moment?: "joined" | "started" };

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
  // The change the user just made here, or that opened this page: it plays once (the count ticks, the Joined chip pops
  // in, Problem turns into Rabble), and only then does the report sheet open. A tap sets it, never a data change.
  // Undo after Leave is "undone": the count ticks back up and the Joined chip is simply back, not fresh, so no sparks or
  // chime, since it takes back a mistake rather than celebrating a new join (rule 9).
  const [moment, setMoment] = useState<"joined" | "started" | "left" | "undone" | null>(state?.moment ?? null);
  const [arrival] = useState(state?.moment);
  // How the user came to be in it, for the report sheet's copy: the latest of the start or join that opened the page
  // and a Join tapped here (Nielsen 2).
  const [joinedBy, setJoinedBy] = useState(state?.moment);
  const [beatPlayed, setBeatPlayed] = useState(!state?.moment);
  const say = useToast();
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

  // The user's change has played (the count's tick, or the chip's beat), so later changes, like a refetch when the app
  // comes back into focus, show at once: only a tap plays a change.
  function momentPlayed() {
    setMoment(null);
  }
  // The Joined chip's beat has played (or there was none), so the report sheet may open.
  function beatDone() {
    setBeatPlayed(true);
    momentPlayed();
  }
  // Then the arrival's moment comes out of history on its own path, so Back or a reload doesn't play it again even when
  // no report sheet follows. An effect, since navigate does nothing during the page's first layout.
  useEffect(() => {
    if (!beatPlayed || !state?.moment) return;
    const { moment: _played, ...rest } = state;
    navigate(location.pathname, { state: rest, replace: true });
  }, [beatPlayed]);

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
  const yourReportHere = hasYourReport(item, ownReports);
  // A report is public and part of its rabble, so a rabble the user filed a report in offers no Leave (decision, Dec 5).
  const reportKeepsYou = item.kind === "Rabble" && yourReportHere;
  // Not while the join is still saving: a leave sent first would arrive before the join (Nielsen 5).
  const canLeave = item.joinedByYou && Boolean(words.leave) && !reportKeepsYou && !joining[item.id];
  // The problem's reports from the Worker, plus any the user filed here that it hasn't confirmed yet.
  const reportTotal = (item.reportCount ?? item.posts.length) + ownReports.filter((report) => !report.saved).length;

  // The bottom action follows the page and membership state. A settled rabble offers no Join the rabble, and a settled
  // problem no Start a rabble (GLOSSARY.md: Settled); a member keeps the Joined chip and Leave.
  const offered = canJoinOrStart(item, updates[item.id] ?? []);
  let action = null;
  // Signed out, joining and starting ask to sign in first, and the user lands back on this page after Google.
  if (!item.joinedByYou && words.join && offered) action = (
    <Button icon="plus" onClick={() => guard({ action: joinAction({ kind: item.kind as "Rabble" | "Campaign", id: item.id }), after: location.pathname }, () => {
      setMoment("joined");
      setJoinedBy("joined");
      setBeatPlayed(false);
      join(item);
      if (item.kind === "Rabble") setOfferReport(true);
    })}>{words.join}</Button>
  );
  else if (item.kind === "Campaign" && item.joinedByYou) {
    action = <Button icon="plus" onClick={() => setAddingComment(true)}>Add comment</Button>;
  }
  // Members only: a non-member of a rabble that isn't settled gets Join above, and a non-member of a settled one gets no
  // bottom action, as there is nothing left to rally around (a Still there update unsettles it and brings Join back).
  else if (item.kind === "Rabble" && item.joinedByYou && !yourReportHere && reportLocation) {
    action = (
      <Button icon="camera" onClick={() => {
        // Acting before the report sheet opens answers it, so two sheets never stack.
        if (offerReport) closeReportPrompt();
        setChoosingPhoto(true);
      }}>
        File your own report
      </Button>
    );
  }
  else if (item.kind === "Problem" && offered) {
    action = <Button icon="plus" onClick={() => guard({ action: startRabbleAction(item.id), after: `/rabble/${item.id}` }, () => {
      startRabble(item);
      navigate(`/rabble/${item.id}`, { state: { backLabel: state?.backLabel, offerReport: true, moment: "started" } satisfies CommunityEntry, replace: true });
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
          <Swap id={item.kind} from={arrival === "started" ? <Chip tone="kind">Problem</Chip> : undefined} play={moment === "started"}>
            <Chip tone="kind">{item.kind}</Chip>
          </Swap>
          {yourReportHere && <Chip tone="yours">Your report</Chip>}
          <JoinedChip joined={item.joinedByYou} fresh={moment === "joined" || moment === "started"} onSettled={beatDone}
            onLeave={canLeave ? () => setAskingLeave(true) : undefined} />
        </div>
        <Title>{item.title}</Title>
        <Small>
          {item.place} · {item.joined === undefined ? reportsLabel(reportTotal) : <>
            {/* On arrival the count ticks from what it was: one fewer after a join, the reporter alone after a start. */}
            <Count value={item.joined} play={moment !== null} afterSheet={moment === "left"} onSettled={momentPlayed}
              from={arrival === "joined" ? item.joined - 1 : arrival === "started" ? 1 : undefined} /> joined
          </>}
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
      <Sheet open={offerReport && beatPlayed && item.joinedByYou && Boolean(reportLocation)} onClose={closeReportPrompt} title="File your own report?" actions={(
        <>
          <Button onClick={() => {
            closeReportPrompt();
            setChoosingPhoto(true);
          }}>File a report</Button>
          <Button variant="text" onClick={closeReportPrompt}>Not now</Button>
        </>
      )}>
        <Small>{joinedBy === "started" ? "You started this rabble." : "You’ve joined the rabble."}</Small>
      </Sheet>
      <Sheet open={askingLeave && canLeave} onClose={() => setAskingLeave(false)} title={item.kind === "Campaign" ? "Leave this campaign?" : "Leave this rabble?"} actions={(
        <>
          <Button onClick={() => {
            setAskingLeave(false);
            setMoment("left");
            const left = leave(item);
            // Leaving is the one quiet way out, so it plays the fail cue, soft and descending, with the toast (rule 9).
            playCue("fail");
            // Undo re-joins, settled or not, so a mistaken Leave can always be taken back (Nielsen 3).
            const close = say(item.kind === "Campaign" ? "You left the campaign" : "You left the rabble", left && {
              label: "Undo",
              onClick: () => {
                setMoment("undone");
                left.undo();
              },
            });
            // A leave that didn't go through takes its toast down: the notice says so, and there is nothing to undo.
            void left?.settled.then((ok) => {
              if (!ok) close();
            });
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
