import { useSyncExternalStore } from "react";

// Chrome on Android's own install prompt (issue #58), as https://web.dev/articles/customize-install describes. Chrome
// fires `beforeinstallprompt` when FixFinder can be installed, which can be before Home renders, so main.tsx imports
// this module before React mounts and it starts listening at once. FixFinder keeps the event and shows its own
// Install button in the Home Screen steps; a tap calls `prompt()` on it. Once the user answers, or the app is
// installed some other way, the event is dropped (it can't be prompted twice) and the written steps stay.

/** The event Chrome fires; TypeScript's DOM types don't carry it. */
export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform?: string }>;
}

let saved: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function set(event: BeforeInstallPromptEvent | null) {
  saved = event;
  listeners.forEach((listener) => listener());
}

function onBeforeInstallPrompt(event: Event) {
  // Keeps Chrome's own mini-infobar from showing, so the one way in is FixFinder's Install button.
  event.preventDefault();
  set(event as BeforeInstallPromptEvent);
}

function onInstalled() {
  set(null);
}

/** Starts listening. Called once when this module loads; tests call it again after `resetInstallPrompt`. */
export function listenForInstallPrompt(target: Window = window) {
  target.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
  target.addEventListener("appinstalled", onInstalled);
}

if (typeof window !== "undefined") listenForInstallPrompt();

/** True when Chrome has offered its install prompt and it hasn't been used yet. */
export function canPromptInstall(): boolean {
  return saved !== null;
}

/** Opens Chrome's install prompt. Resolves with the user's answer, or null when there was no prompt to open. */
export async function promptInstall(): Promise<"accepted" | "dismissed" | null> {
  const event = saved;
  if (!event) return null;
  try {
    await event.prompt();
    const { outcome } = await event.userChoice;
    return outcome;
  } catch {
    return null;
  } finally {
    // The same event can't be prompted again.
    set(null);
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Whether the Install button can show, kept current as Chrome offers or withdraws its prompt. */
export function useInstallPrompt(): boolean {
  return useSyncExternalStore(subscribe, canPromptInstall, () => false);
}

/** For tests: forget a saved event. */
export function resetInstallPrompt() {
  set(null);
}
