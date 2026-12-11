// Generates index.html for the FixFinder video from the cut list below.
// Run: node build.mjs   (then lint and render: see README.md)
// Every time in a block is local to that block's voiceover file (seconds from
// the first word), taken from the Whisper word timings in timing/vo*.json.
// Change a number here and rebuild; nothing else holds times.
import { writeFileSync } from "node:fs";

const FOOT = "media/work/footage.mp4"; // street footage, 1920x1080, 30 fps
const SCREEN = "media/work/screen.mp4"; // iPhone screen recording, 500x1080
const SIM = "media/work/sim2x.mp4"; // the main take: rabble and campaign
// The three Simulator takes (Dec 7), all 744x1620 so a push-in stays sharp, signed in, from the Home Screen app.
// Taps, marks and scrolls on them are still written in 496x1080 pixels.
const SIM3 = "media/work/sim3x.mp4"; // retake of the Add update ending
const SIM4 = "media/work/sim4x.mp4"; // Home scrolled to Near you, and the Pothole card tapped there (Dec 7 retake)

// Where each voiceover block starts on the video's timeline, and how long its slot is.
const BLOCKS = {
  b1: { start: 0.4, len: 18.9, vo: "media/work/vo1.wav", voLen: 18.6 },
  // Block 2's voice is spaced out with pauses, so it plays as two pieces (b2Voice below), not one file.
  b2: { start: 19.3, len: 15.9 },
  b3: { start: 35.6, len: 15.1, vo: "media/work/vo3.wav", voLen: 13.5 },
  b4: { start: 50.7, len: 12.2, vo: "media/work/vo4.wav", voLen: 11.0 },
  // lead: the dots gather for a moment before the voice and the line start.
  b5: { start: 62.9, len: 11.9, lead: 0.3, vo: "media/work/vo5.wav", voLen: 5.9 },
};
const TOTAL = 74.8;

// ---- Cut list -------------------------------------------------------------
// Each clip: at = block-local start, dur = time on screen, src = source second,
// rate = playback speed (source seconds per second), x = how far to shift the
// 1920-wide footage left (source pixels) so the right part shows in the panel.

// Block 2: Task 1, split screen. Footage panel (left) and phone (right).
// The voice runs as recorded, in two pieces, with one added pause between them (after "fixing it"),
// where the Result screen holds and labels name what was found. Alex ruled out every other added
// pause (Dec 7): they broke the flow. Every `at` here is seconds from the block's start.
//
// `from` is where the piece starts in vo2.wav, so a word at w seconds in timing/vo2.json lands at
// at + (w - from): w + 0.6 in the first piece, w + 1.5 in the second.
const b2Voice = [
  { id: "1", at: 0.6, len: 7.18, from: 0.0 }, // "FixFinder makes it easy. Just take a photo ... responsible for fixing it."
  { id: "2", at: 8.68, len: 5.72, from: 7.18 }, // "It then drafts your report and takes you straight ... the agency's web form."
];
// The phone's screen. Jumps in the source are placed where the screen is still before and after
// (a menu, the photo review, a waiting step), so they don't show. `fade` eases in a cut that does show.
const b2Screen = [
  { at: 0.0, dur: 2.5, src: 1.0, rate: 0.46 }, // Home, slowed (it is still) to sit under the title; the camera button is tapped at source 2.15
  { at: 2.5, dur: 1.5, src: 3.0, rate: 1.25 }, // menu, Take Photo (3.45) on "take a photo", the camera, the shutter (4.6)
  { at: 4.0, dur: 0.45, src: 5.7 }, // Use Photo (5.85), Working on your report
  { at: 4.45, dur: 1.15, src: 9.29 }, // steps 1 and 2 turn green (9.44, 10.13), just after "problem" and "location"
  { at: 5.6, dur: 1.69, src: 13.9 }, // step 3 turns green (14.8) on "responsible"; Result opens (15.07)
  { at: 7.29, dur: 1.81, still: "media/work/result-still.png" }, // hold Result through the pause
  { at: 9.1, dur: 1.5, src: 15.6 }, // Draft the report is tapped on "drafts"; Check the report
  { at: 10.6, dur: 3.0, src: 23.07, rate: 1.44, fade: true }, // the city's form on "reporting channel", loading trimmed; the paste lands (26.42)
  { at: 13.6, dur: 2.3, src: 28.3, fade: true }, // Did you submit; Yes (28.93); Sent (29.0) as the voice ends
];
// The street footage. Its cuts never fall on the same instant as a screen cut. Where her phone is
// readable (the close-up) it runs in step with the screen.
const b2Footage = [
  { at: 0.0, dur: 2.6, src: 0.3, x: 130 }, // wide: she stands over the boxes
  { at: 2.6, dur: 3.3, src: 4.2 }, // close-up of the phone, in step with the screen as the photo is taken
  { at: 5.9, dur: 5.0, src: 15.3 }, // her face, reading
  { at: 10.9, dur: 3.0, src: 23.6 }, // over her shoulder, the form
  { at: 13.9, dur: 2.0, src: 28.6, x: 650 }, // she smiles
];
// Taps, drawn on the phone: at = when the screen reacts (the finger is drawn just before), x and y = where, in the screen recording's
// own pixels (500 x 1080).
const b2Taps = [
  { at: 2.5, x: 438, y: 968 }, // the camera button
  { at: 2.86, x: 300, y: 883 }, // Take Photo
  { at: 3.78, x: 250, y: 885 }, // the shutter
  { at: 4.15, x: 428, y: 990 }, // Use Photo
  { at: 9.1, x: 248, y: 910 }, // Draft the report
  { at: 10.58, x: 248, y: 970 }, // Copy and open the form
  { at: 14.23, x: 248, y: 910 }, // Yes, I submitted it
];
// Scrolls, drawn as a dot that travels: from y to y2 over dur.
const b2Scrolls = [];
// Labels beside the phone. y = the height on the phone they point at (screen pixels).
// Placeholder wording and look: the polish pass restyles them.
const b2Labels = [
  { text: "The problem", at: 6.95, out: 9.0, y: 480 },
  { text: "The location", at: 7.2, out: 9.0, y: 672 },
];
// The pair sits centered while there is no text beside it, then slides left once to make room.
const b2Slide = { at: 6.0, dur: 0.65, by: 216 };
// The two ways a report goes out, named as the voice names them; the one taken here stays lit.
// Drawn as a branch out of the phone: a stem, then one arm per path. Each arm lands on its word.
const b2Paths = [
  { text: "Email", at: 12.58 },
  { text: "Web form", at: 13.66, lit: true },
];
// The route, drawn top to bottom beside the phone and left on screen: the report, the
// reporting channel, then the fork into the two paths. Each step appears as the voice reaches it.
const b2Route = [
  { title: "Report drafted", at: 9.3, y: 220 },
  { title: "Right channel", at: 10.95, y: 450 },
];
const b2Branch = { stem: 12.0, y: 712, settle: 14.05 };
// The line the section opens on, one piece per beat of the voice (block seconds).
const b2Title = { words: [{ text: "FixFinder", at: 0.55 }, { text: "makes it", at: 1.1 }, { text: "easy.", at: 1.46, hl: true }], out: 2.0, stageIn: 1.2 };
const TYPE = 0.03; // seconds per letter for typed-out text
// The app's own sound cues (made by make-cues.mjs from src/ui/chime.ts).
const b2Cues = [
  { cue: "found", at: 6.5 },
  { cue: "sent", at: 14.3 },
];

