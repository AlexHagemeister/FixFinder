// Generates index.html for the FixFinder video from the cut list below.
// Run: node build.mjs   (then: npx hyperframes check / render)
// Every time in a block is local to that block's voiceover file (seconds from
// the first word), taken from the Whisper word timings in timing/vo*.json.
// Change a number here and rebuild; nothing else holds times.
import { writeFileSync } from "node:fs";

const FOOT = "media/work/footage.mp4"; // street footage, 1920x1080, 30 fps
const SCREEN = "media/work/screen.mp4"; // iPhone screen recording, 500x1080
const SIM = "media/work/sim.mp4"; // Simulator practice take, 496x1080

// Where each voiceover block starts on the video's timeline, and how long its slot is.
const BLOCKS = {
  b1: { start: 0.4, len: 18.9, vo: "media/work/vo1.wav", voLen: 18.6 },
  b2: { start: 19.3, len: 14.3, vo: "media/work/vo2.wav", voLen: 12.9 },
  b3: { start: 34.0, len: 13.5, vo: "media/work/vo3.wav", voLen: 13.5 },
  b4: { start: 47.7, len: 11.0, vo: "media/work/vo4.wav", voLen: 11.0 },
  b5: { start: 59.0, len: 8.0, vo: "media/work/vo5.wav", voLen: 5.9 },
};
const TOTAL = 67;

// ---- Cut list -------------------------------------------------------------
// Each clip: at = block-local start, dur = time on screen, src = source second,
// rate = playback speed (source seconds per second), x = how far to shift the
// 1920-wide footage left (source pixels) so the right part shows in the panel.

// Block 1: the problem. Text carries it; the wide street shot sits under
// "someone should really fix that".
const b1Footage = [{ at: 8.2, dur: 5.0, src: 0.1, rate: 0.55 }];

// Block 2: Task 1, split screen. Footage panel (left) and phone (right).
const b2Screen = [
  { at: 0.0, dur: 1.56, src: 1.3 }, // Home, tap the camera button
  { at: 1.56, dur: 0.88, src: 4.15, rate: 1.5 }, // camera, shutter, Use Photo
  { at: 2.44, dur: 2.18, src: 8.34 }, // ticks at 9.44 and 10.13 land on "problem", "location"
  { at: 4.62, dur: 2.08, src: 13.52 }, // third tick at 14.8 lands on "responsible"; Result opens
  { at: 6.7, dur: 0.46, still: "media/work/result-still.png" }, // hold Result
  { at: 7.16, dur: 1.28, src: 15.62 }, // tap Draft the report, Check the report
  { at: 8.44, dur: 4.2, src: 21.5 }, // Copy and open the form, the form, the paste
  { at: 12.64, dur: 1.66, src: 28.6 }, // Did you submit, Sent
];
const b2Footage = [
  { at: 0.0, dur: 1.56, src: 0.6, x: 130 }, // wide: she stands over the boxes
  { at: 1.56, dur: 0.88, src: 3.9, rate: 1.5 }, // close-up, taking the photo
  { at: 2.44, dur: 2.18, src: 8.34 }, // close-up, the report working
  { at: 4.62, dur: 3.82, src: 15.0 }, // her face, reading
  { at: 8.44, dur: 4.2, src: 23.0 }, // over the shoulder, the form
  { at: 12.64, dur: 1.66, src: 28.6, x: 650 }, // she smiles
];

// Block 3: the feed and a rabble (Simulator practice take, stand-in).
const b3Sim = [
  { at: 0.0, dur: 3.4, src: 3.0 }, // Home feed, tap the Pothole
  { at: 3.4, dur: 1.6, src: 6.4 }, // the problem page opens
  { at: 5.0, dur: 2.0, src: 14.5 }, // Start a rabble
  { at: 7.0, dur: 1.7, src: 24.5 }, // the rabble page, Joined
  { at: 8.7, dur: 1.8, src: 35.0 }, // Problem updates
  { at: 10.5, dur: 1.3, src: 49.5 }, // Add update
  { at: 11.8, dur: 1.7, src: 166.0, rate: 5 }, // Mark as resolved, saved
];

// Block 4: campaigns (same take).
const b4Sim = [
  { at: 0.0, dur: 2.5, src: 203.8 }, // Start a campaign form
  { at: 2.5, dur: 1.7, src: 233.0 }, // the title appears
  { at: 4.2, dur: 1.4, src: 253.0 }, // the location appears
  { at: 5.6, dur: 2.0, src: 262.0, rate: 7 }, // Start a campaign, lands on Near you
  { at: 7.6, dur: 1.6, src: 283.0, rate: 3.1 }, // scroll to the drinking fountain
  { at: 9.2, dur: 1.8, src: 293.5, rate: 2.5 }, // Join campaign, the sparks
];

