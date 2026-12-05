import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router";
import * as client from "../data/client.ts";
import type { DataResult } from "../data/client.ts";
import type {
  CampaignDetail, DataErrorCode, DataRouteName, LocationDetailData, FeedItem, FeedResponse, FiledReport, MyActivity, ProblemDetail,
  ProblemUpdate as SharedUpdate, RecordReportRequest, StartCampaignRequest, UploadPhotoResponse,
} from "../data/types.ts";
import type { LocationDetail } from "../location/location-detail.ts";
import { knownPosition, positionWithoutPrompt, type Position } from "../location/position.ts";
import { shrinkPhoto } from "../lookup/shrink-photo.ts";
import type { FeedKind } from "../ui/index.ts";
import { findSampleReport, SAMPLE_REPORTS, SAMPLE_STILL_THERE, type ReportEntry } from "../screens/samples.ts";
import { formatDate, SAMPLE_UPDATES, type ProblemUpdate, type ProblemUpdateKind } from "./updates.ts";
import { findItem as findSampleItem, NEARBY_ITEMS, SAMPLE_ITEMS, type MemberPost, type SampleItem } from "./samples.ts";

// The demo's shared data for every screen: Near you, My reports, the problem, rabble, and campaign pages, problem
// updates, campaign comments, and filed reports (issue #74).
//
// Two modes:
// - Live: the data comes from the Worker's /api/data/* routes (src/data/client.ts). It is fetched again whenever a
//   screen opens (the route changes) and when the app comes back into focus; there is no realtime. Every action goes
//   to the Worker, shows on screen straight away, and is taken back if the Worker refuses it. A route that needs
//   sign-in and gets 401 leaves the action in `needsSignIn`, for the sign-in prompts to replay after sign-in.
// - Samples: nothing that speaks the contract answered (no network, or a Worker without the routes, which answers
//   404 {"error":"Not found"} today). The screens show the samples in samples.ts, src/screens/samples.ts, and
//   updates.ts, and actions last for the session, as before #74. Each screen open tries the Worker again.
//
// The app starts in samples mode, so a first load never waits on the network, unless the last load on this phone was
// live: then it starts empty for the moment the first fetch takes, rather than flash sample content first.

export type SessionItem = SampleItem & {
  startedCampaign?: boolean;
  /** Reports filed on the problem. */
  reportCount?: number;
  /** True when the user filed a report on the problem. */
  yourReport?: boolean;
};

export type FiledRabbleReport = ReportEntry & {
  problemId: string;
  filedAt: string;
  usesRabblePhoto: boolean;
  /** True once the Worker has it, so its photo is already in the item's photo count. */
  saved?: boolean;
};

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

type Mode = "loading" | "live" | "samples";

export interface Refusal {
  route: DataRouteName;
  message: string;
}

function refused(route: DataRouteName, result: DataResult<unknown>): Refusal {
  return { route, message: refusalMessage(route, result) };
}

// What an action was, for the notice when the Worker refuses it (Nielsen 1 and 9: never taken back silently).
const NOT_DONE: Partial<Record<DataRouteName, string>> = {
  addUpdate: "Your update wasn’t saved.",
  undoUpdate: "Your update wasn’t undone.",
  join: "You weren’t added.",
  startRabble: "The rabble wasn’t started.",
  startCampaign: "Your campaign wasn’t started.",
  addComment: "Your comment wasn’t posted.",
  recordReport: "Your report wasn’t saved to My reports.",
};

const WHY: Partial<Record<DataErrorCode, string>> = {
  "rate-limited": "Too many in a short time. Try again in a few minutes.",
  "too-long": "It’s too long. Shorten it and try again.",
  empty: "It was empty.",
  "photo-too-large": "The photo is too large to save.",
  "not-a-member": "Only members can do that. Join first.",
  "not-found": "It isn’t there anymore.",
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
/** Remembers that the last load on this phone reached the Worker, so the next app start doesn't flash samples. */
const LIVE_FLAG = "fixfinder.sharedData";

export function communityPhotoCount(item: SampleItem, filedReports: FiledRabbleReport[]): number {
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

function sampleItem(item: SampleItem): SessionItem {
  return { ...item, posts: item.posts.map((post) => ({ ...post, sample: true })) };
}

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
  };
}