// Block 3: the feed and a rabble (Simulator clean take, sim2.mp4). Cuts fall on a tap, so each
// jump in the source reads as the screen answering the finger.
const b3Sim = [
  // The opening comes from a retake (sim4): Home scrolls to the Near you feed and the Pothole is tapped on
  // its card there, not on the Is this still there? row, which is not what "rabble" is about (Alex, Dec 7).
  { at: 0.0, dur: 0.6, src: 2.0, file: SIM4 }, // Home
  { at: 0.6, dur: 2.6, src: 2.7, rate: 2.0, file: SIM4 }, // two swipes down to the feed, under "the feed of problems near you"
  { at: 3.2, dur: 1.25, src: 11.5, file: SIM4 }, // the feed holds: the Pothole card, a problem with Start a rabble on it
  { at: 4.45, dur: 1.05, src: 4.0 }, // the card tapped on "rabble": the problem page (loading trimmed)
  { at: 5.5, dur: 1.2, src: 9.74 }, // Start a rabble on "back a problem": Joined, and the File your own report sheet
  { at: 6.7, dur: 4.0, src: 14.24, rate: 0.93 }, // Not now: the rabble page, Joined, 2 joined; its Report status carries "see updates"
  // The ending comes from a short retake (sim3): nothing is typed, the Resolved choice is used instead.
  // The Problem updates page is not visited: five taps in four seconds was too many (Alex, Dec 7).
  { at: 10.7, dur: 2.05, src: 10.95, file: SIM3 }, // the same page; Add update pressed as the voice says "add" (10.86): the empty sheet rises
  { at: 12.75, dur: 0.6, src: 16.0, file: SIM3 }, // Resolved chosen (16.15) as the voice says "resolved" (12.82)
  { at: 13.35, dur: 1.75, src: 19.97, file: SIM3 }, // Submit update (20.07): the sheet leaves, the green Resolved line arrives and holds
  // The beat before Block 4: the screen dissolves to Home while the phone pans up, so Block 4 picks up the same phone.
  { at: 14.5, dur: 0.6, still: "media/work/sim2-home.png", fade: 0.45, track: 2 },
];
// Outlines on the take while the voice names a part: x, y, w, h in its own pixels.
const b3Marks = [
  { at: 3.5, out: 4.4, x: 27, y: 497, w: 442, h: 189 }, // the Pothole card in the feed, before it is tapped
  { at: 9.6, out: 10.75, x: 14, y: 600, w: 468, h: 170 }, // Report status and the latest update, through "see updates"
  { at: 11.35, out: 12.0, x: 22, y: 690, w: 452, h: 119 }, // the note box, on "their own"
];
// Taps on the Simulator take: x and y in its own pixels (496 x 1080).
const b3Taps = [
  { at: 4.45, x: 200, y: 566 }, // the Pothole card
  { at: 5.5, x: 248, y: 974 }, // Start a rabble
  { at: 6.7, x: 248, y: 980 }, // Not now
  { at: 10.86, x: 93, y: 813 }, // Add update, on "add"
  { at: 12.85, x: 248, y: 617 }, // Resolved
  { at: 13.45, x: 248, y: 912 }, // Submit update
];
const b3Scrolls = [{ at: 0.6, dur: 0.6, x: 248, y: 840, y2: 440 }, { at: 1.9, dur: 0.6, x: 248, y: 840, y2: 440 }];
// The camera on the phone: each entry moves it. y = the height on the take to centre and s = how far in
// (push in, or pan when already in); no y = pull back to the whole phone. A move is done about half a
// second before the tap it is for, and the phone pulls back only when a whole new page arrives.
// at: 0 = the phone arrives already there.
// Both blocks stay pushed in the whole time and only pan: pulling back and forth was dizzying (Alex, Dec 7).
const b3Zooms = [
  { at: 0, y: 728, s: 1.6 }, // the lower screen: the Pothole (3.4), Start a rabble (5.3), the sheet, Not now (6.5)
  { at: 6.75, y: 480, s: 1.6 }, // pan up: the Joined badge, 2 joined
  { at: 8.75, y: 728, s: 1.6 }, // pan down: Report status on "see updates", then Add update, Resolved, Submit update, the green line
  { at: 14.3, y: 460, s: 1.6 }, // pan up to where Block 4 starts, as the screen dissolves to Home
];
const b4Zooms = [
  { at: 0, y: 460, s: 1.6 }, // the upper screen: the Start a campaign card (0.73), then the form's fields
  { at: 6.4, y: 800, s: 1.6 }, // pan down: the Start a campaign button lights, the tap (7.4)
  { at: 7.55, y: 460, s: 1.6 }, // pan up: the new campaign on top, the scroll, Join campaign (10.03)
];

// Block 4: campaigns (same take).
const b4Sim = [
  // Home holds as a freeze frame while the card is outlined and pressed; the take jumps to the form in one
  // frame with no pressed look, which read as erratic right after the handover (Alex, Dec 7).
  // It holds for about two seconds: the voice pauses after "improvement", so the form can come late (Alex, Dec 7).
  { at: 0.0, dur: 2.15, still: "media/work/sim2-home.png", track: 2 },
  { at: 1.9, dur: 1.0, src: 61.4, fade: true }, // the empty form eases in after the press
  { at: 2.9, dur: 2.0, src: 66.0 }, // the title field (66.13); the title lands (67.63)
  { at: 4.9, dur: 0.7, src: 71.7 }, // the location field
  { at: 5.6, dur: 0.6, src: 73.5 }, // the location lands (73.73)
  { at: 6.2, dur: 1.2, src: 78.8 }, // keyboard away; the button lights
  { at: 7.4, dur: 1.5, src: 82.95 }, // Start a campaign: it tops Near you, Joined
  { at: 8.9, dur: 1.0, src: 88.5, rate: 2.0 }, // scroll to the drinking fountain
  { at: 9.9, dur: 1.1, src: 94.5 }, // Join campaign on "join": Joined, 4 joined
  { at: 11.0, dur: 1.2, still: "media/work/sim2-last.png" }, // the take ends here: its last frame holds through the beat before the close
];
const b4Taps = [
  { at: 1.9, x: 248, y: 541, hold: 0.45 }, // Start a campaign card: the finger rests on it before the form comes
  { at: 3.03, x: 248, y: 306 }, // the title field
  { at: 5.0, x: 248, y: 442 }, // the location field
  { at: 6.27, x: 444, y: 632 }, // the keyboard's done tick
  { at: 7.4, x: 248, y: 974 }, // Start a campaign
  { at: 10.03, x: 374, y: 480 }, // Join campaign
];
const b4Marks = [{ at: 0.6, out: 2.0, x: 22, y: 484, w: 452, h: 118 }]; // the Start a campaign card, as it is named and pressed
const b4Scrolls = [{ at: 8.9, dur: 0.45, x: 247, y: 802, y2: 309 }];

// Block 5: the close. No footage and no app: the voice's words typed on the dark background, with the
// neighbors as dots acting them out, then the dots become the wrench and the end card builds (Alex, Dec 7).
const b5 = {
  lineOut: 1.3, // "We're all in this together." leaves
  words: [
    { text: "Report", at: 1.32, x: 420 },
    { text: "Rabble", at: 2.34, x: 960 },
    { text: "Campaign", at: 3.34, x: 1500 },
  ],
  wordsOut: 4.2,
  gather: 4.3, // every dot heads for the wrench
  card: 5.65, // the wrench line appears over the dots; the chime
  name: 5.95,
  tagline: 6.5,
  team: 7.7,
  names: 8.1,
  dots: 72,
  shapeY: 440, // where the dots act out each word, above it
};
const TEAM = ["Alan Li", "Alex Hagemeister", "Allena Oglivie", "Angy He", "Brian Chu"];

