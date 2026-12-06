import { vi } from "vitest";
import { NOTES, resetChimeForTests } from "../ui/chime.ts";

/**
 * A stand-in for Web Audio, so tests can tell whether the Joined chime played. jsdom has no AudioContext. Sound starts
 * locked, as in a browser: the first tap or key press unlocks it (chime.ts listens for one). `chimes()` counts the
 * chimes played; `advance(seconds)` moves the audio clock, as time passing between two joins would. `suspended` starts
 * the context asleep, as iOS leaves it after the app was in the background, so the waking tap has to resume it first.
 */
export function fakeAudio({ suspended = false } = {}) {
  resetChimeForTests();
  const firstNotes: number[] = [];
  let time = 0;
  const param = () => ({ value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} });
  class FakeAudioContext {
    state = suspended ? "suspended" : "running";
    destination = {};
    get currentTime() { return time; }
    createBuffer() { return {}; }
    createBufferSource() { return { buffer: null, connect() {}, start() {} }; }
    createBiquadFilter() { return { type: "lowpass", frequency: { value: 0 }, connect: <T>(next: T) => next }; }
    createGain() { return { gain: param(), connect: <T>(next: T) => next }; }
    createOscillator() {
      return {
        type: "sine",
        frequency: { value: 0 },
        detune: { value: 0 },
        connect: <T>(next: T) => next,
        // A chime's first note may be several sines started together; count it once.
        start() { if (this.frequency.value === NOTES[0] && firstNotes.at(-1) !== time) firstNotes.push(time); },
        stop() {},
      };
    }
    resume() {
      return Promise.resolve().then(() => { this.state = "running"; });
    }
  }
  vi.stubGlobal("AudioContext", FakeAudioContext);
  return {
    chimes: () => firstNotes.length,
    advance: (seconds: number) => { time += seconds; },
  };
}
