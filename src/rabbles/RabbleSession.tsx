import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router";
import * as client from "../data/client.ts";
import type { DataResult } from "../data/client.ts";
import type {
  CampaignDetail, DataErrorCode, DataRouteName, LocationDetailData, FeedItem, FeedResponse, FiledReport, MyActivity, ProblemDetail,
  ProblemUpdate as SharedUpdate, RecordReportRequest, StartCampaignRequest, UploadPhotoResponse,
} from "../data/types.ts";
import type { LocationDetail } from "../location/location-detail.ts";
import { knownPosition, roughPosition, type Position } from "../location/position.ts";
import { shrinkPhoto } from "../lookup/shrink-photo.ts";
import { playCue } from "../ui/chime.ts";
import type { FeedKind } from "../ui/index.ts";
import { hasYourReport, isOwnReport, sentLine, type FiledRabbleReport, type MemberPost, type SessionItem } from "./items.ts";
import { useFeedLocation, type FeedLocation } from "./feed-location.ts";
import { formatDate, type ProblemUpdate, type ProblemUpdateKind } from "./updates.ts";

export type { FiledRabbleReport, SessionItem } from "./items.ts";
export type { FeedLocation } from "./feed-location.ts";

// The demo's shared data for every screen: Near you, My activity, the problem, rabble, and campaign pages, problem
// updates, campaign comments, and filed reports (issue #74).
//
// Everything comes from the Worker's /api/data/* routes (src/data/client.ts); there is no sample content. It is fetched
// again whenever a screen opens (the route changes) and when the app comes back into focus; there is no realtime.
// Nothing shows until the first answer arrives. Every action goes to the Worker, shows on screen straight away, and is
// taken back with a notice if the Worker refuses it or can't be reached. A route that needs sign-in and gets 401 leaves
// the action in `needsSignIn`, for the sign-in prompts to replay after sign-in.
//
// When nothing that speaks the contract answers (no network, or the Worker is down), the screens say FixFinder can't
// reach its data, with Try again (`retry`). Data that already arrived stays on screen if a later fetch fails.

/** Home's Is this still there?: one problem or rabble to check on. */
export interface StillThere {
  id: string;
  kind: "Problem" | "Rabble";
  category: string;
  location: string;
  /** How long ago it was reported, like "3 weeks ago". */
  when: string;
  photo?: string;
}

/**
 * An action the Worker refused for want of sign-in, kept so the sign-in prompts can send it again after sign-in with
 * replayPending. Plain data (a photo is a Blob), so it can be stored across the Google round trip. With `photo`, the
 * photo is uploaded first and its id goes in the body as photoId.
 */
export interface PendingAction {
  route: DataRouteName;
  params?: Record<string, string>;
  body?: unknown;
  photo?: Blob;
}


/** What a page waits on: the Worker's first answer, or a way to reach it again. */
export type Pending = "loading" | "unreachable";

export interface Refusal {
  route: DataRouteName;
  message: string;
}

function refused(route: DataRouteName, result: DataResult<unknown>): Refusal {
  return { route, message: refusalMessage(route, result) };
}

/**
 * Actions whose tap already plays the fail cue (Leave plays it as the user leaves), so a refusal of one stays quiet:
 * one action, one cue.
 */
const FAIL_CUED_AT_TAP: ReadonlySet<DataRouteName> = new Set(["leave"]);

// What an action was, for the notice when the Worker refuses it (Nielsen 1 and 9: never taken back silently).
const NOT_DONE: Partial<Record<DataRouteName, string>> = {
  addUpdate: "Your update wasn’t saved.",
  undoUpdate: "Your update wasn’t undone.",
  join: "You weren’t added.",
  leave: "You didn’t leave.",
  startRabble: "The rabble wasn’t started.",
  startCampaign: "Your campaign wasn’t started.",
  addComment: "Your comment wasn’t posted.",
  recordReport: "Your report wasn’t saved to My activity.",
};

const WHY: Partial<Record<DataErrorCode, string>> = {
  "rate-limited": "Too many in a short time. Try again in a few minutes.",
  "too-long": "It’s too long. Shorten it and try again.",
  empty: "It was empty.",
  "photo-too-large": "The photo is too large to save.",
  "not-a-member": "Only members can do that. Join first.",
  "not-found": "It isn’t there anymore.",
  "has-report": "Your report is part of this rabble.",
};

/** The notice for an action the Worker refused for any reason other than sign-in. */
export function refusalMessage(route: DataRouteName, result: DataResult<unknown>): string {
  const what = NOT_DONE[route] ?? "That didn’t go through.";
  if (result.ok || result.reason === "sign-in") return what;
  const why = result.reason === "unavailable"
    ? "FixFinder couldn’t reach its server. Try again."
    : WHY[result.error] ?? "Try again.";
  return `${what} ${why}`;
}
export function communityPhotoCount(item: SessionItem, filedReports: FiledRabbleReport[]): number {
  const originalCount = item.photos ?? (/^(\/|data:|blob:|https?:)/.test(item.thumb) ? 1 : 0);
  return originalCount
    + filedReports.filter((report) => report.problemId === item.id && !report.usesRabblePhoto && !report.saved).length;
}

