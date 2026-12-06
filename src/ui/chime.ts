import { useSyncExternalStore } from "react";

// The app's sounds (DESIGN-SYSTEM.md rule 9): a few short cues in one soft-bell voice, made in the browser with Web
// Audio, no audio file. Every sound goes through playCue, which holds the shared rules: the Sounds setting in Settings,
// sound unlocked by a tap, and one moment never playing its cue twice. playCue also gives each cue's haptic, so on a
// phone that can vibrate (Android) the moment is felt with Sounds off or the phone on silent (Nielsen 1).
//
// - join: getting into a rabble or campaign (JoinedChip), a quick strum up a major chord.
// - found: the responsible party found on Result, the strum's first two notes.
// - sent: the report went out (Sent's big check), the strum with one more note on top, the fullest cue.
// - fail: leaving, or something that didn't work, two notes stepping down, further apart, and quieter.

/** The C major strum the positive cues share, in Hz, low to high: C5 E5 G5 C6 E6. Swap in another chord here. */
const STRUM = [523.25, 659.25, 783.99, 1046.5, 1318.51];
/** Each strum note's loudness relative to GAIN: even through the middle, the top eased off so it doesn't jab. */
const STRUM_LEVELS = [0.85, 0.9, 0.95, 0.85, 0.7];
/** How long after one strum note the next starts, in seconds. The earlier ones are still ringing, so the chord rings together. */
const STRUM_GAP = 0.05;
/** Sent's extra note on top of the strum: G6, eased down so it adds shimmer, not a jab. */
const SENT_TOP = 1567.98;
const SENT_TOP_LEVEL = 0.45;
/** The fail cue: E5 stepping down to C5, a soft major third, never a buzz or a minor-key alarm. */
const FAIL_NOTES = [659.25, 523.25];
/** Quieter than the strum: two notes ring where the strum has five. */
const FAIL_LEVELS = [0.8, 0.7];
/** The fail cue's notes are further apart than the strum's, so they read as two steps down, not a chord. */
const FAIL_GAP = 0.16;
/** The fail cue rings out a little sooner than the strum. */
const FAIL_DECAY = 0.8;
/** A positive cue's haptic, in ms: one short buzz. */
const TAP = [15];
/** The fail cue's haptic, in ms: two short buzzes with a gap, buzz, pause, buzz. */
const DOUBLE_TAP = [15, 80, 15];

export type Cue = "join" | "found" | "sent" | "fail";

/**
 * Each cue: its notes (Hz) in order, their loudness relative to GAIN, the gap between notes, how long each rings, and
 * its haptic (a vibration pattern in ms, buzz and pause in turn).
 */
export const CUES: Record<Cue, { notes: number[]; levels: number[]; gap: number; decay: number; buzz: number[] }> = {
  join: { notes: STRUM, levels: STRUM_LEVELS, gap: STRUM_GAP, decay: 1.1, buzz: TAP },
  found: { notes: STRUM.slice(0, 2), levels: STRUM_LEVELS.slice(0, 2), gap: STRUM_GAP, decay: 1.1, buzz: TAP },
  sent: { notes: [...STRUM, SENT_TOP], levels: [...STRUM_LEVELS, SENT_TOP_LEVEL], gap: STRUM_GAP, decay: 1.1, buzz: TAP },
  fail: { notes: FAIL_NOTES, levels: FAIL_LEVELS, gap: FAIL_GAP, decay: FAIL_DECAY, buzz: DOUBLE_TAP },
};

/** How loud a note is at its peak, from 0 to 1. Kept low, since several notes ring at once, so it never startles. */
const GAIN = 0.07;
/** How long each note takes to reach its peak, in seconds: a soft pluck with no click. */
const ATTACK = 0.015;
/** Each note is two pure sines this many cents either side of it, so they shimmer slightly like a soft bell, not a beep. */
const DETUNE = 4;
/** Everything above this, in Hz, is softened by a gentle low-pass, which rounds off any edge. */
const LOWPASS = 2500;
/** The same cue asked for again within this many seconds is skipped, so one join never chimes twice. */
const REPEAT_GAP = 0.4;
/** A cue still waiting for sound to wake after this long is dropped, so it never plays late, out of its moment. */
const LATE_MS = 1000;