// ---- On-screen words and Block 1 (block-local in/out times) ----------------
// The three hurdles Block 1 shows (b1Asks places them), in the voice's own words (Alex, Dec 7). `tick` is unused.
const b2Hurdles = [
  { text: "Who to report it to?", tick: 7.6 },
  { text: "What to write?", tick: 10.0 },
  { text: "How to reach them?", tick: 14.6 },
];
// Block 1 is all drawn: no camera footage (Alex, Dec 7). Times are block seconds = voice seconds.
// Beat 1: a street that meanders across the page with a walker on it (a straight line was boring, Alex, Dec 7);
// a word rises on a stem as each problem is named. The street is a smooth curve through b1Street's points.
const b1Street = [[100, 640], [420, 560], [700, 760], [960, 470], [1240, 720], [1500, 580], [1700, 740], [1860, 650]];
const b1Walk = [ // the walker's stops: reach point `p` of the street at `to`, leaving at `from`
  { from: 0.2, to: 1.9, p: 1 },
  { from: 2.15, to: 2.8, p: 3 },
  { from: 3.2, to: 4.0, p: 5 },
  { from: 4.8, to: 7.3, p: 7, ease: "none" },
];
const b1Marks = [ // words only: drawn icons read as cheesy (Alex, Dec 7). p = which street point, up = how tall the stem is
  { text: "Pothole", p: 1, at: 1.9, say: 1.98, up: 80 },
  { text: "Dark streetlight", p: 3, at: 2.8, say: 2.9, up: 80 },
  { text: "Smashed bus shelter", p: 5, at: 4.0, say: 4.0, up: 80 },
];
const b1Minis = [0.41, 0.65, 0.85]; // "and other repairs": how far along the last stretch each small mark sits
// Beat 2: the street clears and the thought stands alone (the faded street under it was clutter, Alex, Dec 7).
const b1Thought = { text: "\u201cSomeone should really fix that.\u201d", clear: 8.2, at: 9.2, grey: 12.1, out: 12.9 };
// Beat 3: the three hurdles, asked in the first person as the voice reaches each, then they settle
// into the row under the panels, where Block 2 ticks them off. `to` = which place in that row.
const b1Asks = [
  { at: 14.0, to: 0, dx: -400 },
  { at: 15.1, to: 2, dx: 452 },
  { at: 16.1, to: 1, dx: 21 },
];
const b1Out = 18.3; // the questions leave before the title; no row carries on (too busy, Alex, Dec 7)
const b3Words = [
  { text: "Problems near you", at: 1.04, out: 3.6 },
  { text: "Start a rabble", at: 4.24, out: 8.5 },
  { text: "Back a problem your neighbors reported", at: 5.2, out: 8.5, small: true },
  { text: "See updates", at: 9.82, out: 14.4, row: 0 },
  { text: "Add your own", at: 10.86, out: 14.4, row: 1 },
  { text: "Mark it resolved", at: 12.5, out: 14.4, row: 2 },
];
const b4Words = [
  { text: "Start a campaign", at: 0.0, out: 7.4 },
  { text: "Rally support for an improvement", at: 1.14, out: 7.4, small: true },
  { text: "On your home screen", at: 8.46, out: 11.5, row: 0 },
  { text: "Join with a tap", at: 9.92, out: 11.5, row: 1 },
];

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
        if (c.fade) tweens.push(`tl.fromTo("#${id}", { opacity: 0 }, { opacity: 1, duration: ${c.fade}, ease: "power1.inOut" }, ${start});`);
        return `<img id="${id}" class="clip ${cls}" src="${c.still}" data-start="${start}" data-duration="${r(c.dur)}" data-track-index="${c.track ?? 1}" />`;
      }
      const rate = c.rate ? ` data-playback-rate="${c.rate}"` : "";
      if (c.fade) tweens.push(`tl.fromTo("#${id}", { opacity: 0 }, { opacity: 1, duration: 0.18, ease: "power1.out" }, ${start});`);
      return `<video id="${id}" class="clip ${cls}" src="${c.file ?? src}" data-start="${start}" data-duration="${r(c.dur)}" data-media-start="${c.src}"${rate} data-track-index="1" muted playsinline${shift}></video>`;
    })
    .join("\n        ");
}

// A wrapper that is visible only during its block (opacity, since it is not a timed clip).
// Text as one span per letter, so it can be typed out.
function typed(text) {
  return [...text].map((c) => (c === " " ? " " : `<span class="ch">${c}</span>`)).join("");
}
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
  tweens.push(`tl.set("#${id}", { opacity: 1 }, ${r(t + w.at)});`);
  tweens.push(`tl.to("#${id} .ch", { opacity: 1, duration: 0.18, ease: "power1.out", stagger: ${w.small ? 0.018 : TYPE} }, ${r(t + w.at)});`);
  tweens.push(`tl.to("#${id}", { opacity: 0, duration: 0.3, ease: "power2.in" }, ${r(t + w.out - 0.3)});`);
  return `<div id="${id}" class="word ${w.small ? "small" : ""} ${extraCls}">${typed(w.text)}</div>`;
}

const rows = (block, list) =>
  [0, 1, 2]
    .map((row) => `<div class="row">${list.filter((w) => (w.row ?? 0) === row).map((w) => word(block, w)).join("")}</div>`)
    .join("");