/** "1 report", "3 reports": a problem's count on its card and page. */
export function reportsLabel(count: number): string {
  return `${count} ${count === 1 ? "report" : "reports"}`;
}

// ---------------------------------------------------------------------------------------------------------------
// From the contract's shapes to the ones the screens use
// ---------------------------------------------------------------------------------------------------------------

function toUpdate(update: SharedUpdate, aliases: Map<string, string>): ProblemUpdate {
  return {
    id: aliases.get(update.id) ?? update.id,
    kind: update.kind,
    updatedAt: update.createdAt,
    ...(update.text ? { text: update.text } : {}),
    ...(update.photoUrl ? { photo: update.photoUrl } : {}),
  };
}

function fromFeed(item: FeedItem): SessionItem {
  return {
    id: item.id,
    kind: item.kind,
    title: item.title,
    place: item.location,
    ...(item.distanceMiles === null ? {} : { distanceMiles: item.distanceMiles }),
    thumb: item.photoUrl ?? "pin",
    photos: item.photoCount,
    ...(item.joinedCount === null ? {} : { joined: item.joinedCount }),
    joinedByYou: item.joinedByYou,
    reportCount: item.reportCount,
    yourReport: item.yourReport,
    posts: [],
    loaded: false,
  };
}

function submittedLine(report: FiledReport | undefined) {
  return report && sentLine(report.responsibleParty, report.filedAt);
}

function fromProblem(detail: ProblemDetail): SessionItem {
  // The user's own reports show from filedReports, so they are left out here and not counted
  // twice. The original report always stays: Problem updates names it as the submission.
  const posts: MemberPost[] = detail.reports
    .filter((report, index) => index === 0 || !report.yours)
    .map((report) => ({ id: report.id, name: report.posterName, text: report.reportText, when: report.filedAt, yours: report.yours }));
  return {
    ...fromFeed(detail.item),
    ...(detail.locationDetail ? { locationDetail: detail.locationDetail as LocationDetail } : {}),
    submitted: submittedLine(detail.reports[0]),
    posts,
    loaded: true,
  };
}

/** `aliases` maps the Worker's id for a comment posted here to the id it was posted under (as for problem updates). */
function fromCampaign(detail: CampaignDetail, aliases: Map<string, string>): SessionItem {
  return {
    ...fromFeed(detail.item),
    posts: detail.comments.map((comment) => ({
      id: aliases.get(comment.id) ?? comment.id, name: comment.posterName, text: comment.text, when: comment.createdAt, yours: comment.yours,
    })),
    loaded: true,
  };
}

function fromReport(report: FiledReport): FiledRabbleReport {
  return {
    id: report.id,
    problemId: report.problemId,
    category: report.description,
    photo: report.photoUrl,
    location: report.location,
    responsibleParty: report.responsibleParty,
    source: report.source,
    sent: report.reportText,
    when: formatDate(report.filedAt),
    filedAt: report.filedAt,
    usesRabblePhoto: report.usesRabblePhoto,
    saved: true,
  };
}

function ago(value: string, now = Date.now()) {
  const days = Math.floor((now - new Date(value).getTime()) / 86_400_000);
  if (days < 1) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return weeks === 1 ? "a week ago" : `${weeks} weeks ago`;
  return formatDate(value);
}

/** A copy of a record without one id's entry. */
function without<T>(record: Record<string, T>, id: string): Record<string, T> {
  const next = { ...record };
  delete next[id];
  return next;
}

/** Newest first, one entry per id. A later copy of an id (the Worker's) wins over an earlier one (made on this phone). */
function mergeUpdates(base: Record<string, ProblemUpdate[]>, added: Record<string, ProblemUpdate[]>, removed: Set<string>) {
  const merged: Record<string, ProblemUpdate[]> = {};
  for (const problemId of new Set([...Object.keys(base), ...Object.keys(added)])) {
    const byId = new Map<string, ProblemUpdate>();
    for (const update of [...(added[problemId] ?? []), ...(base[problemId] ?? [])]) byId.set(update.id, update);
    merged[problemId] = [...byId.values()]
      .filter((update) => !removed.has(update.id))
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  }
  return merged;
}

// ---------------------------------------------------------------------------------------------------------------
// Live data
// ---------------------------------------------------------------------------------------------------------------

interface LiveData {
  feed: FeedResponse | null;
  /** Undefined until first asked; null when signed out. */
  me: MyActivity | null | undefined;
  problems: Record<string, ProblemDetail | "missing">;
  campaigns: Record<string, CampaignDetail | "missing">;
}

type LivePatch = Partial<Pick<LiveData, "feed" | "me">> & Pick<Partial<LiveData>, "problems" | "campaigns">;

interface Targets {
  problem?: string;
  campaign?: string;
  report?: string;
}

const EMPTY_LIVE: LiveData = { feed: null, me: undefined, problems: {}, campaigns: {} };

