import { useLayoutEffect, useRef, useState } from "react";

/**
 * Keeps a part on screen while it plays its exit, so a sheet slides down and a toast fades out instead of vanishing
 * (Nielsen 4). The one exit mechanism for every part that leaves: Sheet, Toast, and the photo menu's scrim use it, and
 * so should anything new that comes and goes.
 *
 * Render the part while `present`, put `ref` on the element whose exit is the longest, and set
 * `data-state={state}` on it (or on a parent). ui.css plays the exit on `[data-state="closing"]`, and the part goes away
 * when that element's exit animations finish. No timers: the CSS owns the timing, through the motion tokens.
 *
 * While closing, `content` is what the part showed last while open, so a title or toast text that its screen has
 * already cleared doesn't go blank on the way out. A closing part never blocks a tap: ui.css turns off its pointer
 * events, and the part sets `inert`. Opening again during the exit brings it straight back.
 *
 * With nothing to play (no CSS, as in tests), it goes away at once.
 */
export function usePresence<T, E extends HTMLElement = HTMLDivElement>(open: boolean, content: T) {
  const [present, setPresent] = useState(open);
  if (open && !present) setPresent(true);
  const last = useRef(content);
  if (open) last.current = content;
  const ref = useRef<E>(null);
  const closing = present && !open;

  // A layout effect, so a part with no exit to play is gone before the screen paints, in the same update as its close.
  useLayoutEffect(() => {
    if (!closing) return;
    // Read now, after data-state flipped: these are the exit's animations. An entry still playing was replaced by them,
    // so its cancel can't end the exit early.
    const exits = ref.current ? playing(ref.current) : [];
    if (exits.length === 0) {
      setPresent(false);
      return;
    }
    let current = true;
    // `finished` rejects when an animation is cancelled (a reopen), which ends the wait too.
    void Promise.allSettled(exits.map((animation) => animation.finished)).then(() => {
      if (current) setPresent(false);
    });
    return () => {
      current = false;
    };
  }, [closing]);

  return {
    present: present || open,
    closing,
    state: closing ? "closing" as const : "open" as const,
    content: open ? content : last.current,
    ref,
  };
}

function playing(element: HTMLElement) {
  if (typeof element.getAnimations !== "function") return [];
  return element.getAnimations().filter((animation) => animation.playState === "running" || animation.pending);
}

/**
 * For content that can arrive after its page opened, like a rabble's reports. Returns `appear(key)`, which gives
 * "ui-appear" (a fade in place) to a piece of content once the page's data has arrived, but only if that piece wasn't
 * showing while the page waited. Call it with a stable key (an id) for each piece as it renders. Content that was there
 * from the start, or that showed during the wait, doesn't fade again: nothing changed for it (Nielsen 1).
 * Pair it with held space where the content sits above other content, so nothing is pushed down (Nielsen 8).
 */
export function useAppear(loaded: boolean) {
  const [late] = useState(!loaded);
  // Keys rendered while waiting. Only added to, and only while not loaded, so a repeated render (StrictMode) is harmless.
  const shown = useRef(new Set<string>());
  return (key: string) => {
    if (!loaded) {
      shown.current.add(key);
      return undefined;
    }
    return late && !shown.current.has(key) ? "ui-appear" : undefined;
  };
}