// Block 1
{
  const t = BLOCKS.b1.start;
  // The street: a smooth curve through the points (Catmull-Rom), measured so everything can ride along it.
  const P = b1Street;
  const segs = P.slice(0, -1).map((p1, i) => {
    const p0 = P[i - 1] ?? p1, p2 = P[i + 1], p3 = P[i + 2] ?? p2;
    return [p1, [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6], p2];
  });
  const bez = ([a, b, c, d], u) => [0, 1].map((k) => (1 - u) ** 3 * a[k] + 3 * (1 - u) ** 2 * u * b[k] + 3 * (1 - u) * u * u * c[k] + u ** 3 * d[k]);
  const pts = segs.flatMap((sg, i) => Array.from({ length: i ? 200 : 201 }, (_, k) => bez(sg, (k + (i ? 1 : 0)) / 200)));
  const len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = len[len.length - 1];
  const frac = (p) => len[p * 200] / total; // how far along the street point p is, 0 to 1
  const along = (f) => { // the spot a fraction f of the way along
    const want = f * total;
    let i = len.findIndex((l) => l >= want);
    if (i <= 0) return pts[0];
    const u = (want - len[i - 1]) / (len[i] - len[i - 1]);
    return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * u, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * u];
  };
  const d = `M${P[0][0]},${P[0][1]}` + segs.map(([, b, c, e]) => `C${r(b[0])},${r(b[1])} ${r(c[0])},${r(c[1])} ${e[0]},${e[1]}`).join("");
  // Dashes are in real pixels, not a 0-to-1 path length: GSAP rounds pixel values, so a 0-to-1 offset would only ever be 0 or 1.
  const svg = [`<path id="b1-line" d="${d}" style="stroke-dasharray:${Math.ceil(total) + 2};stroke-dashoffset:${Math.ceil(total) + 2}"/>`];
  // The line draws and the walker rides its tip: both move the same share of the street under the same ease.
  let f0 = 0;
  const STEPS = 24;
  b1Walk.forEach((w) => {
    const ease = w.ease ?? "power1.inOut", f1 = frac(w.p), dur = r(w.to - w.from);
    const way = Array.from({ length: STEPS + 1 }, (_, k) => along(f0 + ((f1 - f0) * k) / STEPS)); // GSAP takes the first value as where it starts
    tweens.push(`tl.to("#b1-walker", { keyframes: { x: [${way.map((q) => r(q[0])).join(",")}], y: [${way.map((q) => r(q[1])).join(",")}], easeEach: "none" }, duration: ${dur}, ease: "${ease}" }, ${r(t + w.from)});`);
    tweens.push(`tl.to("#b1-line", { strokeDashoffset: ${Math.round((Math.ceil(total) + 2) * (1 - f1))}, duration: ${dur}, ease: "${ease}" }, ${r(t + w.from)});`);
    f0 = f1;
  });
  const labels = b1Marks
    .map((m, i) => {
      const at = t + m.at, [x, y] = P[m.p];
      svg.push(`<path id="b1-stem-${i}" class="ink" pathLength="1" d="M${x},${y - 14} V${y - m.up}"/>`);
      svg.push(`<circle id="b1-dot-${i}" class="mark" cx="${x}" cy="${y}" r="0"/>`);
      tweens.push(`tl.to("#b1-dot-${i}", { attr: { r: 10 }, duration: 0.3, ease: "power2.out" }, ${r(at)});`);
      tweens.push(`tl.to("#b1-stem-${i}", { strokeDashoffset: 0, duration: 0.4, ease: "power2.out" }, ${r(at + 0.05)});`);
      tweens.push(`tl.to("#b1-label-${i} .ch", { opacity: 1, duration: 0.18, ease: "power1.out", stagger: ${TYPE} }, ${r(t + m.say)});`);
      return `<div id="b1-label-${i}" class="marklabel" style="left:${x - 350}px;top:${y - m.up - 96}px">${typed(m.text)}</div>`;
    })
    .join("");
  // The small marks sit on the last stretch, which the walker crosses at a steady pace; each appears as it passes.
  const last = b1Walk[b1Walk.length - 1], fa = frac(b1Walk[b1Walk.length - 2].p), fb = frac(last.p);
  b1Minis.forEach((share, i) => {
    const [x, y] = along(fa + (fb - fa) * share).map((v) => r(v));
    const at = t + last.from + (last.to - last.from) * share;
    svg.push(`<circle id="b1-mini-${i}" class="mark" cx="${x}" cy="${y}" r="0"/>`);
    svg.push(`<path id="b1-ministem-${i}" class="ink" pathLength="1" d="M${x},${y - 12} V${y - 34}"/>`);
    tweens.push(`tl.to("#b1-mini-${i}", { attr: { r: 7 }, duration: 0.3, ease: "power2.out" }, ${r(at)});`);
    tweens.push(`tl.to("#b1-ministem-${i}", { strokeDashoffset: 0, duration: 0.25, ease: "power2.out" }, ${r(at + 0.05)});`);
  });
  svg.push(`<circle id="b1-walker" cx="0" cy="0" r="14"/>`);
  tweens.push(`tl.set("#b1-walker", { x: ${P[0][0]}, y: ${P[0][1]} }, 0);`);
  tweens.push(`tl.fromTo("#b1-walker", { opacity: 0 }, { opacity: 1, duration: 0.3 }, ${r(t + 0.1)});`);
  // Beat 2
  const Q = b1Thought;
  tweens.push(`tl.to("#b1-street", { y: 40, opacity: 0, duration: 0.6, ease: "power2.in" }, ${r(t + Q.clear)});`);
  tweens.push(`tl.to("#b1-thought .ch", { opacity: 1, duration: 0.18, ease: "power1.out", stagger: ${TYPE} }, ${r(t + Q.at)});`);
  tweens.push(`tl.to("#b1-thought", { color: "#6c6e75", duration: 0.7, ease: "power1.inOut" }, ${r(t + Q.grey)});`);
  tweens.push(`tl.to("#b1-thought", { opacity: 0, duration: 0.45, ease: "power2.in" }, ${r(t + Q.out)});`);
  // Beat 3
  const askY = [330, 480, 630];
  const asks = b1Asks
    .map((q, i) => {
      const h = b2Hurdles[q.to];
      tweens.push(`tl.to("#b1-ask-${i} .ch", { opacity: 1, duration: 0.18, ease: "power1.out", stagger: ${TYPE} }, ${r(t + q.at)});`);
      tweens.push(`tl.to("#b1-ask-${i}", { opacity: 0, y: -24, duration: 0.4, ease: "power2.in" }, ${r(t + b1Out + i * 0.05)});`);
      return `<div id="b1-ask-${i}" class="ask" style="top:${askY[i]}px">${typed(h.text)}</div>`;
    })
    .join("");
  scene(
    "b1",
    `<div id="b1-street" class="street"><svg viewBox="0 0 1920 1080" width="1920" height="1080">${svg.join("")}</svg>${labels}</div>
      <div id="b1-thought" class="thought">${typed(Q.text)}</div>
      ${asks}`,
  );
}