/** What the open screen shows, from its path, so opening it fetches just that. */
function targetsFor(pathname: string): Targets {
  const problem = /^\/(?:problem|rabble|updates)\/([^/]+)$/.exec(pathname)?.[1];
  if (problem) return { problem: decodeURIComponent(problem) };
  const campaign = /^\/campaign\/([^/]+)$/.exec(pathname)?.[1];
  if (campaign && campaign !== "new") return { campaign: decodeURIComponent(campaign) };
  const report = /^\/reports\/([^/]+)$/.exec(pathname)?.[1];
  if (report) return { report: decodeURIComponent(report) };
  return {};
}

function applyPatch(current: LiveData, patch: LivePatch): LiveData {
  return {
    feed: patch.feed === undefined ? current.feed : patch.feed,
    me: "me" in patch ? patch.me : current.me,
    problems: { ...current.problems, ...patch.problems },
    campaigns: { ...current.campaigns, ...patch.campaigns },
  };
}

/** Fetches the feed, the user's activity, and whatever the targets name. `live` is false when the Worker didn't answer. */
async function load(targets: Targets, known: LiveData, position: Position | null): Promise<{ live: boolean; patch: LivePatch }> {
  const [feed, me, problem, campaign] = await Promise.all([
    // With the viewer's position, rounded to about 100 m, the Worker sorts Near you nearest first, gives each item its
    // distance, and picks the nearest problem nobody checked in the last day for Is this still there?.
    client.getFeed(position ? roughPosition(position) : {}),
    client.getMyActivity(),
    targets.problem ? client.getProblem(targets.problem) : undefined,
    targets.campaign ? client.getCampaign(targets.campaign) : undefined,
  ]);
  if (!feed.ok) return { live: false, patch: {} };
  const patch: LivePatch = { feed: feed.data };
  // A request that fails with nothing kept resolves anyway, so no screen waits on it for good.
  if (me.ok) patch.me = me.data;
  else if (me.reason === "sign-in" || known.me === undefined) patch.me = null;
  const missing = (result: DataResult<unknown>) => !result.ok && result.reason === "error" && result.error === "not-found";
  if (targets.problem && problem) {
    if (problem.ok) patch.problems = { [targets.problem]: problem.data };
    else if (missing(problem) || !known.problems[targets.problem]) patch.problems = { [targets.problem]: "missing" };
  }
  if (targets.campaign && campaign) {
    if (campaign.ok) patch.campaigns = { [targets.campaign]: campaign.data };
    else if (missing(campaign) || !known.campaigns[targets.campaign]) patch.campaigns = { [targets.campaign]: "missing" };
  }
  // Report detail shows its problem's updates, so it needs the problem too.
  if (targets.report) {
    const reports = (patch.me ?? known.me)?.reports ?? [];
    const report = reports.find((entry) => entry.id === targets.report || entry.problemId === targets.report);
    if (report) {
      const answer = await client.getProblem(report.problemId);
      if (answer.ok) patch.problems = { ...patch.problems, [report.problemId]: answer.data };
    }
  }
  return { live: true, patch };
}

async function upload(photo: Blob): Promise<DataResult<UploadPhotoResponse>> {
  return client.uploadPhoto(await shrinkPhoto(photo));
}

// ---------------------------------------------------------------------------------------------------------------
// The session
// ---------------------------------------------------------------------------------------------------------------