// Block 5: the close. Her smile full frame, then the end card.
const b5Footage = [{ at: 0.0, dur: 5.8, src: 28.3, rate: 0.7 }];
const END_CARD_AT = 5.8;

// ---- On-screen words (block-local in/out times) ----------------------------
const b1Words = [
  { text: "Potholes", at: 1.98, out: 7.9, slot: "list", row: 0 },
  { text: "Dark streetlights", at: 2.74, out: 7.9, slot: "list", row: 1 },
  { text: "Smashed bus shelters", at: 3.94, out: 7.9, slot: "list", row: 2 },
  { text: "Someone should really fix that.", at: 9.26, out: 13.1, slot: "quote" },
  { text: "Who to report it to?", at: 14.04, out: 18.7, slot: "list", row: 0 },
  { text: "How to reach them?", at: 15.16, out: 18.7, slot: "list", row: 1 },
  { text: "What to write?", at: 16.12, out: 18.7, slot: "list", row: 2 },
];
// The three hurdles from block 1 come back in block 2 and get ticked off.
const b2Hurdles = [
  { text: "Who to report it to", tick: 5.9 },
  { text: "What to write", tick: 7.56 },
  { text: "How to reach them", tick: 9.44 },
];
const b3Words = [
  { text: "Problems near you", at: 1.04, out: 3.6 },
  { text: "Start a rabble", at: 4.24, out: 8.5 },
  { text: "Back a problem your neighbors reported", at: 5.2, out: 8.5, small: true },
  { text: "See updates", at: 9.82, out: 13.4, row: 0 },
  { text: "Add your own", at: 10.86, out: 13.4, row: 1 },
  { text: "Mark it resolved", at: 12.5, out: 13.4, row: 2 },
];
const b4Words = [
  { text: "Start a campaign", at: 0.0, out: 7.4 },
  { text: "Rally support for an improvement", at: 1.14, out: 7.4, small: true },
  { text: "On your home screen", at: 8.46, out: 10.9, row: 0 },
  { text: "Join with a tap", at: 9.92, out: 10.9, row: 1 },
];
const b5Words = [{ text: "We're all in this together.", at: 0.0, out: 5.6, slot: "quote" }];

// ---- Build ----------------------------------------------------------------
const r = (n) => Math.round(n * 1000) / 1000;
let uid = 0;
const tweens = [];
const html = [];

// One <video> (or still) per cut, absolutely placed inside an untimed panel.
function clips(list, block, src, { scale = 1, cls = "" } = {}) {
  return list
    .map((c) => {
      const start = r(BLOCKS[block].start + c.at);
      const id = `${block}-clip-${uid++}`;
      const shift = c.x ? ` style="left:${r(-c.x * scale)}px"` : "";
      if (c.still) {
        return `<img id="${id}" class="clip ${cls}" src="${c.still}" data-start="${start}" data-duration="${r(c.dur)}" data-track-index="1" />`;
      }
      const rate = c.rate ? ` data-playback-rate="${c.rate}"` : "";
      return `<video id="${id}" class="clip ${cls}" src="${src}" data-start="${start}" data-duration="${r(c.dur)}" data-media-start="${c.src}"${rate} data-track-index="1" muted playsinline${shift}></video>`;
    })
    .join("\n        ");
}

// A wrapper that is visible only during its block (opacity, since it is not a timed clip).
function scene(block, inner) {
  const id = `scene-${block}`;
  const { start, len } = BLOCKS[block];
  tweens.push(`tl.set("#${id}", { opacity: 1 }, ${r(start - 0.01)});`);
  tweens.push(`tl.set("#${id}", { opacity: 0 }, ${r(start + len)});`);
  html.push(`<div id="${id}" class="scene">${inner}</div>`);
}

// A phrase that slides up into place and fades out.
function word(block, w, extraCls = "") {
  const id = `w-${uid++}`;
  const t = BLOCKS[block].start;
  tweens.push(
    `tl.fromTo("#${id}", { opacity: 0, y: 36 }, { opacity: 1, y: 0, duration: 0.45, ease: "power3.out" }, ${r(t + w.at)});`,
  );
  tweens.push(`tl.to("#${id}", { opacity: 0, duration: 0.3, ease: "power2.in" }, ${r(t + w.out - 0.3)});`);
  return `<div id="${id}" class="word ${w.small ? "small" : ""} ${extraCls}">${w.text}</div>`;
}