// Block 2
{
  const t = BLOCKS.b2.start;
  // The title lands word by word on the voice; the pair comes up dim behind it, then takes over.
  const si = t + b2Title.stageIn;
  tweens.push(`tl.fromTo("#b2-footage", { opacity: 0, x: -60 }, { opacity: 0.2, x: 0, duration: 0.7, ease: "power3.out" }, ${r(si)});`);
  tweens.push(`tl.fromTo("#b2-phone", { opacity: 0, y: 60 }, { opacity: 0.2, y: 0, duration: 0.7, ease: "power3.out" }, ${r(si + 0.1)});`);
  tweens.push(`tl.fromTo("#b2-rec", { opacity: 0 }, { opacity: 1, duration: 0.45 }, ${r(t + b2Title.out)});`);
  tweens.push(`tl.to(["#b2-footage", "#b2-phone"], { opacity: 1, duration: 0.45, ease: "power2.inOut" }, ${r(t + b2Title.out)});`);
  const title = b2Title.words
    .map((w, i) => {
      tweens.push(`tl.fromTo("#b2-title-${i}", { opacity: 0, y: 46 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out" }, ${r(t + w.at)});`);
      return `<span id="b2-title-${i}"${w.hl ? ' class="hl"' : ""}>${w.text}</span>`;
    })
    .join("");
  tweens.push(`tl.to("#b2-title", { opacity: 0, scale: 1.05, duration: 0.4, ease: "power2.in" }, ${r(t + b2Title.out)});`);
  tweens.push(`tl.fromTo("#b2-stage", { x: ${b2Slide.by} }, { x: 0, duration: ${b2Slide.dur}, ease: "power2.inOut" }, ${r(t + b2Slide.at)});`);
  const K = 417 / 500; // screen-recording pixels to panel pixels
  const taps = b2Taps
    .map((p, i) => {
      const at = r(t + p.at);
      // The finger shows just before the screen reacts, and is gone as the new screen arrives.
      tweens.push(`tl.fromTo("#tap-${i} .dot", { opacity: 0, scale: 1.5 }, { opacity: 0.85, scale: 1, duration: 0.14, ease: "power2.out" }, ${r(at - 0.34)});`);
      tweens.push(`tl.to("#tap-${i} .dot", { opacity: 0, scale: 0.8, duration: 0.14, ease: "power1.in" }, ${r(at - 0.06)});`);
      tweens.push(`tl.fromTo("#tap-${i} .ring", { opacity: 0.9, scale: 0.6 }, { opacity: 0, scale: 2.2, duration: 0.36, ease: "power2.out", immediateRender: false }, ${r(at - 0.2)});`);
      return `<div id="tap-${i}" class="tap" style="left:${r(p.x * K)}px;top:${r(p.y * K)}px"><span class="ring"></span><span class="dot"></span></div>`;
    })
    .join("");
  const scrolls = b2Scrolls
    .map((p, i) => {
      const at = r(t + p.at);
      tweens.push(`tl.fromTo("#scroll-${i} .dot", { opacity: 0, y: 0 }, { opacity: 0.85, y: ${r((p.y2 - p.y) * K * 0.15)}, duration: 0.08, ease: "none" }, ${at});`);
      tweens.push(`tl.to("#scroll-${i} .dot", { y: ${r((p.y2 - p.y) * K)}, duration: ${r(p.dur - 0.08)}, ease: "power1.out" }, ${r(at + 0.08)});`);
      tweens.push(`tl.to("#scroll-${i} .dot", { opacity: 0, duration: 0.15 }, ${r(at + p.dur - 0.1)});`);
      return `<div id="scroll-${i}" class="tap" style="left:${r(p.x * K)}px;top:${r(p.y * K)}px"><span class="dot"></span></div>`;
    })
    .join("");
  const labels = b2Labels
    .map((l, i) => {
      tweens.push(`tl.set("#label-${i}", { opacity: 1 }, ${r(t + l.at)});`);
      tweens.push(`tl.fromTo("#label-${i} .lead", { scaleX: 0 }, { scaleX: 1, duration: 0.35, ease: "power2.inOut" }, ${r(t + l.at)});`);
      tweens.push(`tl.to("#label-${i} .ch", { opacity: 1, duration: 0.18, ease: "power1.out", stagger: ${TYPE} }, ${r(t + l.at + 0.16)});`);
      tweens.push(`tl.to("#label-${i}", { opacity: 0, duration: 0.25, ease: "power2.in" }, ${r(t + l.out - 0.25)});`);
      return `<div id="label-${i}" class="label" style="top:${r(60 + l.y * K - 24)}px"><span class="lead"></span><span>${typed(l.text)}</span></div>`;
    })
    .join("");
  // Route column: a 476 x 900 box beside the phone, everything centered on x = 238.
  const CX = 238;
  const armX = [100, 336];
  const lines = [];
  const nodes = b2Route
    .map((n, i) => {
      const at = t + n.at;
      if (i > 0) {
        const from = b2Route[i - 1].y + 90;
        lines.push(`<path id="route-line-${i}" pathLength="1" d="M${CX},${from} V${n.y - 18}"/>`);
        tweens.push(`tl.fromTo("#route-line-${i}", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.45, ease: "power2.inOut" }, ${r(at - 0.4)});`);
      }
      lines.push(`<circle id="route-dot-${i}" cx="${CX}" cy="${n.y}" r="8"/>`);
      tweens.push(`tl.fromTo("#route-dot-${i}", { attr: { r: 0 } }, { attr: { r: 8 }, duration: 0.35, ease: "power2.out" }, ${r(at)});`);
      tweens.push(`tl.to("#route-${i} .title .ch", { opacity: 1, duration: 0.18, ease: "power1.out", stagger: ${TYPE} }, ${r(at + 0.1)});`);
      return `<div id="route-${i}" class="node" style="top:${n.y + 22}px"><div class="title">${typed(n.title)}</div></div>`;
    })
    .join("");
  const last = b2Route[b2Route.length - 1];
  const forkY = last.y + 125;
  lines.push(`<path id="route-stem" pathLength="1" d="M${CX},${last.y + 90} V${forkY}"/>`);
  tweens.push(`tl.fromTo("#route-stem", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.3, ease: "power2.inOut" }, ${r(t + b2Branch.stem)});`);
  const arms = b2Paths
    .map((p, i) => {
      lines.push(`<path id="branch-arm-${i}" pathLength="1" d="M${CX},${forkY} C${CX},${forkY + 60} ${armX[i]},${forkY + 20} ${armX[i]},${b2Branch.y - 12}"/>`);
      tweens.push(`tl.fromTo("#branch-arm-${i}", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.5, ease: "power2.inOut" }, ${r(t + p.at - 0.42)});`);
      tweens.push(`tl.to("#path-${i} .ch", { opacity: 1, duration: 0.18, ease: "power1.out", stagger: ${TYPE} }, ${r(t + p.at - 0.04)});`);
      if (!p.lit) tweens.push(`tl.to(["#path-${i}", "#branch-arm-${i}"], { opacity: 0.3, duration: 0.7, ease: "power1.inOut" }, ${r(t + b2Branch.settle)});`);
      let tick = "";
      if (p.lit) {
        // A green tick beside the path this report took.
        tweens.push(`tl.fromTo("#route-tick", { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.4, ease: "back.out(2)" }, ${r(t + b2Branch.settle + 0.1)});`);
        tick = `<div id="route-tick" class="rtick" style="left:${armX[i] + 96}px;top:${b2Branch.y + 4}px">&#10003;</div>`;
      }
      return `<div id="path-${i}" class="path" style="left:${armX[i] - 110}px;top:${b2Branch.y}px">${typed(p.text)}</div>${tick}`;
    })
    .join("");
  tweens.push(`tl.set("#b2-branch", { opacity: 1 }, ${r(t + b2Route[0].at)});`);
  const paths = `<svg viewBox="0 0 476 900" width="476" height="900">${lines.join("")}</svg>${nodes}${arms}`;
  scene(
    "b2",
    `<div id="b2-stage" class="stage"><div id="b2-footage" class="panel footage">${clips(b2Footage, "b2", FOOT, { scale: 900 / 1080, cls: "foot" })}</div>
      <div id="b2-phone" class="panel phone right">${clips(b2Screen, "b2", SCREEN)}${taps}${scrolls}</div>
      <div id="b2-rec" class="rec" style="left:980px">Actual screen recording</div></div>
      ${labels}
      <div id="b2-branch" class="paths">${paths}</div>
      <div id="b2-title" class="bigtitle">${title}</div>`,
  );
}

