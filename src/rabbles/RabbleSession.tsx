import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { ReportEntry } from "../screens/samples.ts";
import { SAMPLE_UPDATES, type ProblemUpdate, type ProblemUpdateKind } from "./updates.ts";
import type { MemberPost, SampleItem } from "./samples.ts";

type SessionItem = SampleItem & { startedCampaign?: boolean };
export type FiledRabbleReport = ReportEntry & { problemId: string; filedAt: string; usesRabblePhoto: boolean };

export function communityPhotoCount(item: SampleItem, filedReports: FiledRabbleReport[]): number {
  const originalCount = item.photos ?? (/^(\/|data:|blob:|https?:)/.test(item.thumb) ? 1 : 0);
  return originalCount + filedReports.filter((report) => report.problemId === item.id && !report.usesRabblePhoto).length;
}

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
  /** The update the user just saved on each problem's page, so Undo survives Show more and Done (Nielsen 3). */
  lastSavedUpdate: Record<string, string>;
  rememberSavedUpdate: (problemId: string, updateId: string | undefined) => void;
  /** The problem whose Problem updates page is open, so its page knows it is coming back from there. */
  historyOpenFor: string | undefined;
  setHistoryOpenFor: (problemId: string | undefined) => void;
  addCampaignComment: (item: SampleItem, text: string) => void;
  recordRabbleReport: (report: Omit<FiledRabbleReport, "photo">, photo: File) => void;
} | null>(null);

export function RabbleSession({ children }: { children: ReactNode }) {
  const [activity, setActivity] = useState<SessionItem[]>([]);
  const [updates, setUpdates] = useState(SAMPLE_UPDATES);
  const [campaignComments, setCampaignComments] = useState<Record<string, MemberPost[]>>({});
  const [filedReports, setFiledReports] = useState<FiledRabbleReport[]>([]);
  const [lastSavedUpdate, setLastSavedUpdate] = useState<Record<string, string>>({});
  const [historyOpenFor, setHistoryOpenFor] = useState<string>();
  const recordedReportIds = useRef(new Set<string>());
  const photoUrls = useRef<string[]>([]);
  useEffect(() => {
    const urls = photoUrls.current;
    return () => urls.splice(0).forEach((url) => URL.revokeObjectURL(url));
  }, []);

  function add(item: SessionItem) {
    setActivity((current) => current.some((entry) => entry.id === item.id) ? current : [item, ...current]);
  }

  function startRabble(problem: SampleItem) {
    add({
      ...problem,
      kind: "Rabble",
      joined: 2,
      joinedByYou: true,
    });
  }

  function join(item: SampleItem) {
    if (item.joined === undefined || item.joinedByYou) return;
    add({ ...item, joined: item.joined + 1, joinedByYou: true });
  }

  function startCampaign(goal: string, location: string, photo: File | null) {
    const thumb = photo ? URL.createObjectURL(photo) : "pin";
    if (photo) photoUrls.current.push(thumb);
    add({
      id: crypto.randomUUID(), kind: "Campaign", title: goal, place: location, thumb,
      joined: 1, joinedByYou: true, posts: [], startedCampaign: true,
    });
  }

  function addUpdate(problemId: string, kind: ProblemUpdateKind, text?: string) {
    const update = { id: crypto.randomUUID(), kind, text, updatedAt: new Date().toISOString(), author: "You" };
    setUpdates((current) => ({ ...current, [problemId]: [update, ...(current[problemId] ?? [])] }));
    return update.id;
  }

  function undoUpdate(problemId: string, updateId: string) {
    setUpdates((current) => ({
      ...current,
      [problemId]: current[problemId]?.filter((update) => update.id !== updateId || update.sample) ?? [],
    }));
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
  }

  function recordRabbleReport(report: Omit<FiledRabbleReport, "photo">, file: File) {
    if (recordedReportIds.current.has(report.id)) return;
    const photo = URL.createObjectURL(file);
    recordedReportIds.current.add(report.id);
    photoUrls.current.push(photo);
    setFiledReports((current) => [{ ...report, photo }, ...current]);
  }

  return <RabbleSessionContext.Provider value={{
    activity, updates, campaignComments, filedReports, startRabble, join, startCampaign,
    addUpdate, undoUpdate, lastSavedUpdate, rememberSavedUpdate, historyOpenFor, setHistoryOpenFor, addCampaignComment, recordRabbleReport,
  }}>{children}</RabbleSessionContext.Provider>;
}

export function useRabbleSession() {
  const session = useContext(RabbleSessionContext);
  if (!session) throw new Error("useRabbleSession must be used within RabbleSession");
  return session;
}
