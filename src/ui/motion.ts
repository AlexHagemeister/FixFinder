import { useEffect, useLayoutEffect, useRef, useState } from "react";

/**
 * Keeps a part on screen while it plays its exit, so a sheet slides down and a toast fades out instead of vanishing
 * (Nielsen 4). The one exit mechanism for every part that leaves: Sheet and Toast use it, and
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
    // so its cancel can't end the exit early. A reopen cancels the exit, which ends the wait too.
    return whenPlayed(ref.current, () => setPresent(false));
  }, [closing]);

  return {
    present: present || open,
    closing,
    state: closing ? "closing" as const : "open" as const,
    content: open ? content : last.current,
    ref,
  };
}

/** The animations playing on an element now, and on everything inside it with `subtree`. */
function running(element: Element, subtree = false) {
  if (typeof element.getAnimations !== "function") return [];
  return element.getAnimations({ subtree }).filter((animation) => animation.playState === "running" || animation.pending);
}

/** Calls `done` once the animations playing on `element` now (and inside it, with `subtree`) have finished, or at once
 * when nothing plays (no CSS, as in tests). Takes several elements too (a StepList's arriving rows). Returns a cancel
 * for an effect's cleanup. No timers: the CSS owns the timing. */
export function whenPlayed(element: Element | Element[] | null, done: () => void, subtree = false) {
  let current = true;
  const finish = () => {
    if (current) done();
  };
  const elements = element === null ? [] : Array.isArray(element) ? element : [element];
  const animations = elements.flatMap((each) => running(each, subtree));
  // `finished` rejects when an animation is cancelled (the part left early), which ends the wait too.
  if (animations.length === 0) finish();
  else void Promise.allSettled(animations.map((animation) => animation.finished)).then(finish);
  return () => {
    current = false;
  };
}

/**
 * A part's entry beat: the moment that says "that worked", like the Joined chip popping in while its check draws on.
 * With `play`, put `ref` on the part and give it its entry animations while `playing`; `onDone` runs once they have all
 * finished (the part's and everything inside it), so a screen can hold what comes next, like the report sheet after a
 * join, until the beat has played. Without `play`, nothing plays and `onDone` runs at once. Only on mount: a part
 * plays its beat when it arrives, never again while it stays.
 */
export function useEntry<E extends Element = HTMLSpanElement>(play: boolean, onDone?: () => void) {
  const [playing, setPlaying] = useState(play);
  const ref = useRef<E>(null);
  const done = useRef(onDone);
  done.current = onDone;
  // A layout effect, so a part with nothing to play settles before the screen paints.
  useLayoutEffect(() => whenPlayed(play ? ref.current : null, () => {
    setPlaying(false);
    done.current?.();
  }, true), []);
  return { ref, playing };
}