// Blocks 3 and 4: the phone moves to the left, words on the right.
for (const [block, sim, words, tapList, scrollList, zoomList] of [
  ["b3", b3Sim, b3Words, b3Taps, b3Scrolls, b3Zooms],
  ["b4", b4Sim, b4Words, b4Taps, b4Scrolls, b4Zooms],
]) {
  const t = BLOCKS[block].start;
  const K = 417 / 496; // Simulator-take pixels to panel pixels
  const taps = tapList
    .map((p, i) => {
      const at = r(t + p.at);
      const id = `${block}-tap-${i}`;
      tweens.push(`tl.fromTo("#${id} .dot", { opacity: 0, scale: 1.5 }, { opacity: 0.85, scale: 1, duration: 0.14, ease: "power2.out" }, ${r(at - 0.34 - (p.hold ?? 0))});`);
      tweens.push(`tl.to("#${id} .dot", { opacity: 0, scale: 0.8, duration: 0.14, ease: "power1.in" }, ${r(at - 0.06)});`);
      tweens.push(`tl.fromTo("#${id} .ring", { opacity: 0.9, scale: 0.6 }, { opacity: 0, scale: 2.2, duration: 0.36, ease: "power2.out", immediateRender: false }, ${r(at - 0.2)});`);
      return `<div id="${id}" class="tap" style="left:${r(p.x * K)}px;top:${r(p.y * K)}px"><span class="ring"></span><span class="dot"></span></div>`;
    })
    .join("");
  const scrolls = scrollList
    .map((p, i) => {
      const at = r(t + p.at);
      const id = `${block}-scroll-${i}`;
      tweens.push(`tl.fromTo("#${id} .dot", { opacity: 0, y: 0 }, { opacity: 0.85, y: ${r((p.y2 - p.y) * K * 0.15)}, duration: 0.08, ease: "none" }, ${at});`);
      tweens.push(`tl.to("#${id} .dot", { y: ${r((p.y2 - p.y) * K)}, duration: ${r(p.dur - 0.08)}, ease: "power1.out" }, ${r(at + 0.08)});`);
      tweens.push(`tl.to("#${id} .dot", { opacity: 0, duration: 0.15 }, ${r(at + p.dur - 0.1)});`);
      return `<div id="${id}" class="tap" style="left:${r(p.x * K)}px;top:${r(p.y * K)}px"><span class="dot"></span></div>`;
    })
    .join("");
  // An outline drawn around one part of the screen while the voice names it.
  const marks = (block === "b3" ? b3Marks : b4Marks)
    .map((m, i) => {
      const id = `${block}-mark-${i}`;
      tweens.push(`tl.fromTo("#${id}", { opacity: 0, scale: 1.06 }, { opacity: 1, scale: 1, duration: 0.22, ease: "power2.out" }, ${r(t + m.at)});`);
      tweens.push(`tl.to("#${id}", { opacity: 0, duration: 0.15 }, ${r(t + m.out - 0.15)});`);
      return `<div id="${id}" class="mark" style="left:${r(m.x * K)}px;top:${r(m.y * K)}px;width:${r(m.w * K)}px;height:${r(m.h * K)}px"></div>`;
    })
    .join("");
  // The camera. The panel is 417 x 900 at (440, 60), scaled about its centre (648.5, 510). Pushed in, it
  // slides left to stay clear of the words, and never shows more than a sliver of dark above or below itself.
  const pose = (z) => (z.y === undefined ? { scale: 1, x: 0, y: 0 } : { scale: z.s, x: -88, y: r(Math.max(510 - 450 * z.s + 1000 - 1020, Math.min(450 * z.s - 510 + 80, 30 - (z.y * K - 450) * z.s))) });
  let cam = pose({});
  if (zoomList[0]?.at === 0) cam = pose(zoomList[0]);
  // Block 4's phone is Block 3's, carried over: it is simply there, in the same place.
  if (block === "b4") tweens.push(`tl.set("#${block}-phone", { opacity: 1, ...${JSON.stringify(cam)} }, 0);`);
  else tweens.push(`tl.fromTo("#${block}-phone", { opacity: 0, ...${JSON.stringify({ ...cam, y: cam.y + 60 })} }, { opacity: 1, ...${JSON.stringify(cam)}, duration: 0.5, ease: "power3.out" }, ${r(t)});`);
  for (const z of zoomList) {
    if (z.at === 0) continue;
    const next = pose(z);
    tweens.push(`tl.fromTo("#${block}-phone", ${JSON.stringify(cam)}, { ...${JSON.stringify(next)}, duration: 0.8, ease: "power2.inOut", immediateRender: false }, ${r(t + z.at)});`);
    cam = next;
  }
  scene(
    block,
    `<div id="${block}-phone" class="panel phone left">${clips(sim, block, SIM)}${marks}${taps}${scrolls}</div>
      <div id="${block}-rec" class="rec" style="left:980px;text-align:left">Actual screen recording</div>
      <div class="stack side">${rows(block, words)}</div>`,
  );
}

