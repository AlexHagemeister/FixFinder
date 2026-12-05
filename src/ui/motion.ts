import { useLayoutEffect, useRef, useState } from "react";

/**
 * Keeps a part on screen while it plays its exit, so a sheet slides down and a toast fades out instead of vanishing
 * (Nielsen 4). The one exit mechanism for every part that leaves: Sheet, Toast, and the photo menu's scrim use it, and
 * so should anything new that comes and goes.
 *
 * Render the part while `present`, put `ref` on the element whose exit is the longest, and set
 * `data-state={state}` on it (or on a parent). ui.css plays the exit on `[data-state="closing"]`, and the part goes away
 * when that animation ends. No timers: the CSS owns the timing, through the motion tokens.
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
    const element = ref.current;
    if (!element || !isAnimating(element)) {
      setPresent(false);
      return;
    }
    const done = (event: AnimationEvent) => {
      if (event.target === element) setPresent(false);
    };
    element.addEventListener("animationend", done);
    element.addEventListener("animationcancel", done);
    return () => {
      element.removeEventListener("animationend", done);
      element.removeEventListener("animationcancel", done);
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

function isAnimating(element: HTMLElement) {
  if (typeof element.getAnimations !== "function") return false;
  return element.getAnimations().some((animation) => animation.playState === "running" || animation.pending);
}

/**
 * For content that can arrive after its page opened, like a rabble's reports: gives "ui-appear" (a fade in place) once
 * it arrives, if the page first showed without it. Content that was there when the page opened doesn't fade.
 * Pair it with held space where the content sits above other content, so nothing is pushed down (Nielsen 8).
 */
export function useAppear(loaded: boolean) {
  const [late] = useState(!loaded);
  return late && loaded ? "ui-appear" : undefined;
}
