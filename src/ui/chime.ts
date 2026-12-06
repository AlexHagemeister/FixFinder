// The chime that plays with the Joined beat (DESIGN-SYSTEM.md rule 9): two soft notes made in the browser with Web
// Audio, no audio file. JoinedChip plays it when it pops in fresh, so every way in sounds the same.

/** The two notes, in Hz, rising a fifth: E5 then B5. Kept under 1 kHz, so the chime sounds soft, not shrill. */
export const NOTES = [659.25, 987.77];
/** How long after the first note the second one starts, in seconds. The first is still ringing, so they sound together. */
const NOTE_GAP = 0.12;
/** How loud the chime is at its peak, from 0 to 1. Kept low, so it sits under the visual and never startles. */
const GAIN = 0.09;
/** How long each note takes to reach its peak, in seconds: slow enough that it swells in with no click. */
const ATTACK = 0.02;
/** How long each note rings as it fades to silence, in seconds. */
const DECAY = 1.1;
/** Each note is two pure sines this many cents either side of it, so they shimmer slightly like a soft bell, not a beep. */
const DETUNE = 4;
/** Everything above this, in Hz, is softened by a gentle low-pass, which rounds off any edge. */
const LOWPASS = 2500;
/** A second chime asked for within this many seconds is skipped, so one join never chimes twice. */
const REPEAT_GAP = 0.4;

type AudioContextClass = typeof AudioContext;

let context: AudioContext | null = null;
let lastStart = -Infinity;

function audioContextClass(): AudioContextClass | undefined {
  if (typeof window === "undefined") return undefined;
  return window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextClass }).webkitAudioContext;
}

/**
 * Called inside a tap or key press (the gestures iOS lets start audio). The first one creates the app's one audio
 * context and plays a silent sound to unlock it; later ones only wake it when iOS has suspended it (after the app was
 * in the background). So the chime can play after the tap, on the page the tap opened.
 */
function unlock() {
  try {
    if (!context) {
      const Context = audioContextClass();
      if (!Context) return;
      // "ambient" follows the iPhone's silent switch and mixes with the user's music instead of stopping it (Safari 16.4+).
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
      if (session) session.type = "ambient";
      context = new Context();
      const silence = context.createBufferSource();
      silence.buffer = context.createBuffer(1, 1, 22050);
      silence.connect(context.destination);
      silence.start();
    }
    if (context.state !== "running") void context.resume().catch(() => {});
  } catch {
    // No sound is fine: the chime only adds to the beat.
  }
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
function note(audio: AudioContext, output: AudioNode, frequency: number, start: number) {
  const level = audio.createGain();
  level.gain.setValueAtTime(0.0001, start);
  level.gain.linearRampToValueAtTime(GAIN, start + ATTACK);
  level.gain.exponentialRampToValueAtTime(0.0001, start + ATTACK + DECAY);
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
    tone.stop(start + ATTACK + DECAY + 0.05);
  }
}

/**
 * Plays the chime now, if a gesture has unlocked sound. Never waits and never asks for anything: without a running
 * context (no tap yet, no Web Audio, as in tests without a fake) it does nothing.
 */
export function playChime() {
  try {
    if (!context || context.state !== "running") return;
    const now = context.currentTime;
    if (now - lastStart < REPEAT_GAP) return;
    lastStart = now;
    const soften = context.createBiquadFilter();
    soften.type = "lowpass";
    soften.frequency.value = LOWPASS;
    soften.connect(context.destination);
    NOTES.forEach((frequency, i) => note(context!, soften, frequency, now + i * NOTE_GAP));
  } catch {
    // No sound is fine.
  }
}

/** For tests: forget the context, so each test starts with sound locked. */
export function resetChimeForTests() {
  context = null;
  lastStart = -Infinity;
}