// Block 5
{
  const t0 = BLOCKS.b5.start; // the dots start here
  const t = t0 + BLOCKS.b5.lead; // the voice, the line and everything timed to them
  const WRENCH = "M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z";
  const W = { x: 860, y: 205, size: 200 }; // the wrench on the end card
  // A fixed scatter (seeded, so every build is the same).
  let seed = 160;
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let v = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v;
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
  };
  const dots = [];
  for (let n = 0; n < b5.dots; n++) {
    // A loose grid with jitter, so the frame fills evenly without looking ruled.
    const col = n % 12;
    const row = Math.floor(n / 12);
    dots.push({ x: 110 + col * 155 + (rnd() - 0.5) * 120, y: 110 + row * 172 + (rnd() - 0.5) * 120, shape: null });
  }
  // Each word's shape, as offsets from its centre; the nearest free dots take the places.
  const ring = [...Array(8)].map((_, k) => [Math.cos((k * Math.PI) / 4) * 50, Math.sin((k * Math.PI) / 4) * 50]);
  const plus = [[-60, 0], [-30, 0], [30, 0], [60, 0], [0, -60], [0, -30], [0, 30], [0, 60]];
  const shapes = [[[0, 0]], [[0, 0], ...ring], [[0, 0], ...plus]];
  const moves = [];
  shapes.forEach((places, w) => {
    const cx = b5.words[w].x;
    places.forEach(([dx, dy], k) => {
      const tx = cx + dx;
      const ty = b5.shapeY + dy;
      const free = dots.map((d, n) => [n, d]).filter(([, d]) => d.shape === null);
      const [n] = free.sort((a, b) => Math.hypot(a[1].x - tx, a[1].y - ty) - Math.hypot(b[1].x - tx, b[1].y - ty))[0];
      dots[n].shape = w;
      if (w === 0) dots[n].me = true; // the first dot on screen, and later the pin
      moves.push({ n, w, k, tx, ty });
    });
  });
  const dotHtml = dots
    .map((d, n) => {
      // They drift in from beyond the edges, pushed out from the centre.
      const fx = 960 + (d.x - 960) * 2.3;
      const fy = 540 + (d.y - 540) * 2.3;
      const at = t0 + 0.2 + rnd() * 0.6;
      if (d.me) {
        // The phone from block 4 shrinks to this dot, the first neighbor; the rest drift in around it.
        const T = t0 - 0.75;
        tweens.push(`tl.to("#scene-b4 .stack, #scene-b4 .rec", { opacity: 0, duration: 0.3, ease: "power1.in" }, ${r(T - 0.1)});`);
        tweens.push(`tl.to("#b4-phone", { x: ${r(d.x - 648.5)}, y: ${r(d.y - 510)}, scale: 0.03, borderRadius: 208, duration: 0.75, ease: "power3.in" }, ${r(T)});`);
        tweens.push(`tl.to("#b4-phone", { opacity: 0, duration: 0.1, ease: "none" }, ${r(t0 - 0.1)});`);
        tweens.push(`tl.set("#nd-${n}", { x: ${r(d.x)}, y: ${r(d.y)}, opacity: 1 }, ${r(t0)});`);
        tweens.push(`tl.fromTo("#nd-${n} i", { scale: 2.2 }, { scale: 1, duration: 0.5, ease: "power2.out" }, ${r(t0)});`);
        return `<div id="nd-${n}" class="nd me"><i></i></div>`;
      }
      tweens.push(`tl.fromTo("#nd-${n}", { x: ${r(fx)}, y: ${r(fy)}, opacity: 0 }, { x: ${r(d.x)}, y: ${r(d.y)}, opacity: 1, duration: 1.1, ease: "power2.out" }, ${r(at)});`);
      tweens.push(`tl.fromTo("#nd-${n} i", { x: 0, y: 0 }, { x: ${r((rnd() - 0.5) * 22)}, y: ${r((rnd() - 0.5) * 22)}, duration: ${r(1.6 + rnd())}, ease: "sine.inOut", repeat: 3, yoyo: true }, ${r(t0)});`);
      return `<div id="nd-${n}" class="nd${d.me ? " me" : ""}"><i></i></div>`;
    })
    .join("");
  moves.forEach((m) => {
    const at = t + b5.words[m.w].at - 0.15 + m.k * 0.03;
    tweens.push(`tl.to("#nd-${m.n}", { x: ${r(m.tx)}, y: ${r(m.ty)}, duration: 0.6, ease: "power3.out" }, ${r(at)});`);
    // The centre of each shape turns blue; the ones gathered around it turn white.
    tweens.push(`tl.to("#nd-${m.n} i", { backgroundColor: "${m.k === 0 ? "#4c9aff" : "#f4f4f2"}", scale: ${m.k === 0 ? 1.7 : 1.15}, duration: 0.4, ease: "power2.out", overwrite: false }, ${r(at + 0.1)});`);
  });
  // The pin's pulse on "report".
  tweens.push(`tl.fromTo("#b5-pulse", { opacity: 0.9, scale: 0.4 }, { opacity: 0, scale: 3.4, duration: 0.9, ease: "power2.out", immediateRender: false }, ${r(t + b5.words[0].at + 0.3)});`);
  // The line.
  tweens.push(`tl.to("#b5-line .ch", { opacity: 1, duration: 0.18, ease: "power1.out", stagger: 0.02 }, ${r(t)});`);
  tweens.push(`tl.to("#b5-line", { opacity: 0, y: -40, duration: 0.3, ease: "power2.in" }, ${r(t + b5.lineOut - 0.25)});`);
  // The three words.
  const words = b5.words
    .map((w, i) => {
      tweens.push(`tl.to("#b5-word-${i} .ch", { opacity: 1, duration: 0.18, ease: "power1.out", stagger: ${TYPE} }, ${r(t + w.at)});`);
      tweens.push(`tl.to("#b5-word-${i}", { opacity: 0, y: 30, duration: 0.3, ease: "power2.in" }, ${r(t + b5.wordsOut + i * 0.05)});`);
      return `<div id="b5-word-${i}" class="b5word" style="left:${w.x - 300}px">${typed(w.text)}</div>`;
    })
    .join("");
  // Every dot to its place on the wrench's outline, read from the path itself when the page loads.
  tweens.push(`{
        const path = document.querySelector("#b5-wrench path");
        const len = path.getTotalLength();
        const all = [...document.querySelectorAll(".nd")];
        all.forEach((el, n) => {
          const p = path.getPointAtLength((len * n) / all.length);
          tl.to(el, { x: ${W.x} + (p.x * ${W.size}) / 24, y: ${W.y} + (p.y * ${W.size}) / 24, duration: 1.05, ease: "power3.inOut" }, ${r(t + b5.gather)} + (n % 9) * 0.02);
          tl.to(el.firstChild, { backgroundColor: "#4c9aff", scale: 0.75, duration: 0.6, ease: "power2.inOut" }, ${r(t + b5.gather + 0.4)});
        });
      }`);
  tweens.push(`tl.fromTo("#b5-wrench", { opacity: 0 }, { opacity: 1, duration: 0.35, ease: "power1.out" }, ${r(t + b5.card)});`);
  tweens.push(`tl.to(".nd", { opacity: 0, duration: 0.4, ease: "power1.in" }, ${r(t + b5.card + 0.15)});`);
  tweens.push(`tl.fromTo("#b5-name", { opacity: 0, y: 36 }, { opacity: 1, y: 0, duration: 0.55, ease: "power3.out" }, ${r(t + b5.name)});`);
  tweens.push(`tl.to("#b5-tagline .ch", { opacity: 1, duration: 0.18, ease: "power1.out", stagger: ${TYPE} }, ${r(t + b5.tagline)});`);
  tweens.push(`tl.fromTo("#b5-team", { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.45, ease: "power2.out" }, ${r(t + b5.team)});`);
  tweens.push(`tl.fromTo("#b5-names span", { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.45, ease: "power2.out", stagger: 0.08 }, ${r(t + b5.names)});`);
  // The card never sits still: a slow drift to the last frame.
  tweens.push(`tl.fromTo("#b5-card", { scale: 1 }, { scale: 1.035, duration: ${r(BLOCKS.b5.len - BLOCKS.b5.lead - b5.card - 0.6)}, ease: "none" }, ${r(t + b5.card + 0.6)});`);
  scene(
    "b5",
    `<div class="nds">${dotHtml}<div id="b5-pulse" style="left:${b5.words[0].x}px;top:${b5.shapeY}px"></div></div>
      <div id="b5-line">${typed("We're all in this ")}<span class="blue">${typed("together.")}</span></div>
      ${words}
      <div id="b5-card">
        <svg id="b5-wrench" viewBox="0 0 24 24" width="${W.size}" height="${W.size}" style="left:${W.x}px;top:${W.y}px" fill="none" stroke="#4c9aff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${WRENCH}"/></svg>
        <div id="b5-name">FixFinder</div>
        <div id="b5-tagline">${typed("Snap it. We'll find who fixes it.")}</div>
        <div id="b5-team">Team 8 Octopod &middot; CS 160 Fall 2026</div>
        <div id="b5-names">${TEAM.map((n) => `<span>${n}</span>`).join("")}</div>
      </div>`,
  );
}

