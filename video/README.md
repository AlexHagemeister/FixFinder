# The FixFinder video build

This folder builds the project video ([#68](https://github.com/AlexHagemeister/FixFinder/issues/68)) with [HyperFrames](https://hyperframes.studio), which renders video from HTML. This file describes how the build works and what its sources are. What is done and what is left lives on the issue.

## How it fits together

- **`build.mjs` is the only file to edit.** It holds the cut list (which second of which source shows when), the on-screen words, the layout and the styles, and it writes `index.html`. Never edit `index.html` by hand.
- **Every time is local to a block.** The voiceover is five recordings, one per teammate. `BLOCKS` says where each block starts on the video's timeline, and every `at` is seconds from that block's start. In blocks 1, 3, 4 and 5 that is also seconds into the block's voice file, so times come straight from the word timings in `timing/vo1.json` to `vo5.json` (block 5 adds its `lead`). To move a cut, change one number and rebuild. To add a beat between blocks, move the later blocks' `start` and `TOTAL`.
- **Sound is the five voice files plus the app's chimes** (the `audio` list near the end of `build.mjs`). Chimes play at 0.5 volume, or 0.3 when the voice is speaking over them. Music is added after the render, not in the build: see Music below.

### The five blocks

| Block | What it is | Where it is set |
|---|---|---|
| 1 | All drawn, no footage. A street that meanders across the page, drawn by a travelling dot, with a word rising at each named problem. The street clears, the thought stands alone, then the three hurdles appear as questions in the voice's own words ("Who to report it to?", "How to reach them?", "What to write?") and fade out before Block 2. | `b1Street`, `b1Walk`, `b1Marks`, `b1Minis`, `b1Thought`, `b1Asks`, `b1Out` |
| 2 | Task 1. Street footage on the left, the phone's screen recording on the right. The title lands over the dim pair, the pair slides left once, two labels point at Result, then a route draws beside the phone and stays. | `b2Voice`, `b2Screen`, `b2Footage`, `b2Title`, `b2Slide`, `b2Labels`, `b2Route`, `b2Paths`, `b2Branch`, `b2Taps`, `b2Cues` |
| 3 | The feed and a rabble. One phone on the left, pushed in, with words on the right. | `b3Sim`, `b3Taps`, `b3Scrolls`, `b3Marks`, `b3Zooms`, `b3Words` |
| 4 | Campaigns. The same phone carries over from Block 3 without an entrance. | `b4Sim`, `b4Taps`, `b4Scrolls`, `b4Marks`, `b4Zooms`, `b4Words` |
| 5 | The close. No footage: the voice's words typed out, dots acting them out, the dots become the wrench and the end card builds. Block 4's phone shrinks into one of the dots. | `b5` |

Block 2's voice plays as two pieces with one added pause after "fixing it", so a word at `w` seconds in `timing/vo2.json` lands at the piece's `at + (w - from)`.

### The parts the blocks are built from

- **Clips** (`clips()`): each entry is one `<video>` or still. `at` and `dur` place it, `src` is the source second, `rate` is playback speed, `file` picks a take other than the block's default, `still` shows a picture, `fade` eases it in, `track` lifts it above the clip under it.
- **Taps** show a finger dot just before the screen reacts. `hold` makes the dot appear earlier and rest there. **Scrolls** drag a dot. **Marks** outline one part of the screen while the voice names it.
- **The camera** (`b3Zooms`, `b4Zooms`): each entry pans the pushed-in phone to centre a height on the take. `pose()` keeps the phone clear of the words and never shows more than a sliver of dark above or below it.
- **Pixels:** taps, marks and scrolls in Block 2 are in the screen recording's pixels (500 x 1080). In Blocks 3 and 4 they are in 496 x 1080, the Simulator's 402 x 874 points times 1.2338, even though the files played are larger.
- **Lines that draw use real pixel lengths** when they stop partway (Block 1's street). GSAP rounds pixel values, so a `pathLength="1"` dash can only be fully hidden or fully drawn.
- **On-screen text types out.** `typed()` wraps each letter in a span and the letters fade in `TYPE` seconds apart.
- **Real recordings are labelled.** A small "Actual screen recording" line (`.rec`) sits by the phone wherever it plays one. Animated parts carry no label.

## What Alex has ruled on

These came from his reviews on Dec 7. Don't undo them without asking.

- **Push in once and pan.** Zooming in and out repeatedly was dizzying. Blocks 3 and 4 stay pushed in the whole time. Block 2 stays as it is, not pushed in.
- **The camera arrives before the action.** A pan finishes about half a second before the tap it is for.
- **When the voice names an action, the tap lands on that word.** Resolved is chosen on "resolved", Add update is pressed on "add their own", Join campaign on "join".
- **What is on screen matches the word being said.** On "rabble" the screen shows a problem card with Start a rabble on it, not the Is this still there? row.
- **Few taps per sentence.** Five taps in four seconds was too many; the Problem updates page was cut for that reason.
- **An outline needs about a second** to register.
- **A beat and a transition between blocks.** Blocks 3 to 4 and 4 to 5 each have one; cutting straight across felt abrupt.
- **A jump to a new page needs a visible press first.** The Start a campaign card holds as a freeze frame for about two seconds, outlined, with the finger on it.
- **Block 1:** no drawn icons of the problems, and the three questions do not carry into Block 2 as a row. The street curves, not a straight line. Nothing of the street stays under the thought. The three hurdles use the voice's words and keep their question marks.
- **Block 2:** no added pauses other than the one after "fixing it".

## Build, render and watch

Run these from `video/`:

```bash
node build.mjs
```

```bash
HYPERFRAMES_NO_TELEMETRY=1 npx hyperframes lint
```

```bash
HYPERFRAMES_NO_TELEMETRY=1 npx hyperframes render --output media/renders/<name>.mp4
```

A render takes about a minute. Lint reports two warnings about file size; they are expected. Load the `hyperframes-core` skill before changing how the composition is structured.

To watch a render with a timecode and frame-step keys:

```bash
node watch-server.mjs
```

It serves `media/renders/` at http://localhost:4190, and `?v=<file>` picks the render. Renders are named `rough-cut-vN.mp4`. Keep the newest and `rough-cut-v1.mp4`; delete the one a new render replaces. The presentation stage in `deck/` plays its own copy of a render, so it needs pointing at each new one.

## Music

The song is `media/Lofi-7th chords redone.wav` (Alex's, 72 s). It is mixed under a finished render with ffmpeg, 9 dB down, with a half-second fade in and a 3-second fade out ending when the song does. The picture is copied, not re-encoded. Run from `video/`:

```bash
ffmpeg -i media/renders/rough-cut-vN.mp4 -i "media/Lofi-7th chords redone.wav" -filter_complex "[1:a]aresample=48000,volume=-9dB,afade=t=in:d=0.5,afade=t=out:st=69:d=3[m];[0:a][m]amix=inputs=2:duration=first:normalize=0[a]" -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 192k -movflags +faststart media/renders/rough-cut-vN-music.mp4
```

## Sources

**Media is not in the repo.** `media` is a link to Alex's course folder and git ignores it. On a new checkout, recreate it:

```bash
ln -s "$HOME/Documents/SCHOOL/Coursework_Fa26/CS 160/FixFinder video" video/media
```

Inside it, `raw/` holds what was exported or recorded, `work/` holds the converted copies the composition plays, and `renders/` holds finished videos. Every clip in `work/` has one constant frame rate (30 fps), one video stream and no audio.

| File in `work/` | Made from (in `raw/`) | What it is |
|---|---|---|
| `footage.mp4` | `Fixfinder footage.mp4` | The street camera for Block 2 |
| `screen.mp4` | `Fixfinder screen capture.mp4`, cropped to the phone (`crop=500:1080:710:0`) | The phone's screen for Block 2 |
| `result-still.png`, `sent-still.png` | `work/screen.mp4` at 15.6 s and 31 s | Holds in Block 2 |
| `sim2x.mp4` | `2026-12-07-sim-task2-task3-take2.mp4` | The main Simulator take: the Pothole rabble, then the campaign. Ends at 95.7 s |
| `sim3x.mp4` | `2026-12-07-sim-resolved-take3.mp4` | The end of Block 3: Add update, Resolved, Submit update, the green Resolved line |
| `sim4x.mp4` | `2026-12-07-sim-feed-tap-take1.mp4` | The start of Block 3: Home scrolls to Near you (2.7 to 8 s), the Pothole card is tapped (13.4 s), its page opens (15.2 s) |
| `sim2-home.png`, `sim2-last.png` | `sim2x.mp4` at 60.5 s and its last frame | Home held under the campaign card press, and the hold before the close |
| `vo1.wav` to `vo5.wav` | `Voiceover-clips/FixFinder Voiceover Block N.wav` | Trailing silence trimmed; block 1 raised 1 dB, block 2 raised 3.5 dB |
| `vo2-1.wav`, `vo2-2.wav` | `work/vo2.wav` | Cut at 7.18 s, in the silence after "fixing it", with short fades at the cut |
| `cue-found.wav`, `cue-sent.wav`, `cue-join.wav` | `src/ui/chime.ts` | `node make-cues.mjs`, which copies the app's notes, levels and decay |

`sim.mp4`, `sim2.mp4` and `sim3.mp4` in `work/` are earlier conversions and are not played. The other takes in `raw/` were recorded for the presentation stage; `raw/SIMULATOR-TAKES.md` lists what is in each.

The conversions:

```bash
ffmpeg -i "raw/Fixfinder footage.mp4" -map 0:v:0 -vf fps=30 -c:v libx264 -crf 17 -pix_fmt yuv420p -an work/footage.mp4
```

```bash
ffmpeg -i "raw/Fixfinder screen capture.mp4" -map 0:v:0 -vf "crop=500:1080:710:0,fps=30" -c:v libx264 -crf 15 -pix_fmt yuv420p -an work/screen.mp4
```

```bash
ffmpeg -i raw/<take>.mp4 -vf "fps=30,scale=744:1620" -c:v libx264 -crf 18 -pix_fmt yuv420p -an work/<name>.mp4
```

```bash
ffmpeg -i "raw/Voiceover-clips/FixFinder Voiceover Block 2.wav" -af "volume=3.5dB,silenceremove=stop_periods=-1:stop_duration=1.2:stop_threshold=-50dB" work/vo2.wav
```

The word timings come from the local Whisper, run on each raw voiceover file:

```bash
mlx_whisper <file> --model mlx-community/whisper-large-v3-turbo --word-timestamps True --output-format json --output-dir <dir>
```

Whisper's times are reliable but its words are not: check them against what was said before putting text on screen.

### What is in the two Block 2 sources

Both run 32.4 seconds and start on the same frame. Times are seconds into the file.

**`screen.mp4`, the phone's screen:**

| Time | What happens |
|---|---|
| 0.8 | FixFinder opens on Home |
| 2 to 4.1 | The camera menu (Take Photo) |
| 4.1 | The camera opens |
| 4.7 | The photo is taken; Use Photo shows by 5.0 |
| 6.0 | Working on your report appears |
| 9.44 | Reading the photo ticks green |
| 10.13 | Pinning down the location ticks green |
| 14.8 | Finding who is responsible ticks green |
| 15.07 | Result opens (on screen for only 0.6 s) |
| 15.68 | Draft the report is tapped; Check the report opens |
| 17 to 21 | Scrolling Check the report |
| 22.1 | The Berkeley web form opens |
| 24.3 | The report text is pasted into the form |
| 28.3 | Did you submit the form? |
| 29 | Sent |

**`footage.mp4`, the street camera:**

| Time | Shot | Shape |
|---|---|---|
| 0 to 3 | Wide: she stands over the pizza boxes | Landscape, full frame |
| 3 to 14 | Close-up of the phone in her hand | Vertical, in the left half of the frame (960×1080) |
| 15 to 22 | Her face, reading the phone | Vertical, left half |
| 23 to 27 | Over her shoulder, the boxes in view | Vertical, left half |
| 28 to 32.4 | She smiles at the phone | Landscape, full frame |

The phone's screen is readable in the footage only at 3 to 14 and 23 to 27, so those are the only stretches where the footage has to stay in step with the screen. There it is within about a quarter second. Elsewhere, pick footage for how it looks.

## Recording a new Simulator take

1. Reset the demo data from the repo root. This wipes whatever anyone has done in the live demo, so check nobody is mid-recording.

   ```bash
   node scripts/seed-demo.ts --remote --reset
   ```

2. Use the iPhone 17 simulator and the FixFinder Home Screen app, not Safari, so there is no address bar. Quit and reopen the app after a reset. If it opens black, press Home and tap the icon again.
3. Start the recorder in the background, and stop it with an interrupt. It exits with code 1 when stopped this way; the file is fine.

   ```bash
   xcrun simctl io <UDID> recordVideo --codec=h264 --force media/raw/<date>-sim-<what>-take<N>.mp4
   ```

   ```bash
   pkill -INT -f "simctl io .* recordVideo"
   ```

4. Leave a second or two of action after the last thing you need: the recorder squashes the tail of a take.
5. A tap right after a scroll only stops the scroll. Tap again once the screen is still.
6. Pages show a blank "Loading…" for a second or two after a tap. Cut from the tap straight to the loaded page.
7. Convert with the 744 x 1620 command above and add the take to the table.

## Things that will trip you up

- **This Mac's `ffmpeg` has no `drawtext` filter.** Put any text in the composition, not in ffmpeg.
- **A `<video>` with `data-start` cannot sit inside another element with `data-start`.** The panels are untimed wrappers shown and hidden with opacity; each cut is its own `<video>` inside one.
- **A camera or ring tween that starts later needs `immediateRender: false`**, or its start state shows from the first frame.
- **Animating SVG:** draw a path on with `pathLength="1"` and `strokeDashoffset` 1 to 0. For a line that grows to a partial length use a `<line>` and tween `attr: { x2 }`; a partial dash offset did not render. Grow a circle with `attr: { r }`; scaling it shifted it off its centre.
- **A take can end before you need it to.** `sim2x.mp4` stops at 95.7 s, so the end of Block 4 holds its last frame as a still.
- **You cannot watch video; you sample frames.** Tile stills into a contact sheet and read it:

  ```bash
  ffmpeg -ss <start> -t <length> -i media/renders/<name>.mp4 -vf "fps=4,scale=480:270,tile=10x5" sheet.png
  ```

  Scene-change detection finds the exact moment a screen changes:

  ```bash
  ffmpeg -i media/work/screen.mp4 -vf "select='gt(scene,0.04)',metadata=print:file=-" -an -f null -
  ```

- **You cannot hear it either.** Alex reviews with sound. To confirm a sound is in the mix, compare `volumedetect` on the same stretch of two renders, and ask him about levels.
