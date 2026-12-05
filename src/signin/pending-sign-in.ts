// Keeps the action a sign-in prompt is waiting on, on the phone, while the user is away at Google (issue #74). Going to
// Google and back reloads the page, so memory is gone by the time the user returns; this record survives it, and the
// app sends the action once the user is back and signed in (src/signin/SignIn.tsx).
//
// The same pattern as src/flow/saved-photo.ts, in its own database: adding a store to saved-photo's "fixfinder"
// database would need a version bump there. Every function here settles and never throws. If IndexedDB is missing or
// fails (private mode, a full disk), saving reports false and the prompt says sign-in couldn't start, so the action is
// never lost silently. Tests replace this module.

import type { PendingAction } from "../rabbles/RabbleSession.tsx";

/** A record older than this is thrown away, so an abandoned trip to Google never sends an action much later. */
export const PENDING_SIGN_IN_MAX_AGE_MS = 15 * 60_000;

/** How long a read waits for IndexedDB before giving up. Safari's IndexedDB has been known to hang on open. */
export const PENDING_SIGN_IN_READ_TIMEOUT_MS = 1500;

/** What Sent shows when the user comes back to it from Google, since the report in progress lived in memory. */
export interface SentSnapshot {
  responsibleParty: string;
  /** True when the report went through the party's online portal, false when by email. */
  viaForm: boolean;
  /** True when the responsible party came from the stand-in, so Sent keeps its Sample chip. */
  placeholder: boolean;
  /** Sent's test mode line, or null outside test mode. */
  testMode: string | null;
  description: string;
  location: string;
  /** True when it was filed from a rabble. */
  rabble: boolean;
  /** The rabble's photo, when the report reused it, so the action has no photo of its own to show. */
  photoUrl?: string;
}

export interface PendingSignIn {
  /** The action to send once the user is signed in. */
  action: PendingAction;
  /** Where to land after Google, with any hash, like "/#near-you". */
  after: string;
  /** When the record was written, from Date.now(). */
  savedAt: number;
  /** Set for a report saved from Sent. */
  sent?: SentSnapshot;
}

const DB_NAME = "fixfinder-sign-in";
const STORE = "pending";
// One sign-in is in progress at a time, so the store holds one record under one key.
const KEY = "current";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not available"));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("IndexedDB open was blocked"));
  });
}

/** Runs one request in its own transaction. Resolves once the transaction commits, so leaving for Google keeps the write. */
async function run<T>(mode: IDBTransactionMode, makeRequest: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = makeRequest(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error ?? new Error("IndexedDB transaction aborted"));
    });
  } finally {
    db.close();
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("IndexedDB timed out")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** Saves the action and where to land. Resolves true once it is on the phone. */
export async function savePendingSignIn(record: Omit<PendingSignIn, "savedAt">): Promise<boolean> {
  try {
    const { action } = record;
    // A plain Blob copy of the photo, since some browsers have been unreliable at storing File objects.
    const stored: PendingSignIn = {
      ...record,
      action: action.photo ? { ...action, photo: action.photo.slice(0, action.photo.size, action.photo.type) } : action,
      savedAt: Date.now(),
    };
    await run("readwrite", (store) => store.put(stored, KEY));
    return true;
  } catch {
    return false;
  }
}

/** The saved record, or null when there is none, it cannot be read, or it is older than the limit. */
export async function loadPendingSignIn(now = Date.now()): Promise<PendingSignIn | null> {
  try {
    const record = await withTimeout(
      run<PendingSignIn | undefined>("readonly", (store) => store.get(KEY)),
      PENDING_SIGN_IN_READ_TIMEOUT_MS,
    );
    if (!record?.action?.route || typeof record.after !== "string") return null;
    if (now - record.savedAt > PENDING_SIGN_IN_MAX_AGE_MS) return null;
    return record;
  } catch {
    return null;
  }
}

/** Removes the saved record, if there is one. */
export async function clearPendingSignIn(): Promise<void> {
  try {
    await run("readwrite", (store) => store.delete(KEY));
  } catch {
    // Nothing saved, or no IndexedDB. Either way there is nothing left to remove.
  }
}