const audio = [
  ...Object.entries(BLOCKS)
    .filter(([, b]) => b.vo)
    .map(([k, b]) => `<audio id="vo-${k}" src="${b.vo}" data-start="${r(b.start + (b.lead ?? 0))}" data-duration="${b.voLen}" data-track-index="10" data-volume="1"></audio>`),
  ...b2Voice.map(
    (v) => `<audio id="vo-b2-${v.id}" src="media/work/vo2-${v.id}.wav" data-start="${r(BLOCKS.b2.start + v.at)}" data-duration="${v.len}" data-track-index="10" data-volume="1"></audio>`,
  ),
  ...b2Cues.map(
    (c, i) => `<audio id="cue-b2-${i}" src="media/work/cue-${c.cue}.wav" data-start="${r(BLOCKS.b2.start + c.at)}" data-duration="1.3" data-track-index="11" data-volume="0.5"></audio>`,
  ),
  // The close: one chime from the app as the wrench lands, after the last word.
  // The app's join chime as Join campaign is tapped (b4Taps, 10.03), under the voice, so quieter than the others.
  `<audio id="cue-b4-join" src="media/work/cue-join.wav" data-start="${r(BLOCKS.b4.start + 10.03)}" data-duration="1.1" data-track-index="11" data-volume="0.3"></audio>`,
  `<audio id="cue-b5"src="media/work/cue-sent.wav" data-start="${r(BLOCKS.b5.start + BLOCKS.b5.lead + b5.card + 0.1)}" data-duration="1.3" data-track-index="11" data-volume="0.5"></audio>`,
].join("\n      ");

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
      .stage { position: absolute; inset: 0; }
      .panel { position: absolute; top: 60px; height: 900px; overflow: hidden; background: #17181b; }
      .panel.footage { left: 90px; width: 800px; border-radius: 36px; }
      .panel.footage .foot { position: absolute; top: 0; left: 0; width: 1600px; height: 900px; }
      .panel.phone { width: 417px; border-radius: 52px; box-shadow: 0 0 0 6px #1e1f23, 0 30px 80px rgba(0,0,0,0.6); }
      .panel.phone.right { left: 980px; }
      .panel.phone.left { left: 440px; }
      .rec { position: absolute; top: 976px; width: 417px; text-align: center; font-weight: 500; font-size: 21px; letter-spacing: 0.12em; text-transform: uppercase; color: #a1a3aa; }
      .panel.phone video, .panel.phone img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
      .stack { position: absolute; display: flex; flex-direction: column; gap: 28px; }
      .stack.center { inset: 0; align-items: center; justify-content: center; text-align: center; }
      .stack.center.low { justify-content: flex-end; padding-bottom: 150px; }
      .stack.side { left: 980px; right: 120px; top: 0; bottom: 0; justify-content: center; }
      .row { position: relative; min-height: 104px; }
      .stack.center .row { width: 1500px; text-align: center; }
      .row .word { position: absolute; left: 0; right: 0; top: 0; }
      .word { white-space: nowrap; font-weight: 800; font-size: 76px; line-height: 1.12; letter-spacing: -0.03em; opacity: 0; }
      .word.small { font-weight: 500; font-size: 40px; letter-spacing: -0.01em; color: #a1a3aa; top: 100px; }
      .word.big { font-size: 96px; }
      .quote .word { position: absolute; left: 160px; right: 160px; }
      .hurdles { position: absolute; left: 90px; width: 1307px; top: 992px; display: flex; justify-content: center; gap: 64px; }
      .hurdle { display: flex; align-items: center; gap: 18px; font-weight: 700; font-size: 32px; line-height: 1.15; color: #6c6e75; white-space: nowrap; }
      .mark { position: absolute; z-index: 4; opacity: 0; box-sizing: border-box; border: 4px solid #4c9aff; border-radius: 16px; box-shadow: 0 0 22px rgba(76,154,255,0.55); }
      .tap { position: absolute; width: 0; height: 0; z-index: 5; }
      .tap .dot, .tap .ring { position: absolute; left: -30px; top: -30px; width: 60px; height: 60px; border-radius: 50%; opacity: 0; }
      .tap .dot { background: rgba(255,255,255,0.55); box-shadow: 0 0 0 2px rgba(255,255,255,0.9), 0 4px 18px rgba(0,0,0,0.45); }
      .tap .ring { border: 3px solid rgba(255,255,255,0.9); box-sizing: border-box; }
      .label { position: absolute; left: 1404px; width: 470px; display: flex; align-items: center; gap: 14px; font-weight: 700; font-size: 32px; line-height: 1.15; opacity: 0; }
      .label .lead { flex: none; width: 44px; height: 3px; border-radius: 2px; background: #4c9aff; transform-origin: left center; }
      .ch { opacity: 0; }
      .paths { position: absolute; left: 1404px; top: 60px; width: 476px; height: 900px; opacity: 0; }
      .paths svg { position: absolute; left: 0; top: 0; overflow: visible; }
      .paths path { fill: none; stroke: #4c9aff; stroke-width: 3; stroke-linecap: round; stroke-dasharray: 1; stroke-dashoffset: 1; }
      .paths circle { fill: #4c9aff; }
      .node { position: absolute; left: 0; width: 476px; text-align: center; }
      .node .title { font-weight: 700; font-size: 40px; line-height: 50px; white-space: nowrap; }
      .rtick { position: absolute; display: grid; place-items: center; width: 38px; height: 38px; border-radius: 50%; background: #2fbf71; color: #0f1012; font-size: 24px; font-weight: 700; opacity: 0; }
      .street { position: absolute; inset: 0; }
      .street svg { position: absolute; inset: 0; }
      .ink { fill: none; stroke: #f4f4f2; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 1; stroke-dashoffset: 1; }
      #b1-line { fill: none; stroke: #4c9aff; stroke-width: 5; stroke-linecap: round; stroke-linejoin: round; }
      .street g .ink { stroke-width: 1.6; }
      .ink.grey { stroke: #6c6e75; }
      .mark { fill: #f4f4f2; }
      #b1-walker { fill: #4c9aff; }
      #scene-b2 { transform: translateY(30px); }
      .marklabel { position: absolute; width: 700px; text-align: center; font-weight: 800; letter-spacing: -0.02em; font-size: 62px; line-height: 1.2; white-space: nowrap; }
      .thought { position: absolute; left: 0; right: 0; top: 474px; text-align: center; font-weight: 800; font-size: 104px; letter-spacing: -0.03em; white-space: nowrap; }
      .ask { position: absolute; left: 0; right: 0; text-align: center; font-weight: 800; font-size: 104px; line-height: 130px; letter-spacing: -0.03em; white-space: nowrap; }
      .bigtitle { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; gap: 0.26em; font-weight: 800; font-size: 132px; letter-spacing: -0.03em; }
      .bigtitle span { display: block; opacity: 0; }
      .bigtitle .hl { color: #4c9aff; }
      .node .sub { font-weight: 500; font-size: 26px; line-height: 36px; color: #c5c7cc; white-space: nowrap; }
      .path { position: absolute; width: 220px; text-align: center; font-weight: 700; font-size: 36px; line-height: 46px; white-space: nowrap; }
      .hurdle .tick { display: grid; place-items: center; flex: none; width: 44px; height: 44px; border-radius: 50%; background: #2fbf71; color: #0f1012; font-size: 28px; opacity: 0; }
      .nds { position: absolute; inset: 0; }
      .nd { position: absolute; left: 0; top: 0; width: 0; height: 0; opacity: 0; }
      .nd i { position: absolute; left: -7px; top: -7px; width: 14px; height: 14px; border-radius: 50%; background: #565b66; }
      .nd.me i { background: #4c9aff; }
      #b5-pulse { position: absolute; width: 0; height: 0; opacity: 0; }
      #b5-pulse::after { content: ""; position: absolute; left: -16px; top: -16px; width: 32px; height: 32px; border-radius: 50%; box-sizing: border-box; border: 3px solid #4c9aff; }
      #b5-line { position: absolute; left: 0; right: 0; top: 470px; text-align: center; white-space: nowrap; font-weight: 800; font-size: 104px; line-height: 1.12; letter-spacing: -0.03em; text-shadow: 0 0 40px #0f1012, 0 0 16px #0f1012; }
      #b5-line .blue { color: #4c9aff; }
      .b5word { position: absolute; top: 560px; width: 600px; text-align: center; white-space: nowrap; font-weight: 800; font-size: 88px; line-height: 1.12; letter-spacing: -0.03em; text-shadow: 0 0 40px #0f1012, 0 0 16px #0f1012; }
      #b5-card { position: absolute; inset: 0; transform-origin: 960px 520px; }
      #b5-card > * { position: absolute; left: 0; right: 0; text-align: center; white-space: nowrap; }
      #b5-wrench { right: auto !important; opacity: 0; }
      #b5-name { top: 425px; font-weight: 800; font-size: 132px; line-height: 1.1; letter-spacing: -0.03em; opacity: 0; }
      #b5-tagline { top: 600px; font-weight: 500; font-size: 50px; line-height: 1.2; color: #d6d7db; }
      #b5-team { top: 712px; font-weight: 500; font-size: 34px; line-height: 1.2; letter-spacing: 0.04em; color: #a1a3aa; opacity: 0; }
      #b5-names { top: 790px; display: flex; justify-content: center; gap: 60px; font-weight: 700; font-size: 42px; line-height: 1.2; color: #f4f4f2; }
      #b5-names span { opacity: 0; }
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
