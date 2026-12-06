import { vi } from "vitest";
import { CUES, resetChimeForTests, type Cue } from "../ui/chime.ts";

/**
 * A stand-in for Web Audio, so tests can tell which cues played. jsdom has no AudioContext. Sound starts locked, as in
 * a browser: the first tap or key press unlocks it (chime.ts listens for one). `played()` lists the cues played, in
 * order, told apart by their notes (chime.ts's CUES); `chimes()` counts the positive ones (join, found, sent) and
 * `fails()` the fail cue. `advance(seconds)` moves the audio clock, as time passing between two joins would.
 * `suspended` starts the context asleep, so the waking tap has to resume it first. `background()` does what an iPhone
 * does while the user is in another app (the mail app, the party's form): every context so far turns "interrupted",
 * and resume() on it fails, or with `{ hang: true }` never answers. `contexts()` lists the contexts made, newest last. Each test starts with Sounds on.
 */
export function fakeAudio({ suspended = false } = {}) {
  resetChimeForTests();
  try {
    localStorage.removeItem("fixfinder.sounds");
  } catch {
    // No storage in this test environment.
  }
  // One entry per cue: chime.ts makes one low-pass per cue, then starts each note's sines.
  const groups: number[][] = [];
  let time = 0;
  const param = () => ({ value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} });
  const made: FakeAudioContext[] = [];
  class FakeAudioContext {
    state = suspended ? "suspended" : "running";
    broken: false | "fail" | "hang" = false;
    constructor() { made.push(this); }
    close() {
      this.state = "closed";
      return Promise.resolve();
    }
    destination = {};
    get currentTime() { return time; }
    createBuffer() { return {}; }
    createBufferSource() { return { buffer: null, connect() {}, start() {} }; }
    createBiquadFilter() {
      groups.push([]);
      return { type: "lowpass", frequency: { value: 0 }, connect: <T>(next: T) => next };
    }
    createGain() { return { gain: param(), connect: <T>(next: T) => next }; }
    createOscillator() {
      return {
        type: "sine",
        frequency: { value: 0 },
        detune: { value: 0 },
        connect: <T>(next: T) => next,
        // Each note is two sines started together; count it once.
        start() {
          const group = groups.at(-1);
          if (group && group.at(-1) !== this.frequency.value) group.push(this.frequency.value);
        },
        stop() {},
      };
    }
    resume() {
      if (this.broken === "hang") return new Promise<void>(() => {});
      if (this.broken) return Promise.reject(new Error("InvalidStateError"));
      return Promise.resolve().then(() => { this.state = "running"; });
    }
  }
  vi.stubGlobal("AudioContext", FakeAudioContext);
  const played = (): Cue[] => groups.map((notes) => {
    const match = (Object.keys(CUES) as Cue[]).filter((cue) => CUES[cue].notes.join() === notes.join());
    // join and sent differ by sent's top note, so the match is exact; an unknown sequence fails loudly.
    if (match.length !== 1) throw new Error(`Unknown cue: ${notes.join(", ")}`);
    return match[0]!;
  });
  return {
    played,
    chimes: () => played().filter((cue) => cue !== "fail").length,
    fails: () => played().filter((cue) => cue === "fail").length,
    advance: (seconds: number) => { time += seconds; },
    background: ({ hang = false } = {}) => {
      for (const audio of made) {
        audio.state = "interrupted";
        audio.broken = hang ? "hang" : "fail";
      }
    },
    contexts: () => made.map((audio) => audio.state),
  };
}