const rows = (block, list) =>
  [0, 1, 2]
    .map((row) => `<div class="row">${list.filter((w) => (w.row ?? 0) === row).map((w) => word(block, w)).join("")}</div>`)
    .join("");

// Block 1
{
  const list = b1Words.filter((w) => w.slot === "list");
  const quote = b1Words.filter((w) => w.slot === "quote");
  const t = BLOCKS.b1.start;
  tweens.push(`tl.fromTo("#b1-shot", { opacity: 0 }, { opacity: 1, duration: 0.6 }, ${r(t + 8.2)});`);
  tweens.push(`tl.to("#b1-shot", { opacity: 0, duration: 0.5 }, ${r(t + 12.7)});`);
  tweens.push(`tl.fromTo("#b1-shot .zoom", { scale: 1 }, { scale: 1.08, duration: 5, ease: "none" }, ${r(t + 8.2)});`);
  scene(
    "b1",
    `<div id="b1-shot" class="full"><div class="zoom">${clips(b1Footage, "b1", FOOT)}</div><div class="shade"></div></div>
      <div class="stack center">${rows("b1", list)}</div>
      <div class="stack center quote">${quote.map((w) => word("b1", w, "big")).join("")}</div>`,
  );
}

// Block 2
{
  const t = BLOCKS.b2.start;
  const hurdles = b2Hurdles
    .map((h, i) => {
      tweens.push(`tl.to("#hurdle-${i}", { color: "#f4f4f2", duration: 0.3 }, ${r(t + h.tick)});`);
      tweens.push(
        `tl.fromTo("#hurdle-${i} .tick", { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.35, ease: "back.out(2)" }, ${r(t + h.tick)});`,
      );
      return `<div id="hurdle-${i}" class="hurdle"><span class="tick">&#10003;</span><span>${h.text}</span></div>`;
    })
    .join("");
  tweens.push(`tl.fromTo("#b2-footage", { opacity: 0, x: -60 }, { opacity: 1, x: 0, duration: 0.5, ease: "power3.out" }, ${r(t)});`);
  tweens.push(`tl.fromTo("#b2-phone", { opacity: 0, y: 60 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out" }, ${r(t + 0.1)});`);
  tweens.push(`tl.fromTo("#b2-hurdles", { opacity: 0 }, { opacity: 1, duration: 0.5 }, ${r(t + 0.4)});`);
  scene(
    "b2",
    `<div id="b2-footage" class="panel footage">${clips(b2Footage, "b2", FOOT, { scale: 900 / 1080, cls: "foot" })}</div>
      <div id="b2-phone" class="panel phone right">${clips(b2Screen, "b2", SCREEN)}</div>
      <div id="b2-hurdles" class="hurdles">${hurdles}</div>`,
  );
}

// Blocks 3 and 4: the phone moves to the left, words on the right.
for (const [block, sim, words] of [
  ["b3", b3Sim, b3Words],
  ["b4", b4Sim, b4Words],
]) {
  const t = BLOCKS[block].start;
  tweens.push(`tl.fromTo("#${block}-phone", { opacity: 0, y: 60 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out" }, ${r(t)});`);
  scene(
    block,
    `<div id="${block}-phone" class="panel phone left">${clips(sim, block, SIM)}</div>
      <div class="stack side">${rows(block, words)}</div>`,
  );
}

// Block 5
{
  const t = BLOCKS.b5.start;
  tweens.push(`tl.fromTo("#b5-shot .zoom", { scale: 1 }, { scale: 1.06, duration: 5.8, ease: "none" }, ${r(t)});`);
  tweens.push(`tl.to("#b5-shot", { opacity: 0, duration: 0.5 }, ${r(t + END_CARD_AT - 0.3)});`);
  tweens.push(
    `tl.fromTo("#endcard", { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.6, ease: "power3.out" }, ${r(t + END_CARD_AT)});`,
  );
  scene(
    "b5",
    `<div id="b5-shot" class="full"><div class="zoom">${clips(b5Footage, "b5", FOOT)}</div><div class="shade"></div></div>
      <div class="stack center low">${b5Words.map((w) => word("b5", w, "big")).join("")}</div>
      <div id="endcard" class="endcard">
        <svg viewBox="0 0 24 24" width="120" height="120" fill="none" stroke="#4c9aff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>
        <div class="name">FixFinder</div>
        <div class="team">Team Octopod &middot; CS 160</div>
      </div>`,
  );
}

