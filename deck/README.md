# The presentation stage

FixFinder's final presentation (December 8, 2026) ran as one web page instead of a slide deck. Each click moves the talk forward, and a strip under the stage shows the words for that part and who says them. [Team08_Presentation.pdf](../docs/Team08_Presentation.pdf) has stills of every page.

## Run it

```bash
python3 deck/serve.py 4180
```

Then open http://localhost:4180/. The arrow keys or a click move through the talk, and S shows or hides the script strip. To jump to a part, add `?step=LABEL` to the address.

The video and the phone clips the stage plays live in `deck/media`, which is not in git, so those parts show empty without them.

## How it's made

- `engine.js` runs the stage. Each step is added with `Stage.add({n, name, speaker, say, enter, rest})`.
- `part-*.js` and `part-*.css` hold the talk, one file per part. Animation uses GSAP (`vendor/gsap.min.js`).
- `kit.js`, `world.js` and `app-parts.js` draw the shared pieces: the city, the phone, and the app's screens.
- `tools/shot` takes stills of steps, and `tools/publish-copy` makes the copy the team rehearsed from.