// The Sounds setting (Settings). On unless the user turned it off; kept on this device, so it works signed out.
const SOUNDS_KEY = "fixfinder.sounds";
/** Kept in memory too, so the toggle still works for this visit where storage is blocked. */
let soundsOff: boolean | null = null;
const soundsListeners = new Set<() => void>();

/** Whether sounds are on: on by default, and on where storage is blocked. */
export function soundsOn(): boolean {
  if (soundsOff === null) {
    try {
      soundsOff = localStorage.getItem(SOUNDS_KEY) === "off";
    } catch {
      soundsOff = false;
    }
  }
  return !soundsOff;
}

/** Turns every cue on or off, and keeps the choice on this device. */
export function setSoundsOn(on: boolean) {
  soundsOff = !on;
  try {
    if (on) localStorage.removeItem(SOUNDS_KEY);
    else localStorage.setItem(SOUNDS_KEY, "off");
  } catch {
    // Nothing to keep it in; it holds for this visit.
  }
  for (const listener of soundsListeners) listener();
}

function subscribeSounds(listener: () => void) {
  soundsListeners.add(listener);
  return () => soundsListeners.delete(listener);
}

/** The Sounds setting, for a screen that shows it: `const [on, setOn] = useSounds()`. */
export function useSounds(): [boolean, (on: boolean) => void] {
  return [useSyncExternalStore(subscribeSounds, soundsOn, () => true), setSoundsOn];
}

type AudioContextClass = typeof AudioContext;

let context: AudioContext | null = null;
/** The wake-up under way, while a context comes back from suspended (resume is async), and when it started. */
let waking: Promise<void> | null = null;
let wakingSince = -Infinity;
/** When each cue last started, on the audio clock. */
let lastStart: Partial<Record<Cue, number>> = {};
/** When each cue's haptic last played, in ms (performance.now): it needs no audio, so it keeps its own clock. */
let lastFelt: Partial<Record<Cue, number>> = {};

function audioContextClass(): AudioContextClass | undefined {
  if (typeof window === "undefined") return undefined;
  return window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextClass }).webkitAudioContext;
}

/**
 * Makes the app's one audio context inside a tap, where iOS lets it start running, and plays a silent sound to unlock
 * it. Any older context is closed first.
 */
function makeContext(Context: AudioContextClass) {
  const old = context;
  if (old) void old.close?.().catch(() => {});
  // "ambient" follows the iPhone's silent switch and mixes with the user's music instead of stopping it (Safari 16.4+).
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session) session.type = "ambient";
  const made = new Context();
  context = made;
  waking = null;
  const silence = made.createBufferSource();
  silence.buffer = made.createBuffer(1, 1, 22050);
  silence.connect(made.destination);
  silence.start();
  return made;
}

/**
 * Called inside a tap or key press (the gestures iOS lets start audio), so a cue can play after the tap, on the page
 * the tap opened. The first one makes the app's audio context. Later ones find it running, or bring it back: after the
 * app was in the background (the mail app, the party's form in another tab), iOS leaves it "interrupted" or
 * "suspended", and resume() from there can fail or never answer. So a context that isn't running is replaced by a new
 * one made in this tap, which starts running (a browser that still starts it asleep gets a resume too). The rest of
 * the same tap (touchend, then click) finds it running, or still waking, and does nothing (wakingNow). It unlocks with Sounds off too, so turning
 * Sounds on plays at once.
 */
function unlock() {
  try {
    const Context = audioContextClass();
    if (!Context) return;
    if (!context || (context.state !== "running" && !wakingNow())) makeContext(Context);
    if (context && context.state !== "running" && !waking) wake(context);
  } catch {
    // No sound is fine: a cue only adds to its moment.
  }
}

/**
 * Whether a wake-up is still under way and young enough to wait for: one this same tap started (a browser that starts
 * a new context suspended; the tap's click comes right after its touchend) must not be replaced by a second context.
 * One older than LATE_MS counts as stuck (iOS can leave resume() on an interrupted context unanswered), so a tap
 * replaces it.
 */
function wakingNow() {
  return waking !== null && performance.now() - wakingSince < LATE_MS;
}

function wake(audio: AudioContext) {
  wakingSince = performance.now();
  const waiting = audio.resume().catch(() => {}).finally(() => {
    if (waking === waiting) waking = null;
  });
  waking = waiting;
  return waiting;
}