const audio = Object.entries(BLOCKS)
  .map(
    ([k, b]) =>
      `<audio id="vo-${k}" src="${b.vo}" data-start="${b.start}" data-duration="${b.voLen}" data-track-index="10" data-volume="1"></audio>`,
  )
  .join("\n      ");

const page = `<!doctype html>
<!-- Generated by build.mjs. Edit the cut list there, not this file. -->
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <title>FixFinder video</title>
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
    <style>
      @font-face { font-family: "Plus Jakarta Sans"; font-weight: 500; src: url("fonts/plus-jakarta-sans-latin-500-normal.woff2") format("woff2"); }
      @font-face { font-family: "Plus Jakarta Sans"; font-weight: 700; src: url("fonts/plus-jakarta-sans-latin-700-normal.woff2") format("woff2"); }
      @font-face { font-family: "Plus Jakarta Sans"; font-weight: 800; src: url("fonts/plus-jakarta-sans-latin-800-normal.woff2") format("woff2"); }
      body { margin: 0; background: #0f1012; color: #f4f4f2; font-family: "Plus Jakarta Sans", sans-serif; }
      #root { position: relative; width: 100%; height: 100%; overflow: hidden; background: #0f1012; }
      .scene { position: absolute; inset: 0; opacity: 0; }
      .full { position: absolute; inset: 0; overflow: hidden; }
      .full .zoom { position: absolute; inset: 0; }
      .full video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
      .shade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(15,16,18,0.35), rgba(15,16,18,0.78)); }
      .panel { position: absolute; top: 90px; height: 900px; overflow: hidden; background: #17181b; }
      .panel.footage { left: 90px; width: 800px; border-radius: 36px; }
      .panel.footage .foot { position: absolute; top: 0; left: 0; width: 1600px; height: 900px; }
      .panel.phone { width: 417px; border-radius: 52px; box-shadow: 0 0 0 6px #1e1f23, 0 30px 80px rgba(0,0,0,0.6); }
      .panel.phone.right { left: 980px; }
      .panel.phone.left { left: 300px; }
      .panel.phone video, .panel.phone img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
      .stack { position: absolute; display: flex; flex-direction: column; gap: 28px; }
      .stack.center { inset: 0; align-items: center; justify-content: center; text-align: center; }
      .stack.center.low { justify-content: flex-end; padding-bottom: 150px; }
      .stack.side { left: 860px; right: 120px; top: 0; bottom: 0; justify-content: center; }
      .row { position: relative; min-height: 104px; }
      .stack.center .row { width: 1500px; text-align: center; }
      .row .word { position: absolute; left: 0; right: 0; top: 0; }
      .word { white-space: nowrap; font-weight: 800; font-size: 76px; line-height: 1.12; letter-spacing: -0.03em; opacity: 0; }
      .word.small { font-weight: 500; font-size: 40px; letter-spacing: -0.01em; color: #a1a3aa; top: 100px; }
      .word.big { font-size: 96px; }
      .quote .word { position: absolute; left: 160px; right: 160px; }
      .hurdles { position: absolute; left: 1460px; right: 60px; top: 0; bottom: 0; display: flex; flex-direction: column; justify-content: center; gap: 44px; }
      .hurdle { display: flex; align-items: center; gap: 18px; font-weight: 700; font-size: 38px; line-height: 1.15; color: #6c6e75; }
      .hurdle .tick { display: grid; place-items: center; flex: none; width: 52px; height: 52px; border-radius: 50%; background: #2fbf71; color: #0f1012; font-size: 32px; opacity: 0; }
      .endcard { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 20px; opacity: 0; }
      .endcard .name { font-weight: 800; font-size: 120px; letter-spacing: -0.03em; }
      .endcard .team { font-weight: 500; font-size: 40px; color: #a1a3aa; }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-width="1920" data-height="1080" data-duration="${TOTAL}">
      ${html.join("\n      ")}
      ${audio}
    </div>
    <script>
      const tl = gsap.timeline({ paused: true });
      ${tweens.join("\n      ")}
      window.__timelines["main"] = tl;
    </script>
  </body>
</html>
`;
writeFileSync(new URL("./index.html", import.meta.url), page);
console.log(`index.html written: ${TOTAL}s, ${uid} elements`);