function submittedLine(report: FiledReport | undefined) {
  return report && `Sent to ${report.responsibleParty} · ${formatDate(report.filedAt)}`;
}

function fromProblem(detail: ProblemDetail): SessionItem {
  // The user's own reports show from filedReports, as in samples mode, so they are left out here and not counted
  // twice. The original report always stays: Problem updates names it as the submission.
  const posts: MemberPost[] = detail.reports
    .filter((report, index) => index === 0 || !report.yours)
    .map((report) => ({ id: report.id, name: report.posterName, text: report.reportText, when: report.filedAt, yours: report.yours }));
  return {
    ...fromFeed(detail.item),
    ...(detail.locationDetail ? { locationDetail: detail.locationDetail as LocationDetail } : {}),
    submitted: submittedLine(detail.reports[0]),
    posts,
  };
}

function fromCampaign(detail: CampaignDetail): SessionItem {
  return {
    ...fromFeed(detail.item),
    posts: detail.comments.map((comment) => ({
      id: comment.id, name: comment.posterName, text: comment.text, when: comment.createdAt, yours: comment.yours,
    })),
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
    ...(report.caseNumber ? { caseNumber: report.caseNumber } : {}),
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

/** Newest first, one entry per id. A later copy of an id (the Worker's) wins over an earlier one (made on this phone). */
function mergeUpdates(base: Record<string, ProblemUpdate[]>, added: Record<string, ProblemUpdate[]>, removed: Set<string>) {
  const merged: Record<string, ProblemUpdate[]> = {};
  for (const problemId of new Set([...Object.keys(base), ...Object.keys(added)])) {
    const byId = new Map<string, ProblemUpdate>();
    for (const update of [...(added[problemId] ?? []), ...(base[problemId] ?? [])]) byId.set(update.id, update);
    merged[problemId] = [...byId.values()]
      .filter((update) => update.sample || !removed.has(update.id))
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
    // With the viewer's position, the Worker sorts Near you nearest first, gives each item its distance, and picks
    // the nearest problem for Is this still there?.
    client.getFeed(position ? { latitude: position.latitude, longitude: position.longitude } : {}),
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
  startRabble: (problem: SampleItem) => void;
  join: (item: SampleItem) => void;
  startCampaign: (goal: string, location: string, photo: File | null) => void;
  addUpdate: (problemId: string, kind: ProblemUpdateKind, text?: string) => string;
  undoUpdate: (problemId: string, updateId: string) => void;
  /** The update the user just saved on each problem's page, so Undo survives a trip to Problem updates and back (Nielsen 3). */
  lastSavedUpdate: Record<string, string>;
  rememberSavedUpdate: (problemId: string, updateId: string | undefined) => void;
  /** The problem whose Problem updates page is open, so its page knows it is coming back from there. */
  historyOpenFor: string | undefined;
  setHistoryOpenFor: (problemId: string | undefined) => void;
  addCampaignComment: (item: SampleItem, text: string) => void;
  /**
   * Saves a report the user confirmed sending. Filed on a rabble when `problemId` is set; with an empty problemId it is
   * the first report on a new problem, and `locationDetail` lets others file their own on its rabble.
   */
  recordRabbleReport: (report: Omit<FiledRabbleReport, "photo">, photo: File, locationDetail?: LocationDetailData) => void;

  /** True when the data comes from the Worker, false while it shows the samples. */
  live: boolean;
  /** True once the first load has settled, so `live` and `user` say what they will say (not "not asked yet"). */
  ready: boolean;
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
  /** Home's Is this still there?. Null when there is nothing to ask about. */
  stillThere: StillThere | null;
  /** My reports: the user's reports and the rabbles and campaigns they joined or started (the samples signed out). */
  myItems: SessionItem[];
  /** Home's Your latest reports (the samples signed out). */
  latestReports: Array<ReportEntry | FiledRabbleReport>;
  /** A problem, rabble, or campaign's page. "loading" while the Worker hasn't answered; undefined when there is none. */
  findItem: (kind: FeedKind, id: string | undefined) => SessionItem | "loading" | undefined;
  /** A report's detail page, by the report's id or its problem's. "loading" and undefined as for findItem. */
  findReport: (id: string | undefined) => ReportEntry | FiledRabbleReport | "loading" | undefined;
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
  const [mode, setMode] = useState<Mode>(() => {
    try {
      return localStorage.getItem(LIVE_FLAG) === "live" ? "loading" : "samples";
    } catch {
      return "samples";
    }
  });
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

  const modeRef = useRef(mode);
  modeRef.current = mode;
  const liveRef = useRef(liveData);
  liveRef.current = liveData;
  const pathRef = useRef(pathname);
  pathRef.current = pathname;
  const recordedReportIds = useRef(new Set<string>());
  const photoUrls = useRef<string[]>([]);
  /** The Worker's id for each update added on this phone, mapped to the id the screens were given. */
  const updateAliases = useRef(new Map<string, string>());
  const undoTokens = useRef(new Map<string, { serverId: string; token: string }>());
  const addsInFlight = useRef(new Map<string, Promise<unknown>>());
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    const urls = photoUrls.current;
    return () => {
      mounted.current = false;
      urls.splice(0).forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  /** Loads from the Worker and applies the answer. `after` runs in the same render, to drop what it replaces. */
  const refresh = useCallback(async (targets: Targets, after?: () => void) => {
    const { live, patch } = await load(targets, liveRef.current, knownPosition());
    if (!mounted.current) return;
    if (live) {
      setLiveData((current) => applyPatch(current, patch));
      if (modeRef.current !== "live") {
        setMode("live");
        try {
          localStorage.setItem(LIVE_FLAG, "live");
        } catch { /* Storage can be off, as in private mode. */ }
      }
    } else if (modeRef.current === "loading") {
      setMode("samples");
      try {
        localStorage.removeItem(LIVE_FLAG);
      } catch { /* As above. */ }
    }
    after?.();
    setReady(true);
  }, []);

  // Fetch again whenever a screen opens, and when the app comes back into focus. A refusal belongs to the screen it
  // happened on, so the next screen starts without it.
  useEffect(() => {
    setRefusal(null);
    void refresh(targetsFor(pathname));
  }, [pathname, refresh]);
  // When the phone already allows location, a reading comes without a prompt; once it does, Near you loads again
  // sorted by distance. Without one, Near you stays newest first and nothing asks the user.
  useEffect(() => {
    if (knownPosition()) return;
    void positionWithoutPrompt().then((position) => {
      if (position && mounted.current) void refresh(targetsFor(pathRef.current));
    });
  }, [refresh]);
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

  const isLive = () => modeRef.current === "live";

  /**
   * Sends one action to the Worker. Either way `settle` runs: on success after the reload that brings the action back
   * from the Worker, so the on-screen copy is replaced in the same render; on failure straight away, to take it back.
   */
  async function send<T>(pending: PendingAction, call: () => Promise<DataResult<T>>, targets: Targets, settle: (ok: boolean) => void) {
    const result = await call();
    if (result.ok) {
      await refresh(targets, () => settle(true));
      return result;
    }
    if (result.reason === "sign-in") setNeedsSignIn(pending);
    else setRefusal(refused(pending.route, result));
    settle(false);
    return result;
  }

  /** Uploads the photo, then sends the action with its id. A refused upload counts as the action refused. */
  async function sendWithPhoto<T>(pending: PendingAction, photo: Blob | null, call: (photoId?: string) => Promise<DataResult<T>>, targets: Targets, settle: (ok: boolean) => void) {
    if (photo) {
      const uploaded = await upload(photo);
      if (!uploaded.ok) {
        if (uploaded.reason === "sign-in") setNeedsSignIn({ ...pending, photo });
        else setRefusal(refused(pending.route, uploaded));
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

  function startRabble(problem: SampleItem) {
    add({ ...problem, kind: "Rabble", joined: 2, joinedByYou: true });
    if (!isLive()) return;
    const body = { problemId: problem.id };
    void send({ route: "startRabble", body }, () => client.startRabble(body), { problem: problem.id }, () => drop(problem.id));
  }

  function join(item: SampleItem) {
    if (item.joined === undefined || item.joinedByYou) return;
    add({ ...item, joined: item.joined + 1, joinedByYou: true });
    if (!isLive() || item.kind === "Problem") return;
    const body = { kind: item.kind, id: item.id };
    const targets = item.kind === "Campaign" ? { campaign: item.id } : { problem: item.id };
    void send({ route: "join", body }, () => client.join(body), targets, () => drop(item.id));
  }

  function startCampaign(goal: string, location: string, photo: File | null) {
    const id = crypto.randomUUID();
    const thumb = photo ? URL.createObjectURL(photo) : "pin";
    if (photo) photoUrls.current.push(thumb);
    add({ id, kind: "Campaign", title: goal, place: location, thumb, joined: 1, joinedByYou: true, posts: [], startedCampaign: true });
    if (!isLive()) return;
    const body: StartCampaignRequest = { id, goal, location };
    void sendWithPhoto({ route: "startCampaign", body }, photo,
      (photoId) => client.startCampaign(photoId ? { ...body, photoId } : body), { campaign: id }, () => drop(id));
  }

  function addUpdate(problemId: string, kind: ProblemUpdateKind, text?: string) {
    const update: ProblemUpdate = { id: crypto.randomUUID(), kind, ...(text ? { text } : {}), updatedAt: new Date().toISOString() };
    setAddedUpdates((current) => ({ ...current, [problemId]: [update, ...(current[problemId] ?? [])] }));
    if (!isLive()) return update.id;
    const takeBack = () => setAddedUpdates((current) => ({
      ...current, [problemId]: (current[problemId] ?? []).filter((entry) => entry.id !== update.id),
    }));
    const added = client.addUpdate(problemId, { kind, ...(text ? { text } : {}) }).then(async (result) => {
      if (!result.ok) {
        setRefusal(refused("addUpdate", result));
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
    if (!isLive()) return;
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
        setRefusal(refused("undoUpdate", result));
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

  function addCampaignComment(item: SampleItem, text: string) {
    const trimmed = text.trim();
    if (item.kind !== "Campaign" || !item.joinedByYou || !trimmed) return;
    const comment = { id: crypto.randomUUID(), text: trimmed, when: new Date().toISOString(), yours: true };
    setCampaignComments((current) => ({ ...current, [item.id]: [comment, ...(current[item.id] ?? [])] }));
    if (!isLive()) return;
    const body = { text: trimmed };
    void send({ route: "addComment", params: { id: item.id }, body }, () => client.addComment(item.id, body), { campaign: item.id },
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
    if (!isLive()) return;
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
      ...(report.caseNumber ? { caseNumber: report.caseNumber } : {}),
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
        if (uploaded.reason !== "sign-in") setRefusal(refused(pending.route, uploaded));
        return false;
      }
      body = { ...(body as object), photoId: uploaded.data.photoId };
    }
    const result = await client.request(pending.route, { params: pending.params, body });
    if (!result.ok) {
      if (result.reason !== "sign-in") setRefusal(refused(pending.route, result));
      return false;
    }
    setNeedsSignIn(null);
    await refresh(targetsFor(pathRef.current));
    return true;
  }

  // What the screens see, from the samples or from the Worker, with this phone's actions on top.
  const derived = useMemo(() => {
    const overlay = (item: SessionItem) => activity.find((entry) => entry.id === item.id) ?? item;
    const mine = (item: SessionItem, reports: FiledRabbleReport[]): SessionItem => ({
      ...item,
      reportCount: item.reportCount ?? item.posts.length,
      yourReport: Boolean(item.yourReport) || item.posts.some((post) => post.yours)
        || reports.some((report) => report.problemId === item.id),
    });
    const sampleMine = (reports: FiledRabbleReport[]) =>
      [...activity, ...SAMPLE_ITEMS.filter((item) => !activity.some((entry) => entry.id === item.id)).map(sampleItem)]
        .map((item) => mine(item, reports));

    if (mode !== "live") {
      const loading = mode === "loading";
      const reports = localReports;
      return {
        nearby: loading ? [] : [
          ...activity.filter((item) => item.startedCampaign),
          ...NEARBY_ITEMS.map((item) => overlay(sampleItem(item))),
        ],
        stillThere: loading ? null : {
          ...SAMPLE_STILL_THERE,
          kind: activity.some((item) => item.id === SAMPLE_STILL_THERE.id) ? "Rabble" as const : "Problem" as const,
        },
        myItems: loading ? [] : sampleMine(reports),
        filedReports: reports,
        latestReports: loading ? [] : [...reports, ...SAMPLE_REPORTS],
        allReports: reports,
        baseUpdates: SAMPLE_UPDATES,
        findItem: (kind: FeedKind, id: string | undefined): SessionItem | "loading" | undefined => {
          const entry = activity.find((item) => item.id === id);
          if (entry && (entry.kind === kind || (kind === "Problem" && entry.kind === "Rabble"))) return entry;
          if (loading) return "loading";
          const found = findSampleItem(kind, id);
          return found && sampleItem(found);
        },
        findReport: (id: string | undefined) => loading ? "loading" as const
          : reports.find((report) => report.id === id) ?? findSampleReport(id),
      };
    }

    const { feed, me, problems, campaigns } = liveData;
    const aliases = updateAliases.current;
    const serverReports = (me?.reports ?? []).map(fromReport);
    // The user's reports: the Worker's, then any this phone sent that the Worker hasn't confirmed yet.
    const allReports = [...localReports.filter((report) => !serverReports.some((saved) => saved.id === report.id)), ...serverReports];
    // A problem's original report shows as its submission, so it isn't listed again as one of the user's filed reports.
    const originals = new Set(Object.values(problems).flatMap((detail) => detail === "missing" ? [] : detail.reports.slice(0, 1).map((report) => report.id)));
    const filedReports = allReports.filter((report) => !originals.has(report.id));
    const feedItems = (feed?.items ?? []).map(fromFeed);
    const feedItem = (id: string | undefined) => feed?.items.find((item) => item.id === id);

    // Signed out, My reports and Your latest reports show the samples, marked as such on screen. Where the shared data
    // has the same problem, rabble, or campaign, its card is built from that, with only the sample's "yours" and
    // "joined" laid on top, so the card's counts and photo match the page it opens.
    const signedOutItems = (): SessionItem[] => SAMPLE_ITEMS.map((sample) => {
      const shared = feedItem(sample.id);
      if (!shared) return sampleItem(sample);
      return {
        ...fromFeed(shared),
        joinedByYou: sample.joinedByYou,
        // The sample's own post marks the user's report, so the card says Your report and opens the report detail.
        posts: sample.posts.filter((post) => post.yours).map((post) => ({ ...post, sample: true })),
      };
    });
    const signedOutReport = (report: ReportEntry): ReportEntry => {
      const shared = feedItem(report.id);
      return shared ? { ...report, photo: shared.photoUrl ?? report.photo, when: formatDate(shared.createdAt) } : report;
    };
    const signedOutMine = (reports: FiledRabbleReport[]) =>
      [...activity, ...signedOutItems().filter((item) => !activity.some((entry) => entry.id === item.id))]
        .map((item) => mine(item, reports));

    // Only the Worker's updates: a sample update would show under a live problem, and survive Undo.
    const baseUpdates: Record<string, ProblemUpdate[]> = {};
    for (const item of [...(feed?.items ?? []), ...(me?.items ?? []), ...(feed?.stillThere ? [feed.stillThere] : [])]) {
      if (item.kind !== "Campaign") baseUpdates[item.id] = item.latestUpdate ? [toUpdate(item.latestUpdate, aliases)] : [];
    }
    for (const [id, detail] of Object.entries(problems)) {
      if (detail !== "missing") baseUpdates[id] = detail.updates.map((update) => toUpdate(update, aliases));
    }

    const still = feed?.stillThere;
    return {
      nearby: [
        ...activity.filter((item) => item.startedCampaign && !feedItems.some((entry) => entry.id === item.id)),
        ...feedItems.map(overlay),
      ],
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
          .map((item) => mine(item, filedReports))
        : signedOutMine(filedReports),
      filedReports,
      latestReports: me ? allReports : [...allReports, ...SAMPLE_REPORTS.map(signedOutReport)],
      allReports,
      baseUpdates,
      findItem: (kind: FeedKind, id: string | undefined): SessionItem | "loading" | undefined => {
        if (!id) return undefined;
        const entry = activity.find((item) => item.id === id);
        const detail = kind === "Campaign" ? campaigns[id] : problems[id];
        if (detail === undefined || detail === "missing") {
          if (entry && (entry.kind === kind || (kind === "Problem" && entry.kind === "Rabble"))) return entry;
          if (detail === undefined) return "loading";
          // A problem or campaign the Worker doesn't have isn't there. Only the signed-out My reports samples still
          // open their sample page, when the shared data has nothing under that id.
          if (me || !SAMPLE_ITEMS.some((sample) => sample.id === id)) return undefined;
          const sample = findSampleItem(kind, id);
          return sample && sampleItem(sample);
        }
        const item = detail.item.kind === "Campaign" ? fromCampaign(detail as CampaignDetail) : fromProblem(detail as ProblemDetail);
        // The problem route serves both a problem and its rabble, so either page opens it, as whatever it is now.
        if ((kind === "Campaign") !== (item.kind === "Campaign")) return undefined;
        // A join or start the Worker hasn't confirmed yet shows over the loaded page, keeping its reports and location.
        return entry ? { ...item, kind: entry.kind, joined: entry.joined, joinedByYou: entry.joinedByYou } : item;
      },
      findReport: (id: string | undefined) => {
        const report = allReports.find((entry) => entry.id === id) ?? allReports.find((entry) => entry.problemId === id);
        if (report) return report;
        if (me === undefined) return "loading" as const;
        const sample = me ? undefined : findSampleReport(id);
        return sample && signedOutReport(sample);
      },
    };
  }, [mode, liveData, activity, localReports]);

  const updates = useMemo(
    () => mergeUpdates(derived.baseUpdates, addedUpdates, removedUpdates),
    [derived.baseUpdates, addedUpdates, removedUpdates],
  );

  // A page's item keeps its identity while its content is the same, so a refetch doesn't restart its summary.
  const itemCache = useRef(new Map<string, { signature: string; item: SessionItem }>());
  const findItem = useCallback((kind: FeedKind, id: string | undefined) => {
    const item = derived.findItem(kind, id);
    if (!item || item === "loading") return item;
    const key = `${kind}/${item.id}`;
    const signature = JSON.stringify(item);
    const kept = itemCache.current.get(key);
    if (kept?.signature === signature) return kept.item;
    itemCache.current.set(key, { signature, item });
    return item;
  }, [derived]);

  return <RabbleSessionContext.Provider value={{
    activity, updates, campaignComments, filedReports: derived.filedReports, startRabble, join, startCampaign,
    addUpdate, undoUpdate, lastSavedUpdate, rememberSavedUpdate, historyOpenFor, setHistoryOpenFor, addCampaignComment, recordRabbleReport,
    live: mode === "live",
    ready,
    refusal,
    clearRefusal: () => setRefusal(null),
    user: mode === "live" && liveData.me ? liveData.me.user : null,
    nearby: derived.nearby,
    stillThere: derived.stillThere,
    myItems: derived.myItems,
    latestReports: derived.latestReports,
    findItem,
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
