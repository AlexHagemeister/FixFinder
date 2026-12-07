# FixFinder design system

How every FixFinder screen looks, so the app reads as one app however many people (and agents) build it. Dark only for now; a light theme can come later from the same tokens.

- **The parts:** React components in [src/ui/](src/ui/index.ts). Import from `src/ui` and build screens from them.
- **The parts, live:** run the app (`bun run dev`) and open `/parts`. Every part is there with its rule.
- **How screens look and flow:** [design/system/prototype.html](design/system/prototype.html), a clickable prototype of every screen. Open it in a browser. Match it; build it from `src/ui`.
- **The values:** tokens in [src/ui/ui.css](src/ui/ui.css) (`--ui-accent`, `--ui-line`, and so on). Don't write a color, size, or font anywhere else.

The older screens still use the classes in `src/styles.css`, but those classes' tokens point at the design system's (`--ui-*`). Home, Settings, Location needed, Describe it yourself, and Check the report are built from `src/ui`; Result still mixes in the older classes. Don't add colors to `src/styles.css`; use a `--ui-*` token. New UI uses `src/ui` even when the screen next to it hasn't moved yet.

## Rules

1. **Each color has one job.** Blue (`--ui-accent`): things you can tap, plus the one highlighted word in Home's headline. Amber (`--ui-notice`): something needs the user; never red, nothing here is dangerous. Green (`--ui-success`): a step worked or a problem was resolved. Grey Sample chip: an answer from the stand-in (`bun run dev`). Everything else is greys.
2. **One primary button per screen**, at the bottom: the step forward. The quieter choice is a text button under it. No solid blocks of color and no glow.
3. **A card is something that opens.** It gets an edge and a chevron. Anything that doesn't open sits on the page, in rows split by thin lines.
4. **Lines are thin.** Dividers and card edges are 1 px in faint greys; button edges are a hairline (`--ui-hair`) in the stronger grey, so buttons still read as buttons.
5. **One Display heading per screen, at the top.** A screen in the report flow uses Title instead. Muted grey text is for details, never for what the user came to read. Keep a screen to a few text styles.
6. **Say who wrote it.** AI output is labeled: "Drafted by FixFinder" beside text FixFinder wrote, a Sample chip on stand-in answers, a Your edit or Your pick chip once the user changes something.
7. **Short words over explanations.** A line under the title can carry a screen's one rule ("Nothing is sent until you submit it."). Don't repeat the same fact in a note, a label, and a button.
8. **Thumb first.** Primary actions sit at the bottom; the photo button sits beside the tab bar; tap targets are at least 40 px tall.
9. **Motion is short and never in the way.** A change of state takes under about 400 ms (the sparks, below, are the one exception), and nothing waits for it: no motion blocks a tap or delays navigation (VISION invariant 3), and a part on its way out lets taps through. Use the motion tokens in `ui.css` (`--ui-dur-*`, `--ui-ease-out` coming in, `--ui-ease-in` going away) and the shared keyframes there; no other timings, no one-off keyframes. The looping progress marks (spinners, the scan line) are the one exception: they aren't changes of state, so they keep their own fixed loop durations. Every tappable part has a pressed state (the one `:active` rule in `ui.css`; add a new tappable part to its lists). A part that comes and goes leaves the way it came, through `usePresence`. Content that arrives after its page opened holds its space or fades in where it lands (`useAppear`, keyed so only what wasn't showing during the wait fades), never a 0 that then changes. A piece that settles while its part shows (a step's check) plays its arrival once, through `useArrival`; what was already settled when the part opened doesn't move. One thing shown in two layouts of the same screen (the photo on Result, card then full width) moves between them through `useMorph`, so the change reads as one thing moving, not a new screen. A change the user just made that worked plays one shared moment, never a per-screen copy: the count ticks (`Count`), the green Joined chip pops in while its check draws on, a few green and grey sparks burst out of it one after another and fade as the chime rings out (gone at about 1 s; they block nothing, so they are the one change of state allowed past about 400 ms, timed by `--ui-dur-ring` and `--ui-stagger-strum`), and a soft chime strums up a major chord (`JoinedChip`, `DrawnCheck`, `Sparks`), Sent's big green check and the small one (`BigMark tone="ok"`, `CheckBadge`) play that same beat with `fresh`, and Sent's big check, the app's biggest moment, adds a bigger burst of sparks (`Sparks size="mark"`) and the fullest chime, something that turns into something else changes where it sits (`Swap`), and something the user just added rises into its list (`ui-rise`: their report on Home, a problem update, a comment). A change made from a sheet waits out the sheet's exit (`afterSheet`, the `is-after-sheet` class), so it doesn't play dimmed under the backdrop. It plays only when the user made the change in front of them (a tap, or the page that tap opened), never when data changes underneath. What comes next waits for the beat through the part's `onSettled`, not a timer: the report sheet after the Joined chip's beat, and Result's answer after the Finding who is responsible step turns green (`StepList`'s `onSettled`), so the user sees the step work before the answer replaces it. That step then stays up for `FOUND_HOLD_MS` (1 s, in `src/flow/timing.ts`) from the moment it turns green, so the user can read who it found; this is pacing, like the steps' minimum time, not motion. **Sounds.** Every sound is one of four cues from one shared part, `playCue` in `chime.ts`: made with Web Audio, no file, one soft-bell voice, following the iPhone's silent switch. `join` (the Joined chip): a strum up C major. `found` (Result, as the Finding who is responsible step turns green, before the answer opens): the strum's first two notes. `sent` (Sent's big check): the strum with a G6 on top, the fullest. `fail`: two notes stepping down, further apart and quieter than the strum, never harsh, for leaving a rabble or campaign, a report that stops (FixFinder can't tell what the problem is, can't reach the photo reader, the first lookup fails, location is denied, or Home's notices: not a photo, no location), and an action the Worker refused (a join, start, leave, comment, update, or report). The positive cues come only from their parts (`JoinedChip`, `BigMark`, Result's found step), plus one preview: turning Sounds on in Settings plays `found`. The fail cue plays where the failure is recorded (`ReportFlow`'s stop and photo problem, the lookup, `RabbleSession`'s `refuse`, the Leave button), never where a `Notice` shows, so a notice showing again stays quiet. Like motion, a cue plays only for what the user just did, never on a reload or coming back, and the same cue never plays twice in one moment. A failure that keeps what the user had (a lookup again after an edit, outside Berkeley) stays quiet. The Sounds row in Settings turns every cue's sound off, kept on this device; `playCue` checks it, so a new cue needs nothing more. Every cue is also felt: `playCue` gives a short haptic with it, a single buzz for `join`, `found`, and `sent` and a double buzz for `fail`, with Sounds on or off (the phone's own haptics setting applies on its own), so a new cue gets its haptic from the same call. It works where the browser has the vibration API (Android); iPhone has none, and a switch flipped from script doesn't tick there (tested on iOS 27.2), so on iPhone and desktop cues are only heard. A cue's notes, gap, levels, ring, and haptic pattern are named at the top of `chime.ts`.

**Reduce Motion** (`prefers-reduced-motion`): slides, pops, and ticks become fades, a drawn check is simply there, the sparks are left out (the sound still plays), presses keep their fill or dim but don't shrink, spinners pulse instead of turning, the scan line stops, step checks and lines fade in instead of growing, and a morph fades in place. Nothing else moves. Changes of state get this from one block that zeroes the distance tokens, so a new part that uses the tokens and shared keyframes needs nothing more; only the looping progress marks (spinners, scan line), the sparks, and the Sounds switch's knob (it jumps instead of sliding) have their own small Reduce Motion rules.

## Which part to use

| You need | Use |
|---|---|
| A screen | `Screen` (with `actions` for the bottom buttons, `footer` for `Dock`) |
| Home's top row | `BrandRow` |
| Back or Cancel, top left | `TopBar` with `BackButton` |
| A heading | `Display` (one per screen), `Title`, `SectionTitle`, `SectionHead` (with a count; a `Small` right under it is its note; `mark` on its left, like Sent's `CheckBadge`) |
| The top of a report-flow screen: Title, Sample chip, one line | `TitleHead` (`alone` when no `TopBar` sits above it; `mark` for a `BigMark` above the title) |
| The step forward | `Button` (primary) |
| The quieter choice under it | `Button variant="text"` |
| An action next to what it acts on | `Button variant="outline"`, two side by side in `ButtonPair` |
| Undo immediately after a change | `Button variant="inverse"` |
| Edit, Change, Copy beside a field | `ActionButton` |
| A link to another site | `ExternalLink` |
| A button on a photo | `PhotoOverlayButton` |
| The tab bar and photo button | `Dock` (it contains `PhotoButton`) |
| One fact with its name | `Field` with `Value` |
| A list on the page, split by thin lines | `Rows` and `Row`; a row that opens its own page takes `onOpen` (title gets a chevron, its action stays beside it), and `photo` for a thumbnail at its left |
| A list where each row opens | `Group` and `GroupRow` (without `onClick` it's a plain row with no chevron) |
| An on/off setting (Settings' Sounds) | `GroupRow` with `toggle={{ on, onChange }}`: the whole row is the switch (`role="switch"`), with the switch at its right, the soft blue track and blue knob when on, and no chevron |
| A report on its own | `ReportCard` (in a `Carousel` on Home). Its `ReportStatus` sits below the photo, compact: where it was sent and when, then the latest problem update. `fresh` on the report just sent, on the Home that Sent's Done opened: it rises into its place. |
| The way from a carousel to the full list | `SeeAllCard`, last in the `Carousel` |
| A section with nothing in it yet | `EmptyState` (`icon`, `title`, and the next step as its children), in place of the section's list. Signed out, the next step is Sign in with Google; never sample content in its place |
| A photo at the top of its own page (Report detail, rabble, campaign, problem) | `ReportPhoto` (`photos` for a count, no `src` for an empty box, `after` for Before and After side by side once resolved) |
| A report in a list | `ReportRow` in a `Group` (one status line: Sent and the date, or Reported resolved with `resolved`) |
| A problem, rabble, or campaign in a feed (Near you, My activity) | `FeedCard` in a `Feed`; `header` at the top of its own page. Set `reportedResolved` to show the green Resolved chip while the newest problem update marks it Resolved; there is no other status. |
| One report summed up, not opening (Sent) | `SummaryRow` in `Rows` |
| Report status: where a report was sent and when, then the latest problem update (green check and green text once it is marked Resolved). No steps: FixFinder can't see the city's case | `ReportStatus` (`compact` on a card, where `sentOn` gets its own line). On a page, `action` (Add update) and `history` (the Problem updates link) sit under it. `fresh` (with `afterSheet` when it came from the Add update sheet) on the update the user just added: it rises in, and a resolved one's `CheckBadge` plays its beat |
| All reports and updates, in date order (Problem updates) | `HistoryTimeline` |
| What FixFinder is doing | `StepList` (a step's `action`, like Edit, sits on its right). A finished step's mark and the line below it are green, and its detail carries a Sample chip when a stand-in found it. A step that finishes while it shows pops its check in while it draws on, and fills its line down; `onSettled` runs once every step has finished and that has played (at once if it already has), so what comes next (Result's answer) waits for it |
| Steps the user takes elsewhere | `NumberedSteps` |
| Text the user sent, shown back | `Quote` |
| A label beside a field name | `Chip` (`sample`, `yours`, `ok`, `kind` for Rabble, Campaign, Problem) |
| A state chip that opens a sheet about it (Joined opens Leave) | `Chip` with `onClick`: a button with a blue chevron and a 40 px tap target |
| Something went wrong | `Notice`; `BigMark` at the top of a screen that stops the flow |
| The report went out (Sent) | `BigMark tone="ok"` in the `TitleHead`'s `mark`; `fresh` when the user just sent it, so its check draws on, a big burst of sparks flies out, the sent cue plays, and what's under it rises in. Once per send: coming back to Sent shows it without `fresh` |
| A question FixFinder can't answer, or steps the user takes outside FixFinder (the Home Screen steps, with `NumberedSteps` inside) | `Sheet` |
| A quick confirmation | `useToast()`: `say("You left the rabble")` shows it in the app's one toast slot (`ToastProvider`, around the app and the parts page), so two never stack. `Toast` is the slot itself: a screen with its own slot renders `<Toast>{message}</Toast>`, shown while `message` is set |
| A way to take back the change a toast confirms (Undo after leaving a rabble or campaign) | `say(message, { label: "Undo", onClick })`: one light inverse button at the toast's end. A toast with an action stays up 6 s instead of 3, its time stops while the pointer is over it or focus is inside it (WCAG 2.2.1), and tapping it runs the action and closes the toast. `say` returns a close for that toast, for when what it says stops being true (the leave didn't go through). `Toast` takes the same `action` |
| The user just joined, or is in it: the green Joined chip | `JoinedChip` (`fresh` right after the tap plays its beat, with its sparks and chime, `onSettled` holds what comes next, `onLeave` opens Leave, `joined={false}` fades it out after the Leave sheet; Undo in the Leave toast brings it back without `fresh`, so quietly: no sparks, no chime) |
| Sparks and a chime for getting into a rabble or campaign, or sending a report | Nothing to add: `JoinedChip` and `BigMark tone="ok"` with `fresh` play both. `Sparks` is the burst itself (`size="chip"` or `"mark"`, the bigger one); its two colors are set once, on `.ui-sparks` in `ui.css` |
| A sound | `playCue("join" \| "found" \| "sent" \| "fail")` from `chime.ts` (rule 9). The positive cues come from their parts, so a screen never calls them (the one exception: Settings plays `found` when Sounds is turned on); a screen or the session calls `fail` only where a failure the user just caused is recorded, never where its notice renders. Each cue's notes, gap, levels, ring, and haptic pattern are at the top of `chime.ts`; Settings' Sounds row turns the sounds off, and the haptic still plays where the phone has the vibration API |
| A count the user just changed (joined, left) | `Count` (`play` right after the tap, `from` when a page was opened by the change, `afterSheet` for Leave) |
| One thing turning into another where it sits (Join into Joined, Problem into Rabble) | `Swap` (`id` is what shows, `play` after the tap, `from` on arrival) |
| A check for "that worked" that draws itself on | `DrawnCheck` (green from where it sits) |
| The small green check in a disc: a problem marked Resolved, a report saved | `CheckBadge` (`fresh` right after the user made it so: it pops in while its check draws on; `label` when the text beside it doesn't say what it means) |
| A part that comes and goes (a sheet, a toast, a menu) and should leave the way it came | `usePresence(open, content)`: render while `present`, set `data-state` and `ref`, and give it an exit keyframe on `[data-state="closing"]` in `ui.css` |
| A piece that settles while its part shows (a step getting its check) and should arrive once | `useArrival()`: `arrived(key, settled)` is true only for what settled after the part mounted; put a class on it and give that class its arrival in `ui.css` |
| One thing shown in two layouts of the same screen (Result's photo: its card while FixFinder works, full width with the answer) | `useMorph(key)`: put its ref on the element in each layout (`ReportPhoto` takes `ref`); the new one grows from the old one's box and corners. `key` (the photo's URL) keeps one photo from turning into another |
| Content that can arrive after its page opened (a rabble's reports) | Hold its space (`ReportStatus pending`), leave out counts until it arrives, and `useAppear(loaded)`: call its `appear(key)` with a stable id for each piece, so only what wasn't showing during the wait fades in place |
| Text entry | `TextInput` (one line), `TextArea` (grows with its text) |
| An optional on/off choice in a form | `Checkbox` with a tappable label |
| A photo or its placeholder | `Thumb` |
| An icon | `Icon name="..."` |

## Adding a part

If what you need isn't here, add it in the same PR as the screen that needs it:

1. The component in `src/ui/`, exported from `src/ui/index.ts`, styled in `src/ui/ui.css` with the existing tokens. No new colors; if a color seems missing, ask the team first.
2. A `Part` on the parts page (`src/ui/PartsPage.tsx`) with a one-line rule.
3. A row in the table above, and a rule above if it needs one.

Change an existing part the same way: in `src/ui`, so every screen that uses it changes together.