const GESTURES = ["touchend", "click", "keydown"] as const;

/**
 * Listens for gestures once for the whole app, in the capture phase so it runs inside the very tap that joins, before
 * the tap's own handler navigates away. It only listens: it never stops or changes the event. Installed when this
 * module first loads, which happens once.
 */
function listen() {
  if (typeof window === "undefined") return;
  for (const type of GESTURES) window.addEventListener(type, unlock, { capture: true, passive: true });
}
listen();

/** One note: two pure sines, a few cents apart, that swell in and ring out with no sustain, like a struck bell. */
function note(audio: AudioContext, output: AudioNode, frequency: number, loudness: number, start: number, decay: number) {
  const level = audio.createGain();
  level.gain.setValueAtTime(0.0001, start);
  level.gain.linearRampToValueAtTime(GAIN * loudness, start + ATTACK);
  level.gain.exponentialRampToValueAtTime(0.0001, start + ATTACK + decay);
  level.connect(output);
  for (const cents of [-DETUNE, DETUNE]) {
    const tone = audio.createOscillator();
    tone.type = "sine";
    tone.frequency.value = frequency;
    tone.detune.value = cents;
    const half = audio.createGain();
    half.gain.value = 0.5;
    tone.connect(half).connect(level);
    tone.start(start);
    tone.stop(start + ATTACK + decay + 0.05);
  }
}

/**
 * Gives a cue's haptic, whether or not Sounds is on; the phone's own haptics setting applies on its own. Only where the
 * vibration API exists (Android). iPhone has none, and the hidden-switch trick doesn't reach it: tested on iOS 27.2
 * (issue #139), a switch flipped from script gives no tick, even inside the tap, and only a switch the user taps
 * directly does. Elsewhere (iPhone, desktop) it does nothing.
 */
function feel(cue: Cue) {
  try {
    if (typeof navigator === "undefined" || !("vibrate" in navigator)) return;
    const now = performance.now();
    if (now - (lastFelt[cue] ?? -Infinity) < REPEAT_GAP * 1000) return;
    lastFelt[cue] = now;
    navigator.vibrate(CUES[cue].buzz);
  } catch {
    // No haptic is fine: it only adds to its moment.
  }
}

/**
 * Gives a cue's haptic (feel), then plays its sound now, if Sounds is on and a gesture has unlocked sound, or as soon
 * as sound wakes (a join right after the app comes back from the background; on iPhone, Result after the photo menu,
 * which can leave sound suspended). Never asks for anything: without a context (no tap yet, no Web Audio, as in tests
 * without a fake) the sound does nothing, and a cue that can't play within about a second is dropped. A screen never
 * calls it for something the user didn't just do.
 */
export function playCue(cue: Cue) {
  feel(cue);
  try {
    if (!soundsOn() || !context) return;
    if (context.state === "running") return ring(context, cue);
    // Waits for the wake-up, but never longer than LATE_MS from now: a resume() that never answers drops the cue. It
    // then plays on whichever context is current, since a tap may have replaced the one that was asleep.
    const asked = Date.now();
    const late = new Promise<void>((done) => setTimeout(done, LATE_MS));
    void Promise.race([waking ?? wake(context), late]).then(() => {
      if (context?.state === "running" && Date.now() - asked <= LATE_MS) ring(context, cue);
    });
  } catch {
    // No sound is fine.
  }
}

function ring(audio: AudioContext, cue: Cue) {
  try {
    const now = audio.currentTime;
    if (now - (lastStart[cue] ?? -Infinity) < REPEAT_GAP) return;
    lastStart[cue] = now;
    const { notes, levels, gap, decay } = CUES[cue];
    const soften = audio.createBiquadFilter();
    soften.type = "lowpass";
    soften.frequency.value = LOWPASS;
    soften.connect(audio.destination);
    notes.forEach((frequency, i) => note(audio, soften, frequency, levels[i] ?? 1, now + i * gap, decay));
  } catch {
    // No sound is fine.
  }
}

/**
 * For tests: forget the context, the Sounds setting, and when each cue last played, so each test starts with sound
 * locked and Sounds on.
 */
export function resetChimeForTests() {
  context = null;
  waking = null;
  wakingSince = -Infinity;
  lastStart = {};
  lastFelt = {};
  soundsOff = null;
}
