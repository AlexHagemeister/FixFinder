// The actions a sign-in prompt can wait on, as the plain data the Worker takes (src/data/types.ts). The prompt stores one
// across the Google round trip and RabbleSession's replayPending sends it on return. Each is safe to send twice: the
// ids are made here, before sending, and joining or starting twice changes nothing.

import type { RecordReportRequest } from "../data/types.ts";
import type { PendingAction } from "../rabbles/RabbleSession.tsx";

export function joinAction(item: { kind: "Rabble" | "Campaign"; id: string }): PendingAction {
  return { route: "join", body: { kind: item.kind, id: item.id } };
}

export function startRabbleAction(problemId: string): PendingAction {
  return { route: "startRabble", body: { problemId } };
}

export function startCampaignAction(goal: string, location: string, photo: File | null): PendingAction {
  return { route: "startCampaign", body: { id: crypto.randomUUID(), goal, location }, ...(photo ? { photo } : {}) };
}

export function commentAction(campaignId: string, text: string): PendingAction {
  return { route: "addComment", params: { id: campaignId }, body: { text } };
}

/**
 * Saving a report from Sent. With `rabblePhotoId`, the report reuses the photo the Worker already has; otherwise the
 * photo is uploaded first and its id added.
 */
export function reportAction(report: Omit<RecordReportRequest, "photoId">, photo: Blob, rabblePhotoId?: string): PendingAction {
  return rabblePhotoId
    ? { route: "recordReport", body: { ...report, photoId: rabblePhotoId } }
    : { route: "recordReport", body: report, photo };
}
