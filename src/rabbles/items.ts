// The shapes the screens use for the shared demo data (RabbleSession turns the Worker's answers into these), and the
// helpers that read them.
// GLOSSARY.md: a problem is one person's report; a rabble is everyone behind one problem; a campaign is a group of
// people behind something a place is missing.

import type { FeedKind } from "../ui/index.ts";
import type { LocationDetail } from "../location/location-detail.ts";
import { isSettled } from "../data/types.ts";
import { formatDate, type ProblemUpdate } from "./updates.ts";

/** One thing a member wrote: a report for a rabble or problem, a comment for a campaign. */
export interface MemberPost {
  id?: string;
  /** The member's first name and last initial, as the Worker sends it. The user's own posts have none. */
  name?: string;
  text: string;
  when: string;
  /** True for the user's own. */
  yours?: boolean;
}

/** A post's stable key: the Worker's id, or, for one without an id yet, when it was posted and what it says. */
export function postKey(post: MemberPost) {
  return post.id ?? `${post.when}-${post.text}`;
}

/** A problem, rabble, or campaign, as a card in a feed and on its own page. */
export interface SessionItem {
  id: string;
  kind: FeedKind;
  title: string;
  place: string;
  locationDetail?: LocationDetail;
  distanceMiles?: number;
  /** A photo's URL, or "pin" for a campaign with no photo. */
  thumb: string;
  photos?: number;
  /** People in a rabble or campaign. A problem has none yet. */
  joined?: number;
  joinedByYou: boolean;
  /** When the original report was sent, and to whom. */
  submitted?: string;
  posts: MemberPost[];
  startedCampaign?: boolean;
  /** Reports filed on the problem. */
  reportCount?: number;
  /** True when the user filed a report on the problem. */
  yourReport?: boolean;
  /**
   * False while only its feed card's summary is known and its page's detail (reports, comments, where it was sent) may
   * still be coming, so the page holds that space instead of showing a 0 that then changes (Nielsen 8). Every other
   * item, including one made on this phone, counts as loaded.
   */
  loaded?: boolean;
}

/** One report the user sent, for Your latest reports and its report detail page. */
export interface FiledRabbleReport {
  /** The report detail page's path is /reports/<id>. */
  id: string;
  problemId: string;
  category: string;
  photo?: string;
  location: string;
  responsibleParty: string;
  /** Where FixFinder found the responsible party. */
  source: { name: string; url: string };
  /** The report text the user sent. */
  sent: string;
  /** The date it was sent, like "Nov 12". */
  when: string;
  filedAt: string;
  usesRabblePhoto: boolean;
  /** True once the Worker has it, so its photo is already in the item's photo count. */
  saved?: boolean;
}

/** Report status's sent line: "Sent to Berkeley Public Works · Nov 12". */
export function sentLine(responsibleParty: string, filedAt: string) {
  return `Sent to ${responsibleParty} · ${formatDate(filedAt)}`;
}

/**
 * Whether the user filed a report on this problem or rabble: the summary's yourReport says so, one of its loaded reports
 * is theirs, or it is one of the reports this phone knows the user sent (filedReports). A campaign's posts are comments,
 * not reports, so a campaign is never the user's report. Every "Your report" chip and check asks this.
 */
export function hasYourReport(item: SessionItem, filedReports: FiledRabbleReport[] = []): boolean {
  if (item.kind === "Campaign") return false;
  return Boolean(item.yourReport) || item.posts.some((post) => post.yours)
    || filedReports.some((report) => report.problemId === item.id);
}

/**
 * The user's own report, not yet part of a rabble: it opens as a report, on its report detail page. A feed card knows it
 * from the summary's yourReport before its posts load.
 */
export function isOwnReport(item: SessionItem): boolean {
  return item.kind === "Problem" && hasYourReport(item);
}

/**
 * Whether to offer Start a rabble on a problem: not on the user's own report, which the Worker refuses, and not on a
 * settled one (GLOSSARY.md), where there is nothing left to rally neighbors for. `history` is the problem's updates,
 * newest first, as the session keeps them. Home and the problem's page share this.
 */
export function canStartRabble(item: SessionItem, history: ProblemUpdate[]): boolean {
  return item.kind === "Problem" && !isOwnReport(item) && !isSettled(history[0]);
}

/**
 * Whether to offer an item's join or start action: Start a rabble on a problem as canStartRabble says, Join the rabble
 * unless the rabble is settled (GLOSSARY.md), and Join campaign always, as a campaign has no problem updates. It says
 * nothing about membership: a member keeps their Joined chip and can still leave. `history` is the item's problem
 * updates, newest first, as the session keeps them. Home and the item's page share this.
 */
export function canJoinOrStart(item: SessionItem, history: ProblemUpdate[]): boolean {
  if (item.kind === "Problem") return canStartRabble(item, history);
  return item.kind === "Campaign" || !isSettled(history[0]);
}

/** The page path for an item: the user's own report's /reports/…, or /rabble/…, /campaign/…, or /problem/…. */
export function itemPath(item: SessionItem): string {
  if (isOwnReport(item)) return `/reports/${item.id}`;
  return `/${item.kind.toLowerCase()}/${item.id}`;
}