const RabbleSessionContext = createContext<{
  activity: SessionItem[];
  updates: Record<string, ProblemUpdate[]>;
  campaignComments: Record<string, MemberPost[]>;
  filedReports: FiledRabbleReport[];
  startRabble: (problem: SessionItem) => void;
  join: (item: SessionItem) => void;
  /**
   * Leaves a rabble or campaign the user joined. Shows straight away; taken back with a notice if the Worker refuses.
   * Returns its Undo, a join of what was left, settled or not, sent once the Worker has the leave (Nielsen 3), and
   * `settled`, whether the leave went through. Once it hasn't, there is nothing to undo, and Undo does nothing.
   */
  leave: (item: SessionItem) => { undo: () => void; settled: Promise<boolean> } | undefined;
  /** Rabbles and campaigns whose join is still waiting on the Worker, which can't be left until it answers. */
  joining: Record<string, true>;
  /** Starts a campaign the user is the first member of, and returns its id. */
  startCampaign: (goal: string, location: string, photo: File | null) => string;
  addUpdate: (problemId: string, kind: ProblemUpdateKind, text?: string) => string;
  undoUpdate: (problemId: string, updateId: string) => void;
  /** The update the user just saved on each problem's page, so Undo survives a trip to Problem updates and back (Nielsen 3). */
  lastSavedUpdate: Record<string, string>;
  rememberSavedUpdate: (problemId: string, updateId: string | undefined) => void;
  /** The problem whose Problem updates page is open, so its page knows it is coming back from there. */
  historyOpenFor: string | undefined;
  setHistoryOpenFor: (problemId: string | undefined) => void;
  addCampaignComment: (item: SessionItem, text: string) => void;
  /**
   * Saves a report the user confirmed sending. Filed on a rabble when `problemId` is set; with an empty problemId it is
   * the first report on a new problem, and `locationDetail` lets others file their own on its rabble.
   */
  recordRabbleReport: (report: Omit<FiledRabbleReport, "photo">, photo: File, locationDetail?: LocationDetailData) => void;

  /** True once the Worker has answered in this session. */
  live: boolean;
  /** True once the first load has settled, so `live` and `user` say what they will say (not "not asked yet"). */
  ready: boolean;
  /** True when the Worker hasn't answered yet and the last try failed: the screens say so, with Try again. */
  unreachable: boolean;
  /** Tries the Worker again for the open screen. */
  retry: () => Promise<void>;
  /**
   * The last action the Worker refused for any reason but sign-in: its route, so the section that owns the action shows
   * it, and why, as a sentence for a Notice. Cleared on the next screen.
   */
  refusal: Refusal | null;
  clearRefusal: () => void;
  /** The signed-in user. Null when signed out, or before the Worker has said. */
  user: { id: string; name: string } | null;
  /** Home's Near you. */
  nearby: SessionItem[];
  /** What Near you is near: roughly where the user is, or why it is newest first (feed-location.ts). */
  feedLocation: FeedLocation;
  /** Use my location: asks the phone for its position, for Near you (only ever on a tap). */
  askForLocation: () => void;
  /** Home's Is this still there?. Null when there is nothing to ask about. */
  stillThere: StillThere | null;
  /** My activity: the user's reports and the rabbles and campaigns they joined or started. Empty signed out. */
  myItems: SessionItem[];
  /** Home's Your latest reports. Empty signed out. */
  latestReports: FiledRabbleReport[];
  /**
   * A problem, rabble, or campaign's page. "loading" while the Worker hasn't answered; "unreachable" when it couldn't be
   * reached and nothing is known yet; undefined when there is none.
   */
  findItem: (kind: FeedKind, id: string | undefined) => SessionItem | Pending | undefined;
  /** A report's detail page, by the report's id or its problem's. "loading", "unreachable", and undefined as for findItem. */
  findReport: (id: string | undefined) => FiledRabbleReport | Pending | undefined;
  /** The last action the Worker refused for want of sign-in. */
  needsSignIn: PendingAction | null;
  /**
   * Sends a refused action again after sign-in, and reloads. Defaults to needsSignIn; pass the one stored across the
   * Google round trip, since the page load clears needsSignIn. Resolves to whether it went through.
   */
  replayPending: (action?: PendingAction) => Promise<boolean>;
  clearNeedsSignIn: () => void;
} | null>(null);

