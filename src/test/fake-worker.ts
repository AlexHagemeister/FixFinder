// A stand-in for the Worker's /api/data/* routes, for screen tests: it answers fetch the way worker/data/ does, from the
// same seed data the demo database gets (scripts/seed-data.ts), and keeps what tests add (joins, updates, comments,
// reports) until the next fakeWorker() call. Typed against the contract in src/data/types.ts.
//
// Test-only. Call fakeWorker() in a test (or beforeEach) to install it on the fetch that src/test-setup.ts stubs;
// without it every request fails, which the app shows as "FixFinder can't reach its data".

import { vi } from "vitest";
import {
  photoPath,
  type AddUpdateRequest, type CampaignComment, type CampaignDetail, type FeedItem, type FiledReport, type JoinRequest,
  type LocationDetailData, type MyActivity, type ProblemDetail, type ProblemUpdate, type RecordReportRequest,
  type StartCampaignRequest,
} from "../data/types.ts";
import { CAMPAIGNS, PROBLEMS, USERS, photoId } from "../../scripts/seed-data.ts";

interface Problem {
  id: string;
  description: string;
  location: string;
  locationDetail: LocationDetailData | null;
  photoId: string;
  createdAt: string;
}

interface Report {
  id: string;
  problemId: string;
  userId: string;
  description: string;
  location: string;
  responsibleParty: string;
  source: { name: string; url: string };
  reportText: string;
  photoId: string;
  usesRabblePhoto: boolean;
  filedAt: string;
}

interface Campaign {
  id: string;
  goal: string;
  location: string;
  photoId: string | null;
  createdAt: string;
  startedBy: string;
  members: Set<string>;
}

interface Update {
  id: string;
  problemId: string;
  kind: ProblemUpdate["kind"];
  text: string | null;
  photoId: string | null;
  createdAt: string;
  undoToken: string | null;
}

export interface FakeWorkerOptions {
  /** The signed-in user's id, or null for signed out. Defaults to seed-sam, the seed's fullest account. */
  user?: string | null;
}

export interface FakeWorker {
  /** Signs a user in or out from here on, like a Google round trip would. */
  signIn: (userId: string | null) => void;
  /** Requests that reached it, as "METHOD /path". */
  calls: string[];
  /** Makes every request fail from here on, as if the Worker were down, or brings it back. */
  setDown: (down: boolean) => void;
  /** Makes only data reads (GET /api/data/*) fail, so an action goes through but the reload after it doesn't. */
  setReadsDown: (down: boolean) => void;
}

