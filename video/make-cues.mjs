// Writes the app's sound cues as WAV files for the video, from the same recipe as src/ui/chime.ts
// (notes, levels, gap and decay are copied from there; keep them in step if the app's cues change).
// Run: node make-cues.mjs
import { writeFileSync } from "node:fs";

const STRUM = [523.25, 659.25, 783.99, 1046.5, 1318.51];
const LEVELS = [0.85, 0.9, 0.95, 0.85, 0.7];
const GAP = 0.05;
const DECAY = 1.1;
const ATTACK = 0.015;
const DETUNE = 4; // cents either side
const CUES = {
  found: { notes: STRUM.slice(0, 2), levels: LEVELS.slice(0, 2) },
  join: { notes: STRUM, levels: LEVELS },
  sent: { notes: [...STRUM, 1567.98], levels: [...LEVELS, 0.45] },
};
const RATE = 48000;
const PEAK = 0.5; // the loudest sample of the fullest cue (sent); set the level in the mix with data-volume

function render({ notes, levels }) {
  const n = Math.ceil((notes.length * GAP + ATTACK + DECAY + 0.1) * RATE);
  const out = new Float64Array(n);
  notes.forEach((f, k) => {
    const t0 = k * GAP;
    for (let i = Math.floor(t0 * RATE); i < n; i++) {
      const t = i / RATE - t0;
      const env = t < ATTACK ? t / ATTACK : Math.pow(0.0001, (t - ATTACK) / DECAY);
      let s = 0;
      for (const c of [-DETUNE, DETUNE]) s += 0.5 * Math.sin(2 * Math.PI * f * Math.pow(2, c / 1200) * t);
      out[i] += levels[k] * env * s;
    }
  });
  return out;
}

const rendered = Object.fromEntries(Object.entries(CUES).map(([k, c]) => [k, render(c)]));
const top = Math.max(...rendered.sent.map(Math.abs));
for (const [name, samples] of Object.entries(rendered)) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((s, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, (s / top) * PEAK)) * 32767), i * 2));
  const head = Buffer.alloc(44);
  head.write("RIFF", 0); head.writeUInt32LE(36 + data.length, 4); head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(RATE, 24); head.writeUInt32LE(RATE * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34);
  head.write("data", 36); head.writeUInt32LE(data.length, 40);
  writeFileSync(new URL(`./media/work/cue-${name}.wav`, import.meta.url), Buffer.concat([head, data]));
  console.log(`cue-${name}.wav ${(samples.length / RATE).toFixed(2)}s`);
}
