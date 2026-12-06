import { onTestFinished } from "vitest";

/**
 * A stand-in for the vibration API (navigator.vibrate), so tests can tell which haptics a cue gave. jsdom has none,
 * like an iPhone or a desktop browser, so without this fake every haptic does nothing. `felt()` lists each vibration
 * pattern asked for, in order. The fake is removed when the test ends.
 */
export function fakeHaptics() {
  const felt: number[][] = [];
  Object.defineProperty(navigator, "vibrate", {
    configurable: true,
    value: (pattern: number | number[]) => {
      felt.push(typeof pattern === "number" ? [pattern] : [...pattern]);
      return true;
    },
  });
  onTestFinished(() => {
    delete (navigator as { vibrate?: unknown }).vibrate;
  });
  return { felt: () => felt };
}
