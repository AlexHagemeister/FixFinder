// Pacing for Result's step rows. This holds each step's spinner on screen long enough to read. It never stands in for work.
// Tests replace this module with zeros.

/** The shortest time each step shows as in progress, even when its work finishes sooner. */
export const STEP_MIN_MS = 500;

/** How long Finding who is responsible shows green, naming who it found, before the answer opens (Alex, #146). */
export const FOUND_HOLD_MS = 1000;