/** "Maya R.": first name and last initial, the way the Worker forms it (worker/data/read.ts, posterName). */
function posterName(fullName: string): string {
  const words = fullName.trim().split(/\s+/);
  return words.length < 2 ? words[0] ?? "Someone" : `${words[0]} ${words[words.length - 1]![0]!.toUpperCase()}.`;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const fail = (error: string, status: number) => json({ error }, status);

export function fakeWorker({ user = "seed-sam" }: FakeWorkerOptions = {}): FakeWorker {
  const names = new Map<string, string>(USERS.map((entry) => [entry.id, entry.name]));
  const problems = new Map<string, Problem>();
  const reports: Report[] = [];
  const rabbles = new Map<string, Set<string>>();
  const updates: Update[] = [];
  const campaigns = new Map<string, Campaign>();
  const comments: Array<{ id: string; campaignId: string; userId: string; text: string; createdAt: string }> = [];
  let viewer = user;
  let down = false;
  let readsDown = false;
  let made = 0;
  const calls: string[] = [];
  const newId = (prefix: string) => `${prefix}-${++made}`;

  for (const problem of PROBLEMS) {
    const first = problem.reports[0]!;
    problems.set(problem.id, {
      id: problem.id, description: problem.description, location: problem.location, locationDetail: problem.detail,
      photoId: photoId(problem.photo), createdAt: first.at,
    });
    for (const report of problem.reports) {
      reports.push({
        id: report.id, problemId: problem.id, userId: report.by, description: problem.description, location: problem.location,
        responsibleParty: problem.party.responsibleParty, source: problem.party.source, reportText: report.text,
        photoId: photoId(report.photo ?? problem.photo), usesRabblePhoto: !report.photo, filedAt: report.at,
      });
    }
    if (problem.rabble) rabbles.set(problem.id, new Set(problem.rabble.members));
    for (const update of problem.updates) {
      updates.push({
        id: update.id, problemId: problem.id, kind: update.kind, text: update.text,
        photoId: update.photo ? photoId(update.photo) : null, createdAt: update.at, undoToken: null,
      });
    }
  }
  for (const campaign of CAMPAIGNS) {
    campaigns.set(campaign.id, {
      id: campaign.id, goal: campaign.goal, location: campaign.location, photoId: null, createdAt: campaign.at,
      startedBy: campaign.startedBy,
      members: new Set([campaign.startedBy, ...campaign.members.map((member) => member.user)]),
    });
    for (const comment of campaign.comments) {
      comments.push({ id: comment.id, campaignId: campaign.id, userId: comment.by, text: comment.text, createdAt: comment.at });
    }
  }

  const newestFirst = <T extends { createdAt: string }>(list: T[]) => [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  function toUpdate(update: Update): ProblemUpdate {
    return {
      id: update.id, problemId: update.problemId, kind: update.kind, text: update.text,
      photoUrl: update.photoId ? photoPath(update.photoId) : null, createdAt: update.createdAt,
    };
  }

  function toReport(report: Report): FiledReport {
    return {
      id: report.id, problemId: report.problemId, posterName: posterName(names.get(report.userId) ?? ""), yours: report.userId === viewer,
      description: report.description, location: report.location, responsibleParty: report.responsibleParty, source: report.source,
      caseNumber: null, reportText: report.reportText, photoUrl: photoPath(report.photoId), usesRabblePhoto: report.usesRabblePhoto,
      filedAt: report.filedAt,
    };
  }

  function problemItem(problem: Problem): FeedItem & { kind: "Problem" | "Rabble" } {
    const filed = reports.filter((report) => report.problemId === problem.id);
    const members = rabbles.get(problem.id);
    const latest = newestFirst(updates.filter((update) => update.problemId === problem.id))[0];
    return {
      kind: members ? "Rabble" : "Problem",
      id: problem.id,
      title: problem.description,
      location: problem.location,
      photoUrl: photoPath(problem.photoId),
      photoCount: 1 + filed.filter((report) => !report.usesRabblePhoto && report.photoId !== problem.photoId).length,
      reportCount: filed.length,
      joinedCount: members ? members.size : null,
      joinedByYou: Boolean(viewer && members?.has(viewer)),
      yourReport: Boolean(viewer && filed.some((report) => report.userId === viewer)),
      latestUpdate: latest ? toUpdate(latest) : null,
      distanceMiles: null,
      createdAt: problem.createdAt,
    };
  }

  function campaignItem(campaign: Campaign): FeedItem & { kind: "Campaign" } {
    return {
      kind: "Campaign", id: campaign.id, title: campaign.goal, location: campaign.location,
      photoUrl: campaign.photoId ? photoPath(campaign.photoId) : null, photoCount: campaign.photoId ? 1 : 0, reportCount: 0,
      joinedCount: campaign.members.size, joinedByYou: Boolean(viewer && campaign.members.has(viewer)), yourReport: false,
      latestUpdate: null, distanceMiles: null, createdAt: campaign.createdAt,
    };
  }

  function problemDetail(problem: Problem): ProblemDetail {
    return {
      item: problemItem(problem),
      locationDetail: problem.locationDetail,
      reports: reports.filter((report) => report.problemId === problem.id)
        .sort((a, b) => a.filedAt.localeCompare(b.filedAt)).map(toReport),
      updates: newestFirst(updates.filter((update) => update.problemId === problem.id)).map(toUpdate),
    };
  }

  function campaignDetail(campaign: Campaign): CampaignDetail {
    return {
      item: campaignItem(campaign),
      comments: newestFirst(comments.filter((comment) => comment.campaignId === campaign.id)).map((comment): CampaignComment => ({
        id: comment.id, campaignId: comment.campaignId, posterName: posterName(names.get(comment.userId) ?? ""),
        yours: comment.userId === viewer, text: comment.text, createdAt: comment.createdAt,
      })),
    };
  }

  function allItems(): FeedItem[] {
    return newestFirst([...[...problems.values()].map(problemItem), ...[...campaigns.values()].map(campaignItem)]);
  }

  /** As worker/data/index.ts picks it, without a position: the one nobody has checked on for longest. */
  function stillThere(items: FeedItem[]): FeedItem | null {
    const candidates = items.filter((item) => item.kind !== "Campaign" && !item.yourReport
      && item.latestUpdate?.kind !== "fixed" && item.latestUpdate?.kind !== "gone");
    const lastChecked = (item: FeedItem) => item.latestUpdate?.createdAt ?? item.createdAt;
    return candidates.reduce<FeedItem | null>((best, item) => (!best || lastChecked(item) < lastChecked(best) ? item : best), null);
  }

  async function answer(input: unknown, init?: RequestInit): Promise<Response> {
    const url = new URL(String(input), "http://localhost");
    const method = init?.method ?? "GET";
    const path = url.pathname;
    calls.push(`${method} ${path}`);
    if (!down && method === "GET" && path === "/api/auth/get-session") {
      // better-auth answers null when nobody is signed in; only whether there is a session matters here.
      return json(viewer ? { user: { id: viewer } } : null);
    }
    if (down || !path.startsWith("/api/data/")) throw new TypeError("Failed to fetch");
    if (readsDown && method === "GET") throw new TypeError("Failed to fetch");
    const body = () => JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    const match = (pattern: RegExp) => pattern.exec(path)?.[1];
    const now = new Date().toISOString();

    if (method === "GET") {
      if (path === "/api/data/feed") {
        const items = allItems();
        return json({ items, stillThere: stillThere(items) });
      }
      if (path === "/api/data/me") {
        if (!viewer) return fail("sign-in-required", 401);
        const mine = reports.filter((report) => report.userId === viewer).sort((a, b) => b.filedAt.localeCompare(a.filedAt));
        const items = allItems().filter((item) => item.joinedByYou || item.yourReport);
        return json({ user: { id: viewer, name: posterName(names.get(viewer) ?? "") }, reports: mine.map(toReport), items } satisfies MyActivity);
      }
      const problemId = match(/^\/api\/data\/problems\/([^/]+)$/);
      if (problemId) {
        const problem = problems.get(decodeURIComponent(problemId));
        return problem ? json(problemDetail(problem)) : fail("not-found", 404);
      }
      const campaignId = match(/^\/api\/data\/campaigns\/([^/]+)$/);
      if (campaignId) {
        const campaign = campaigns.get(decodeURIComponent(campaignId));
        return campaign ? json(campaignDetail(campaign)) : fail("not-found", 404);
      }
      if (match(/^\/api\/data\/photos\/([^/]+)$/)) {
        return new Response(new Blob([new Uint8Array([1, 2, 3])], { type: "image/webp" }), { headers: { "Content-Type": "image/webp" } });
      }
      return fail("not-found", 404);
    }

    // Writes.
    const addUpdateTo = match(/^\/api\/data\/problems\/([^/]+)\/updates$/);
    if (addUpdateTo) {
      const problem = problems.get(decodeURIComponent(addUpdateTo));
      if (!problem) return fail("not-found", 404);
      const request = body() as unknown as AddUpdateRequest;
      const update: Update = {
        id: newId("update"), problemId: problem.id, kind: request.kind, text: request.text ?? null, photoId: null,
        createdAt: now, undoToken: newId("token"),
      };
      updates.push(update);
      return json({ update: toUpdate(update), undoToken: update.undoToken });
    }
    const undo = match(/^\/api\/data\/updates\/([^/]+)\/undo$/);
    if (undo) {
      const index = updates.findIndex((update) => update.id === undo && update.undoToken === body().undoToken);
      if (index < 0) return fail("not-found", 404);
      updates.splice(index, 1);
      return json({ undone: true });
    }
    if (!viewer) return fail("sign-in-required", 401);
    const me = viewer;

    if (path === "/api/data/photos") {
      const id = newId("photo");
      return json({ photoId: id, url: photoPath(id) }, 201);
    }
    if (path === "/api/data/rabbles") {
      const problem = problems.get(String(body().problemId));
      if (!problem) return fail("not-found", 404);
      const first = reports.find((report) => report.problemId === problem.id);
      rabbles.set(problem.id, new Set([...(rabbles.get(problem.id) ?? []), me, ...(first ? [first.userId] : [])]));
      return json(problemDetail(problem));
    }
    if (path === "/api/data/joins") {
      const request = body() as unknown as JoinRequest;
      const members = request.kind === "Campaign" ? campaigns.get(request.id)?.members : rabbles.get(request.id);
      if (!members) return fail("not-found", 404);
      members.add(me);
      return json({ joinedCount: members.size });
    }
    if (path === "/api/data/leaves") {
      const request = body() as unknown as JoinRequest;
      const members = request.kind === "Campaign" ? campaigns.get(request.id)?.members : rabbles.get(request.id);
      if (!members) return fail("not-found", 404);
      // As the Worker: a rabble the user filed a report in can't be left.
      if (request.kind === "Rabble" && reports.some((report) => report.problemId === request.id && report.userId === me)) {
        return fail("has-report", 409);
      }
      members.delete(me);
      return json({ joinedCount: members.size });
    }
    if (path === "/api/data/campaigns") {
      const request = body() as unknown as StartCampaignRequest;
      const campaign: Campaign = {
        id: request.id, goal: request.goal, location: request.location, photoId: request.photoId ?? null, createdAt: now,
        startedBy: me, members: new Set([me]),
      };
      if (!campaigns.has(campaign.id)) campaigns.set(campaign.id, campaign);
      return json(campaignDetail(campaigns.get(campaign.id)!));
    }
    const commentOn = match(/^\/api\/data\/campaigns\/([^/]+)\/comments$/);
    if (commentOn) {
      const campaign = campaigns.get(decodeURIComponent(commentOn));
      if (!campaign) return fail("not-found", 404);
      if (!campaign.members.has(me)) return fail("not-a-member", 403);
      const comment = { id: newId("comment"), campaignId: campaign.id, userId: me, text: String(body().text), createdAt: now };
      comments.push(comment);
      return json({ comment: campaignDetail(campaign).comments.find((entry) => entry.id === comment.id) });
    }
    if (path === "/api/data/reports") {
      const request = body() as unknown as RecordReportRequest;
      const saved = reports.find((report) => report.id === request.id);
      if (saved) return json({ report: toReport(saved) });
      let problemId = request.problemId;
      if (!problemId) {
        problemId = request.id;
        problems.set(problemId, {
          id: problemId, description: request.description, location: request.location,
          locationDetail: request.locationDetail ?? null, photoId: request.photoId, createdAt: now,
        });
      } else if (!problems.has(problemId)) return fail("not-found", 404);
      const report: Report = {
        id: request.id, problemId, userId: me, description: request.description, location: request.location,
        responsibleParty: request.responsibleParty, source: request.source, reportText: request.reportText,
        photoId: request.photoId, usesRabblePhoto: request.usesRabblePhoto, filedAt: now,
      };
      reports.push(report);
      return json({ report: toReport(report) }, 201);
    }
    if (path === "/api/data/account" && method === "DELETE") {
      // As the Worker (worker/data/delete-account.ts), more simply: a problem whose first report was theirs takes the
      // next report's photo, a problem left with no reports goes with its rabble and updates, and campaigns they
      // started go. Then their joins, comments, and reports, and they are signed out.
      for (const problem of [...problems.values()]) {
        const filed = reports.filter((report) => report.problemId === problem.id).sort((a, b) => a.filedAt.localeCompare(b.filedAt));
        if (!filed.some((report) => report.userId === me)) continue;
        const others = filed.filter((report) => report.userId !== me);
        if (others.length === 0) {
          problems.delete(problem.id);
          rabbles.delete(problem.id);
          updates.splice(0, updates.length, ...updates.filter((update) => update.problemId !== problem.id));
        } else if (filed[0]!.userId === me) {
          problem.photoId = others[0]!.photoId;
        }
      }
      for (const [id, campaign] of campaigns) if (campaign.startedBy === me) campaigns.delete(id);
      for (const members of [...rabbles.values(), ...[...campaigns.values()].map((campaign) => campaign.members)]) members.delete(me);
      comments.splice(0, comments.length, ...comments.filter((comment) => comment.userId !== me && campaigns.has(comment.campaignId)));
      reports.splice(0, reports.length, ...reports.filter((report) => report.userId !== me));
      viewer = null;
      return json({ deleted: true });
    }
    return fail("not-found", 404);
  }

  vi.mocked(fetch).mockImplementation(answer);
  return {
    signIn: (userId) => {
      viewer = userId;
    },
    calls,
    setDown: (value) => {
      down = value;
    },
    setReadsDown: (value) => {
      readsDown = value;
    },
  };
}
