# The FixFinder video build

This folder builds the project video ([#68](https://github.com/AlexHagemeister/FixFinder/issues/68)) with [HyperFrames](https://hyperframes.studio), which renders video from HTML. This file describes how the build works. What is done and what is left lives on the issue.

## How it fits together

- **`build.mjs` is the only file to edit.** It holds the cut list (which second of which source shows when), the on-screen words, the layout and the styles, and it writes `index.html`. Never edit `index.html` by hand.
- **Every time is local to a voiceover block.** The voiceover is five recordings, one per teammate. `BLOCKS` in `build.mjs` says where each block starts on the video's timeline. Inside a block, every `at` is seconds from that block's first word, read from the word timings in `timing/vo1.json` to `vo5.json`. To move a cut, change one number and rebuild.
- **Media is not in the repo.** `media` is a link to Alex's course folder and git ignores it. On a new checkout, recreate it:

  ```bash
  ln -s "$HOME/Documents/SCHOOL/Coursework_Fa26/CS 160/FixFinder video" video/media
  ```

  Inside it: `raw/` holds what Alex exported, `work/` holds the converted copies the composition plays, and `renders/` holds finished videos.

## Build and render

Run these from `video/`:

```bash
node build.mjs
```

```bash
HYPERFRAMES_NO_TELEMETRY=1 npx hyperframes lint
```

```bash
HYPERFRAMES_NO_TELEMETRY=1 npx hyperframes render --quality looks --output media/renders/<name>.mp4
```

A 67-second render takes about 40 seconds. Use `--quality draft` while iterating. Load the `hyperframes-core` skill before changing how the composition is structured.

## Preparing the sources

The composition plays copies in `media/work/`, converted so every clip has one constant frame rate (30 fps), one video stream and no audio:

| File in `work/` | Made from (in `raw/`) | How |
|---|---|---|
| `footage.mp4` | `Fixfinder footage.mp4` | First video stream, 30 fps |
| `screen.mp4` | `Fixfinder screen capture.mp4` | Cropped to the phone (`crop=500:1080:710:0`), 30 fps |
| `sim.mp4` | `2026-12-06-sim-task2-task3-take1.mp4` | 30 fps, scaled to 496×1080 |
| `vo1.wav` to `vo5.wav` | `Voiceover-clips/FixFinder Voiceover Block N.wav` | Trailing silence trimmed; block 1 raised 1 dB, block 2 raised 3.5 dB |
| `result-still.png`, `sent-still.png` | `work/screen.mp4` at 15.6 s and 31 s | One frame each, for holds |

The commands:

```bash
ffmpeg -i "raw/Fixfinder footage.mp4" -map 0:v:0 -vf fps=30 -c:v libx264 -crf 17 -pix_fmt yuv420p -an work/footage.mp4
ffmpeg -i "raw/Fixfinder screen capture.mp4" -map 0:v:0 -vf "crop=500:1080:710:0,fps=30" -c:v libx264 -crf 15 -pix_fmt yuv420p -an work/screen.mp4
ffmpeg -i raw/2026-12-06-sim-task2-task3-take1.mp4 -map 0:v:0 -vf "fps=30,scale=496:1080" -c:v libx264 -crf 17 -pix_fmt yuv420p -an work/sim.mp4
ffmpeg -i "raw/Voiceover-clips/FixFinder Voiceover Block 2.wav" -af "volume=3.5dB,silenceremove=stop_periods=-1:stop_duration=1.2:stop_threshold=-50dB" work/vo2.wav
```

The word timings come from the local Whisper, run on each raw voiceover file:

```bash
mlx_whisper <file> --model mlx-community/whisper-large-v3-turbo --word-timestamps True --output-format json --output-dir <dir>
```

Whisper's times are reliable but its words are not: check them against what was said before putting text on screen.

## What is in the two Task 1 sources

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

## Things that will trip you up

- **This Mac's `ffmpeg` has no `drawtext` filter.** Put any text in the composition, not in ffmpeg.
- **A `<video>` with `data-start` cannot sit inside another element with `data-start`.** The panels are untimed wrappers shown and hidden with opacity; each cut is its own `<video>` inside one.
- **You cannot watch video; you sample frames.** Tile stills into a contact sheet and read it:

  ```bash
  ffmpeg -i media/renders/<name>.mp4 -vf "fps=1/2,scale=640:-1,tile=6x6" -frames:v 1 sheet.jpg
  ```

  Scene-change detection finds the exact moment a screen changes:

  ```bash
  ffmpeg -i media/work/screen.mp4 -vf "select='gt(scene,0.04)',metadata=print:file=-" -an -f null -
  ```

- **You cannot hear it either.** Alex reviews with sound. Ask for notes as times in the render.