/** Removes a leaving layer (Swap) once its exit has played, or at once with nothing to play. */
export function useLeave<E extends Element = HTMLSpanElement>(onDone: () => void) {
  const ref = useRef<E>(null);
  useLayoutEffect(() => whenPlayed(ref.current, onDone), []);
  return ref;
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

/**
 * For a part whose pieces settle while it is showing, like a step getting its check. `arrived(key, settled)` is true
 * for a piece that settled after the part mounted, and stays true while it stays settled, so ui.css can play its
 * arrival once. A piece already settled when the part mounted never arrives: nothing changed for it (rule 9). A piece
 * that unsettles and settles again arrives again.
 */
export function useArrival() {
  const mounted = useRef(false);
  // Keys that were settled when the part mounted. Only shrinks after mount, so a repeated render is harmless.
  const before = useRef(new Set<string>());
  useEffect(() => {
    mounted.current = true;
  }, []);
  return (key: string, settled: boolean) => {
    if (!settled) {
      before.current.delete(key);
      return false;
    }
    if (!mounted.current) {
      before.current.add(key);
      return false;
    }
    return !before.current.has(key);
  };
}

type Box = { left: number; top: number; width: number; height: number };

/** Where a morph starts, relative to where its element lands. Insets and radius are in the landed element's pixels. */
export type MorphStart = { x: number; y: number; scale: number; insetX: number; insetY: number; radius: number };

/**
 * The start of a morph from box `from` to box `to`: one uniform scale, so a photo never stretches, plus the move
 * between their centers, and the crop (insets, corner radius) that shows only `from`'s shape at the start.
 */
export function morphFrom(from: Box, to: Box, radius = 0): MorphStart {
  const scale = Math.max(from.width / to.width, from.height / to.height);
  return {
    x: from.left + from.width / 2 - (to.left + to.width / 2),
    y: from.top + from.height / 2 - (to.top + to.height / 2),
    scale,
    insetX: (to.width - from.width / scale) / 2,
    insetY: (to.height - from.height / scale) / 2,
    radius: radius / scale,
  };
}

/**
 * One thing shown in two layouts of the same screen, like the photo on Result: its card while FixFinder works, full
 * width once the answer is in. Put the returned ref on the element in each layout. When the layout changes and a new
 * element takes the ref, it grows from where and how big the old one was, cropped to the old one's shape (its box and
 * corner radius), so the user sees one thing move instead of a new screen (system image, Nielsen 1).
 *
 * `key` names what is shown (a photo's URL): a new key starts fresh, so one photo never turns into another. Nothing
 * waits for the morph and it never blocks a tap: the element is in its place from the first frame, only drawn moving.
 * ui.css owns the timing (`.ui-morph`), and Reduce Motion turns the morph into a fade in place. With nothing to play
 * (no CSS, as in tests), nothing happens.
 */
export function useMorph<E extends HTMLElement = HTMLDivElement>(key: string) {
  const ref = useRef<E>(null);
  const last = useRef<{ element: E; key: string; box: Box; radius: number } | null>(null);

  // Every commit: compare with the element the last commit showed, then remember this one.
  useLayoutEffect(() => {
    const element = ref.current;
    const before = last.current;
    if (!element) {
      last.current = null;
      return;
    }
    if (before?.element === element) {
      if (!element.classList.contains("ui-morph")) before.box = boxOf(element);
      return;
    }
    const box = boxOf(element);
    if (before && before.key === key) startMorph(element, morphFrom(before.box, box, before.radius));
    last.current = { element, key, box, radius: parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0 };
  });

  // The page can scroll between commits; keep the remembered box where the element is on screen now.
  useEffect(() => {
    const update = () => {
      const current = last.current;
      if (current?.element.isConnected && !current.element.classList.contains("ui-morph")) current.box = boxOf(current.element);
    };
    window.addEventListener("scroll", update, { capture: true, passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, { capture: true });
      window.removeEventListener("resize", update);
    };
  }, []);

  return ref;
}

const MORPH_PROPS = ["--ui-morph-x", "--ui-morph-y", "--ui-morph-scale", "--ui-morph-inset-x", "--ui-morph-inset-y", "--ui-morph-radius"];

function boxOf(element: HTMLElement): Box {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { left, top, width, height };
}

function startMorph(element: HTMLElement, start: MorphStart) {
  if (!start.scale || !Number.isFinite(start.scale)) return;
  const values = [start.x, start.y, start.scale, start.insetX, start.insetY, start.radius];
  MORPH_PROPS.forEach((name, i) => element.style.setProperty(name, i === 2 ? String(values[i]) : `${values[i]}px`));
  element.classList.add("ui-morph");
  const finish = () => {
    element.classList.remove("ui-morph");
    for (const name of MORPH_PROPS) element.style.removeProperty(name);
  };
  whenPlayed(element, finish);
}

/**
 * Runs `then` once the motion now playing on `elements` has finished, or at once when nothing plays. For work that
 * would measure the page mid-move, like scrolling an answer into view.
 */
export function afterMotion(elements: (HTMLElement | null)[], then: () => void) {
  const animations = elements.flatMap((element) => (element ? running(element) : []));
  if (animations.length === 0) then();
  else void Promise.allSettled(animations.map((animation) => animation.finished)).then(then);
}