export function RabbleSession({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  /** Whether the Worker has answered in this session, and whether the latest load failed. */
  const [live, setLive] = useState(false);
  const [failed, setFailed] = useState(false);
  const [liveData, setLiveData] = useState<LiveData>(EMPTY_LIVE);
  const [activity, setActivity] = useState<SessionItem[]>([]);
  const [addedUpdates, setAddedUpdates] = useState<Record<string, ProblemUpdate[]>>({});
  const [removedUpdates, setRemovedUpdates] = useState<Set<string>>(() => new Set());
  const [campaignComments, setCampaignComments] = useState<Record<string, MemberPost[]>>({});
  const [localReports, setLocalReports] = useState<FiledRabbleReport[]>([]);
  const [lastSavedUpdate, setLastSavedUpdate] = useState<Record<string, string>>({});
  const [historyOpenFor, setHistoryOpenFor] = useState<string>();
  const [needsSignIn, setNeedsSignIn] = useState<PendingAction | null>(null);
  const [ready, setReady] = useState(false);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  /**
   * Records an action the Worker refused (for any reason but sign-in), for its section's notice, and plays the fail cue
   * (rule 9) here, where it happens: every refusal answers something the user just did, and a notice showing again
   * (coming back, a reload) stays quiet. Not for an action whose tap already played it (FAIL_CUED_AT_TAP).
   */
  const refuse = (route: DataRouteName, result: DataResult<unknown>) => {
    if (!FAIL_CUED_AT_TAP.has(route)) playCue("fail");
    setRefusal(refused(route, result));
  };
  /** Rabbles and campaigns the user is leaving, until the Worker answers: the joined count to show meanwhile. */
  const [leaving, setLeaving] = useState<Record<string, number>>({});
  const [joining, setJoining] = useState<Record<string, true>>({});

  const liveRef = useRef(liveData);
  liveRef.current = liveData;
  const pathRef = useRef(pathname);
  pathRef.current = pathname;
  const recordedReportIds = useRef(new Set<string>());
  const photoUrls = useRef<string[]>([]);
  /** The Worker's id for each update added on this phone, mapped to the id the screens were given. */
  const updateAliases = useRef(new Map<string, string>());
  const commentAliases = useRef(new Map<string, string>());
  const undoTokens = useRef(new Map<string, { serverId: string; token: string }>());
  const addsInFlight = useRef(new Map<string, Promise<unknown>>());
  /** Leaves still waiting on the Worker, so an Undo's join goes after its leave, never before it. */
  const leavesInFlight = useRef(new Map<string, Promise<DataResult<unknown>>>());
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    const urls = photoUrls.current;
    return () => {
      mounted.current = false;
      urls.splice(0).forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  /** Settles for actions the Worker took whose reload failed, run by the next reload that works (#88). */
  const settlesAwaitingReload = useRef<(() => void)[]>([]);

  /**
   * Loads from the Worker and applies the answer. `after` runs in the same render, to drop what it replaces. If the
   * load fails, `after` waits for the next load that works, so the on-screen copy of an action stays until the Worker's
   * data can replace it, instead of the screen falling back to the state from before the action.
   */
  const refresh = useCallback(async (targets: Targets, after?: () => void) => {
    const { live, patch } = await load(targets, liveRef.current, knownPosition());
    if (!mounted.current) return;
    if (live) {
      setLiveData((current) => applyPatch(current, patch));
      setLive(true);
      settlesAwaitingReload.current.splice(0).forEach((settle) => settle());
      after?.();
    } else if (after) {
      settlesAwaitingReload.current.push(after);
    }
    setFailed(!live);
    setReady(true);
  }, []);

  // Fetch again whenever a screen opens, and when the app comes back into focus. A refusal belongs to the screen it
  // happened on, so the next screen starts without it.
  useEffect(() => {
    setRefusal(null);
    void refresh(targetsFor(pathname));
  }, [pathname, refresh]);
  // When the phone already allows location, a reading comes without a prompt, and Use my location can bring one; once
  // one does, Near you loads again sorted by distance. Without one, Near you stays newest first and says so.
  const { feedLocation, askForLocation } = useFeedLocation(pathname, () => {
    if (mounted.current) void refresh(targetsFor(pathRef.current));
  });
  useEffect(() => {
    const again = () => {
      if (document.visibilityState === "visible") void refresh(targetsFor(pathRef.current));
    };
    window.addEventListener("focus", again);
    document.addEventListener("visibilitychange", again);
    return () => {
      window.removeEventListener("focus", again);
      document.removeEventListener("visibilitychange", again);
    };
  }, [refresh]);

  /**
   * Sends one action to the Worker. Either way `settle` runs: on success after the reload that brings the action back
   * from the Worker, so the on-screen copy is replaced in the same render (if that reload fails, after the next one that
   * works); on failure straight away, to take it back.
   */
  async function send<T>(pending: PendingAction, call: () => Promise<DataResult<T>>, targets: Targets, settle: (ok: boolean) => void) {
    const result = await call();
    if (result.ok) {
      await refresh(targets, () => settle(true));
      return result;
    }
    if (result.reason === "sign-in") setNeedsSignIn(pending);
    else refuse(pending.route, result);
    settle(false);
    return result;
  }

  /** Uploads the photo, then sends the action with its id. A refused upload counts as the action refused. */
  async function sendWithPhoto<T>(pending: PendingAction, photo: Blob | null, call: (photoId?: string) => Promise<DataResult<T>>, targets: Targets, settle: (ok: boolean) => void) {
    if (photo) {
      const uploaded = await upload(photo);
      if (!uploaded.ok) {
        if (uploaded.reason === "sign-in") setNeedsSignIn({ ...pending, photo });
        else refuse(pending.route, uploaded);
        settle(false);
        return;
      }
      await send(pending, () => call(uploaded.data.photoId), targets, settle);
      return;
    }
    await send(pending, () => call(), targets, settle);
  }

  function add(item: SessionItem) {
    setActivity((current) => current.some((entry) => entry.id === item.id) ? current : [item, ...current]);
  }

  function drop(id: string) {
    setActivity((current) => current.filter((entry) => entry.id !== id));
  }

  /** Puts back what showed for an id before an action, or nothing if there was nothing, over whatever shows now. */
  function restore(id: string, earlier: SessionItem | undefined) {
    setActivity((current) => {
      const rest = current.filter((entry) => entry.id !== id);
      return earlier ? [earlier, ...rest] : rest;
    });
  }

  function startRabble(problem: SessionItem) {
    add({ ...problem, kind: "Rabble", joined: 2, joinedByYou: true });
    const body = { problemId: problem.id };
    void send({ route: "startRabble", body }, () => client.startRabble(body), { problem: problem.id }, () => drop(problem.id));
  }

  function join(item: SessionItem) {
    if (item.joined === undefined || item.joinedByYou) return;
    add({ ...item, joined: item.joined + 1, joinedByYou: true });
    if (item.kind === "Problem") return;
    // A join right after a leave (Undo) shows over the leave the Worker hasn't confirmed yet.
    setLeaving((current) => without(current, item.id));
    const body = { kind: item.kind, id: item.id };
    const targets = item.kind === "Campaign" ? { campaign: item.id } : { problem: item.id };
    const saved = () => setJoining((current) => without(current, item.id));
    setJoining((current) => ({ ...current, [item.id]: true }));
    // Saved as soon as the Worker has the join, so Leave is offered even if the reload after it fails (#88).
    const call = async () => {
      const result = await client.join(body);
      if (result.ok) saved();
      return result;
    };
    void (async () => {
      // Undo right after Leave waits for the leave, so the Worker sees them in the order the user made them. A leave
      // that didn't go through left the user in, so there is nothing to send, and no second notice under the first.
      const left = await leavesInFlight.current.get(item.id);
      if (left && !left.ok) {
        // A leave waiting on sign-in comes off too, so signing in doesn't send the leave this join took back.
        setNeedsSignIn((pending) => pending?.route === "leave" && (pending.body as { id?: string }).id === item.id ? null : pending);
        return saved();
      }
      await send({ route: "join", body }, call, targets, () => {
        saved();
        drop(item.id);
      });
    })();
  }

  function leave(item: SessionItem) {
    if (item.kind === "Problem" || item.joined === undefined || !item.joinedByYou) return;
    // A join or start still on screen from this phone comes off too, and comes back if the Worker refuses the leave.
    const earlier = activity.find((entry) => entry.id === item.id);
    const left: SessionItem = { ...item, joined: Math.max(0, item.joined - 1), joinedByYou: false };
    drop(item.id);
    setLeaving((current) => ({ ...current, [item.id]: left.joined! }));
    const body = { kind: item.kind, id: item.id };
    const targets = item.kind === "Campaign" ? { campaign: item.id } : { problem: item.id };
    let refused = false;
    const sent = send({ route: "leave", body }, () => client.leave(body), targets, (ok) => {
      setLeaving((current) => without(current, item.id));
      if (ok) return;
      // The user is still in: what showed before comes back, over any join an Undo put up meanwhile.
      refused = true;
      restore(item.id, earlier);
    });
    leavesInFlight.current.set(item.id, sent);
    void sent.finally(() => {
      if (leavesInFlight.current.get(item.id) === sent) leavesInFlight.current.delete(item.id);
    });
    return {
      undo: () => {
        if (!refused) join(left);
      },
      settled: sent.then((result) => result.ok),
    };
  }

  function startCampaign(goal: string, location: string, photo: File | null) {
    const id = crypto.randomUUID();
    const thumb = photo ? URL.createObjectURL(photo) : "pin";
    if (photo) photoUrls.current.push(thumb);
    add({ id, kind: "Campaign", title: goal, place: location, thumb, joined: 1, joinedByYou: true, posts: [], startedCampaign: true, loaded: true });
    const body: StartCampaignRequest = { id, goal, location };
    void sendWithPhoto({ route: "startCampaign", body }, photo,
      (photoId) => client.startCampaign(photoId ? { ...body, photoId } : body), { campaign: id }, () => drop(id));
    return id;
  }

  function addUpdate(problemId: string, kind: ProblemUpdateKind, text?: string) {
    const update: ProblemUpdate = { id: crypto.randomUUID(), kind, ...(text ? { text } : {}), updatedAt: new Date().toISOString() };
    setAddedUpdates((current) => ({ ...current, [problemId]: [update, ...(current[problemId] ?? [])] }));
    const takeBack = () => setAddedUpdates((current) => ({
      ...current, [problemId]: (current[problemId] ?? []).filter((entry) => entry.id !== update.id),
    }));
    const added = client.addUpdate(problemId, { kind, ...(text ? { text } : {}) }).then(async (result) => {
      if (!result.ok) {
        refuse("addUpdate", result);
        return takeBack();
      }
      // The screens keep the id they were given: the Worker's copy shows under it, and Undo finds its token.
      updateAliases.current.set(result.data.update.id, update.id);
      undoTokens.current.set(update.id, { serverId: result.data.update.id, token: result.data.undoToken });
      await refresh({ problem: problemId });
    });
    addsInFlight.current.set(update.id, added);
    return update.id;
  }

  function undoUpdate(problemId: string, updateId: string) {
    setRemovedUpdates((current) => new Set(current).add(updateId));
    const restore = () => setRemovedUpdates((current) => {
      const next = new Set(current);
      next.delete(updateId);
      return next;
    });
    void (async () => {
      // Undo right after Submit waits for the add, so it has the token to send.
      await addsInFlight.current.get(updateId);
      const saved = undoTokens.current.get(updateId);
      if (!saved) return;
      const result = await client.undoUpdate(saved.serverId, { undoToken: saved.token });
      if (!result.ok) {
        refuse("undoUpdate", result);
        return restore();
      }
      undoTokens.current.delete(updateId);
      await refresh({ problem: problemId });
    })();
  }

  function rememberSavedUpdate(problemId: string, updateId: string | undefined) {
    setLastSavedUpdate((current) => {
      const next = { ...current };
      if (updateId) next[problemId] = updateId;
      else delete next[problemId];
      return next;
    });
  }

  function addCampaignComment(item: SessionItem, text: string) {
    const trimmed = text.trim();
    if (item.kind !== "Campaign" || !item.joinedByYou || !trimmed) return;
    const comment = { id: crypto.randomUUID(), text: trimmed, when: new Date().toISOString(), yours: true };
    setCampaignComments((current) => ({ ...current, [item.id]: [comment, ...(current[item.id] ?? [])] }));
    const body = { text: trimmed };
    // The screens keep the id it was posted under: the Worker's copy shows under it, as for problem updates.
    const call = () => client.addComment(item.id, body).then((result) => {
      if (result.ok) commentAliases.current.set(result.data.comment.id, comment.id);
      return result;
    });
    void send({ route: "addComment", params: { id: item.id }, body }, call, { campaign: item.id },
      () => setCampaignComments((current) => ({
        ...current, [item.id]: (current[item.id] ?? []).filter((entry) => entry.id !== comment.id),
      })));
  }

  function recordRabbleReport(report: Omit<FiledRabbleReport, "photo">, file: File, locationDetail?: LocationDetailData) {
    if (recordedReportIds.current.has(report.id)) return;
    const photo = URL.createObjectURL(file);
    recordedReportIds.current.add(report.id);
    photoUrls.current.push(photo);
    setLocalReports((current) => [{ ...report, photo }, ...current]);
    // "Use the rabble's photo" reuses the photo the Worker already has, instead of uploading a copy.
    const known = liveRef.current.problems[report.problemId];
    const rabblePhotoId = report.usesRabblePhoto && known && known !== "missing" && known.item.photoUrl
      ? client.photoIdFromPath(known.item.photoUrl)
      : undefined;
    const body: Omit<RecordReportRequest, "photoId"> = {
      id: report.id,
      ...(report.problemId ? { problemId: report.problemId } : {}),
      ...(locationDetail ? { locationDetail } : {}),
      description: report.category,
      location: report.location,
      responsibleParty: report.responsibleParty,
      source: report.source,
      reportText: report.sent,
      usesRabblePhoto: report.usesRabblePhoto,
    };
    // The copy made on this phone stays until the Worker's arrives under the same id (filedReports prefers that one),
    // so Sent keeps saying it was added. Taken back if the Worker refuses it.
    const settle = (ok: boolean) => {
      if (ok) return;
      recordedReportIds.current.delete(report.id);
      setLocalReports((current) => current.filter((entry) => entry.id !== report.id));
    };
    const targets = report.problemId ? { problem: report.problemId } : {};
    if (rabblePhotoId) {
      const full = { ...body, photoId: rabblePhotoId };
      void send({ route: "recordReport", body: full }, () => client.recordReport(full), targets, settle);
    } else {
      void sendWithPhoto({ route: "recordReport", body }, file,
        (photoId) => client.recordReport({ ...body, photoId: photoId ?? "" }), targets, settle);
    }
  }

  async function replayPending(action?: PendingAction) {
    const pending = action ?? needsSignIn;
    if (!pending) return false;
    let body = pending.body;
    if (pending.photo) {
      const uploaded = await upload(pending.photo);
      if (!uploaded.ok) {
        if (uploaded.reason !== "sign-in") refuse(pending.route, uploaded);
        return false;
      }
      body = { ...(body as object), photoId: uploaded.data.photoId };
    }
    const result = await client.request(pending.route, { params: pending.params, body });
    if (!result.ok) {
      if (result.reason !== "sign-in") refuse(pending.route, result);
      return false;
    }
    setNeedsSignIn(null);
    await refresh(targetsFor(pathRef.current));
    return true;
  }

  // What the screens see: the Worker's data, with this phone's actions on top.
  const derived = useMemo(() => {
    // A leave the Worker hasn't confirmed yet shows as left: one fewer joined, and Join offered again.
    const left = (item: SessionItem): SessionItem => leaving[item.id] === undefined ? item : { ...item, joined: leaving[item.id], joinedByYou: false };
    const overlay = (item: SessionItem) => left(activity.find((entry) => entry.id === item.id) ?? item);
    const mine = (item: SessionItem, reports: FiledRabbleReport[]): SessionItem => ({
      ...item,
      reportCount: item.reportCount ?? item.posts.length,
      yourReport: hasYourReport(item, reports),
    });
    // Nothing known yet: still loading, or the Worker couldn't be reached.
    const pending: Pending = failed ? "unreachable" : "loading";

    const { feed, me, problems, campaigns } = liveData;
    const aliases = updateAliases.current;
    const serverReports = (me?.reports ?? []).map(fromReport);
    // The user's reports: the Worker's, then any this phone sent that the Worker hasn't confirmed yet.
    const allReports = [...localReports.filter((report) => !serverReports.some((saved) => saved.id === report.id)), ...serverReports];
    // A problem's original report shows as its submission, so it isn't listed again as one of the user's filed reports.
    const originals = new Set(Object.values(problems).flatMap((detail) => detail === "missing" ? [] : detail.reports.slice(0, 1).map((report) => report.id)));
    const filedReports = allReports.filter((report) => !originals.has(report.id));
    const feedItems = (feed?.items ?? []).map(fromFeed);

    const baseUpdates: Record<string, ProblemUpdate[]> = {};
    for (const item of [...(feed?.items ?? []), ...(me?.items ?? []), ...(feed?.stillThere ? [feed.stillThere] : [])]) {
      if (item.kind !== "Campaign") baseUpdates[item.id] = item.latestUpdate ? [toUpdate(item.latestUpdate, aliases)] : [];
    }
    for (const [id, detail] of Object.entries(problems)) {
      if (detail !== "missing") baseUpdates[id] = detail.updates.map((update) => toUpdate(update, aliases));
    }

    const still = feed?.stillThere;
    return {
      // Near you is what's around the user that others reported, so it leaves out their own problems: those show in Your
      // latest reports, two rows up, with nothing to do on them here. Rabbles and campaigns they're part of stay, since
      // neighbors act on them too (#117). The Worker's feed still sends them, and Is this still there? never asks about them.
      nearby: [
        ...activity.filter((item) => item.startedCampaign && !feedItems.some((entry) => entry.id === item.id)),
        ...feedItems.map(overlay),
      ].filter((item) => !isOwnReport(item)),
      stillThere: still && still.kind !== "Campaign" ? {
        id: still.id,
        kind: activity.some((item) => item.id === still.id) ? "Rabble" as const : still.kind,
        category: still.title,
        location: still.location,
        when: ago(still.createdAt),
        ...(still.photoUrl ? { photo: still.photoUrl } : {}),
      } : null,
      myItems: me
        ? [...activity.filter((item) => !me.items.some((entry) => entry.id === item.id)), ...me.items.map((item) => overlay(fromFeed(item)))]
          .filter((item) => leaving[item.id] === undefined)
          .map((item) => mine(item, filedReports))
        : [],
      filedReports,
      latestReports: me ? allReports : [],
      baseUpdates,
      findItem: (kind: FeedKind, id: string | undefined): SessionItem | Pending | undefined => {
        if (!id) return undefined;
        const entry = activity.find((item) => item.id === id);
        const detail = kind === "Campaign" ? campaigns[id] : problems[id];
        if (detail === undefined || detail === "missing") {
          // A card's summary waits for the detail only while one can still come: not once the Worker said it has none,
          // and not after a load failed (Try again or coming back to the app loads it again).
          if (entry && (entry.kind === kind || (kind === "Problem" && entry.kind === "Rabble"))) {
            return entry.loaded === false && (detail === "missing" || failed) ? { ...entry, loaded: true } : entry;
          }
          // A problem or campaign the Worker doesn't have isn't there.
          return detail === undefined ? pending : undefined;
        }
        const item = detail.item.kind === "Campaign" ? fromCampaign(detail as CampaignDetail, commentAliases.current) : fromProblem(detail as ProblemDetail);
        // The problem route serves both a problem and its rabble, so either page opens it, as whatever it is now.
        if ((kind === "Campaign") !== (item.kind === "Campaign")) return undefined;
        // A join or start the Worker hasn't confirmed yet shows over the loaded page, keeping its reports and location.
        return left(entry ? { ...item, kind: entry.kind, joined: entry.joined, joinedByYou: entry.joinedByYou } : item);
      },
      findReport: (id: string | undefined): FiledRabbleReport | Pending | undefined => {
        const report = allReports.find((entry) => entry.id === id) ?? allReports.find((entry) => entry.problemId === id);
        if (report) return report;
        return me === undefined ? pending : undefined;
      },
    };
  }, [liveData, activity, localReports, failed, leaving]);

  const updates = useMemo(
    () => mergeUpdates(derived.baseUpdates, addedUpdates, removedUpdates),
    [derived.baseUpdates, addedUpdates, removedUpdates],
  );

  return <RabbleSessionContext.Provider value={{
    activity, updates, campaignComments, filedReports: derived.filedReports, startRabble, join, leave, joining, startCampaign,
    addUpdate, undoUpdate, lastSavedUpdate, rememberSavedUpdate, historyOpenFor, setHistoryOpenFor, addCampaignComment, recordRabbleReport,
    live,
    ready,
    unreachable: ready && !live && failed,
    retry: () => refresh(targetsFor(pathRef.current)),
    refusal,
    clearRefusal: () => setRefusal(null),
    user: liveData.me ? liveData.me.user : null,
    nearby: derived.nearby,
    feedLocation,
    askForLocation,
    stillThere: derived.stillThere,
    myItems: derived.myItems,
    latestReports: derived.latestReports,
    findItem: derived.findItem,
    findReport: derived.findReport,
    needsSignIn,
    replayPending,
    clearNeedsSignIn: () => setNeedsSignIn(null),
  }}>{children}</RabbleSessionContext.Provider>;
}

export function useRabbleSession() {
  const session = useContext(RabbleSessionContext);
  if (!session) throw new Error("useRabbleSession must be used within RabbleSession");
  return session;
}
