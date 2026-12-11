<div align="center">

<img src="docs/readme/slide-title.jpg" alt="FixFinder. Snap it. We'll find who fixes it. Team Octopod: Alan, Alex, Allena, Angy, Brian." width="100%">

**Photograph something broken in a public space. FixFinder finds who is responsible for fixing it and helps you report it.**

A CS 160 final project by Team 8, Octopod, at UC Berkeley, Fall 2026.

[**Open the app**](https://fixfinder.alexhagemeister.workers.dev) · [**Watch the video**](https://www.youtube.com/watch?v=A64xxVCyGRA) · [Presentation slides](docs/Team08_Presentation.pdf) · [Vision](VISION.md) · [Developer guide](#developer-guide)

</div>

---

## Watch the video

[![FixFinder project video, 1 minute 15 seconds. Opens on YouTube.](docs/readme/video-thumbnail.jpg)](https://www.youtube.com/watch?v=A64xxVCyGRA)

## The problem

<img src="docs/readme/slide-problem.jpg" alt="Who fixes this? A cracked sidewalk, a smashed bus shelter, and a pothole, labeled Public Works?, AC Transit?, and Caltrans?. 3 of the 4 people we interviewed didn't know who was responsible." width="100%">

We interviewed four people and watched two try to report a problem. Three of the four didn't know who was responsible for fixing it.

## What FixFinder is

Someone notices a pothole, a smashed bus shelter, or a broken streetlight. They take a photo. FixFinder uses the photo and their location to work out which agency owns the problem and how that agency takes reports. Then it helps them finish the report quickly.

Most people never report these problems, because finding the right agency is the hard part. FixFinder does that part for them. The user still checks the report and sends it themselves.

The full statement of what FixFinder is for lives in [VISION.md](VISION.md).

### A report, from photo to sent

<table>
  <tr>
    <td align="center" valign="top" width="20%"><img src="docs/readme/1-home.png" alt="Home: See something broken? with the latest pothole report and Start a campaign" width="170"></td>
    <td align="center" valign="top" width="20%"><img src="docs/readme/2-result.png" alt="Result: Working on your report, with reading the photo, pinning down the location, and finding who is responsible all done" width="170"></td>
    <td align="center" valign="top" width="20%"><img src="docs/readme/3-check-the-report.png" alt="Check the report: goes to City of Berkeley 311 with its source, and the report text FixFinder drafted" width="170"></td>
    <td align="center" valign="top" width="20%"><img src="docs/readme/4-sent.png" alt="Sent: Sent to City of Berkeley 311, added to My activity" width="170"></td>
    <td align="center" valign="top" width="20%"><img src="docs/readme/5-rabble.png" alt="A rabble's page: Pothole, 2 joined, report status Resolved" width="170"></td>
  </tr>
  <tr>
    <td align="center" valign="top"><b>1. Home</b><br><sub>Tap the camera and take a photo.</sub></td>
    <td align="center" valign="top"><b>2. Result</b><br><sub>AI reads the photo and finds who is responsible.</sub></td>
    <td align="center" valign="top"><b>3. Check the report</b><br><sub>AI drafts the report text. You can change any word.</sub></td>
    <td align="center" valign="top"><b>4. Sent</b><br><sub>You send it the way the agency takes reports.</sub></td>
    <td align="center" valign="top"><b>5. Rabble</b><br><sub>Neighbors join behind one problem and post updates.</sub></td>
  </tr>
</table>

These are screen recordings of the real app on an iPhone simulator, using the demo data. Below, the same flow on a real phone, on a real sidewalk.

<img src="docs/readme/slide-in-use.jpg" alt="A hand holding a phone running FixFinder over pizza boxes on a sidewalk, next to the screen recording: Working on your report, with all three steps done and City of Berkeley 311 found." width="100%">

## How the AI finds who is responsible

<img src="docs/readme/slide-ai-routing.jpg" alt="AI call 2. It gets the photo, the description, the location, and the routing table. It decides AC Transit, by its id. The routing table holds 23 responsible parties, and the model may answer only with ids from this table. Impossible, not unlikely." width="100%">

FixFinder makes three AI calls for each report:

1. **Reading the photo** suggests a short description of the problem, like "Overflowing trash can", or says it couldn't tell.
2. **Finding who is responsible** gets the photo, the description, and the location, and answers with ids from the routing table only: a party, the channels of that party that fit, and whether it is an emergency. The routing table lists the 23 responsible parties FixFinder knows in Berkeley, so the model can't name an agency that isn't real.
3. **Writing the report text** drafts what the user sends. The user can change any word before they send it.

[Which AI steps there are](#which-ai-steps-there-are) has the details, including the guards on each call and its daily spending cap.

## How the design changed

<table>
  <tr>
    <td width="50%"><img src="docs/readme/slide-plan.jpg" alt="Our plan: we'd hoped to update users with the status of their reports, but that data isn't publicly available. An early design shows Submitted, then Received and Resolved, which we can't see." width="100%"></td>
    <td width="50%"><img src="docs/readme/slide-rabbles-campaigns.jpg" alt="What it led to: rabbles and campaigns." width="100%"></td>
  </tr>
</table>

We had planned to show each report's status as the city worked on it. That data isn't publicly available, so instead of relying on an agency, FixFinder lets people crowdsource the status of problems. A **rabble** is everyone behind one problem: the people who reported it and the people who joined it, who post updates when it's still there or Resolved. A **campaign** gathers people behind something a place is missing, like bike racks outside a library.

<img src="docs/readme/slide-prototypes.jpg" alt="How we built it: a few sketches in Figma, then prototypes we could click through." width="100%">

The full story, from research to the finished app, is in the [presentation slides](docs/Team08_Presentation.pdf).

## Try it on your phone

<table>
  <tr>
    <td align="center" valign="middle"><img src="docs/readme/qr-code.png" alt="QR code that opens fixfinder.alexhagemeister.workers.dev" width="160"></td>
    <td valign="middle">

**Live link:** https://fixfinder.alexhagemeister.workers.dev

Scan the code with your phone's camera, or open the link.

FixFinder is a web app that you save to your phone's Home Screen, so it opens like any other app. The first time you open it in a phone browser, FixFinder shows these steps for that browser, and Settings keeps them under **Add to Home Screen**.

</td>
  </tr>
</table>

<details>
<summary><b>Add FixFinder to your Home Screen</b></summary>

- **iPhone (Safari):** open the link in Safari. Tap the menu button at the left of the address bar, then **Share**. Scroll down and tap **Add to Home Screen**. If you see **Open as Web App**, turn it on. Tap **Add**.
- **iPhone (Chrome):** tap **Share** on the right of the address bar, tap **Add to Home Screen**, then tap **Add**.
- **Android (Chrome):** open the link in Chrome. Tap **More** (**⋮**) on the right of the address bar, tap **Install and create shortcut**, then **Install**. When Chrome offers its own install prompt, FixFinder shows an **Install** button that opens it in one tap.

The steps come from [Apple's iPhone guide](https://support.apple.com/guide/iphone/bookmark-a-website-iph42ab2f3a7/ios) and [Google's Chrome help](https://support.google.com/chrome/answer/9658361), read on 2026-12-05. The in-app steps live in `src/install/device.ts`; change both together.

</details>

The app asks for your location when you take or choose a photo for a report, because it needs your location to find the agency responsible for the spot you photographed. Near you asks only when you tap Use my location, and opening Home never asks.

## Where the API key goes

FixFinder calls its AI models through OpenRouter. The key is never in the app's code. It is a secret on the Cloudflare Worker, and it is read in one place: [`worker/model-calls.ts`, line 37](worker/model-calls.ts#L37), where `createOpenRouter({ apiKey: env.OPENROUTER_API_KEY })` builds the client that every AI step uses.

To run FixFinder with your own key, deploy the Worker to your own Cloudflare account and set the secret:

```sh
bunx wrangler secret put OPENROUTER_API_KEY
```

[Keys and secrets](#keys-and-secrets) has the full details, and [Where the AI runs](#where-the-ai-runs) explains how every call is recorded with its cost.

## The team and the course

Octopod is Team 8:

- Allena Oglivie
- Alex Hagemeister
- Alan Li
- Brian Chu
- Angy He

FixFinder is the semester project for **CS 160: User Interface Design and Development** at UC Berkeley, taught by Eric Paulos in Fall 2026. The course asks each team to build a web app that uses AI.

Deadlines, deliverables, and grading live on the [course site](https://teaching.paulos.net/cs160_FL2026/) and bCourses. Course questions go to Ed.

The full text of the staff's instructions for the six final deliverables (PR, poster, presentation, video, public showcase, report) is copied into [docs/project-instructions/](docs/project-instructions/README.md). bCourses stays the authority if they differ.

Team chat happens in the Octopod Discord server.

---

# Developer guide

How the team builds FixFinder with AI coding agents, and how to run it yourself.

- [How we work](#how-we-work)
- [How the agent files work](#how-the-agent-files-work)
- [How FixFinder is built and shipped](#how-fixfinder-is-built-and-shipped)
- [Keys and secrets](#keys-and-secrets)
- [AI usage](#ai-usage)
- [Run it locally](#run-it-locally)

## How we work

- **Issues are the to-do list.** Every piece of work starts as a [GitHub issue](https://github.com/AlexHagemeister/FixFinder/issues) that says what should change and how we will know it works. Don't keep task lists in files.
- **Milestones are phases.** Each [milestone](https://github.com/AlexHagemeister/FixFinder/milestones) names what the team is trying to find out and what ends the phase.
- **Every change goes through a pull request.** Work on a branch, open a PR, and merge into `main` when it is ready. Nobody has to wait on anyone else to keep moving.
- **Every PR gets offered a second look.** Before you merge, your agent offers a review by a fresh agent. To ask for one yourself, open a new agent session and paste: `Review PR <number> in this repo by following REVIEWING.md.`

This workflow is called GNADD. Its guide and agent skills are at [AlexHagemeister/gnadd](https://github.com/AlexHagemeister/gnadd).

## How the agent files work

We build FixFinder partly with AI coding agents, tools like Claude Code, Cursor, or Codex that read and write code. An agent starts every session knowing nothing about the project. Four files at the top of this repo give it that context, so its work stays pointed at what the team has decided. They are written mainly for agents, and they change as the project does.

**[VISION.md](VISION.md) steers agents toward the goal.** It says what FixFinder is for, in three parts. Core holds what stays true however the app gets built, and an agent that runs into a conflict with Core stops and raises it instead of working around it. Possibility space holds ideas we might build. Open tensions holds questions we have not settled. The file grows with the project: ideas get added, wording changes, and a feature moves into Core once the team decides FixFinder needs it. It holds no tasks, order, or status. Those live in issues.

**[DESIGN-VOCABULARY.md](DESIGN-VOCABULARY.md) gives the team and its agents shared design terms.** It defines the CS 160 vocabulary: affordances, signifiers, the two gulfs, Nielsen's heuristics, and more. Agents use these terms when they discuss or review design, so their feedback connects back to the course. The file changes when the team decides to add or reword a term.

**[GLOSSARY.md](GLOSSARY.md) gives everyone one word for each thing in FixFinder.** It defines the app's own terms (problem, report, responsible party, case) and lists the words to avoid, so teammates and agents mean the same thing in conversation, issues, code, and on screen. It also names the screens and UI elements, so "x on the y screen" has an answer. A term gets added when the team settles on a word.

**[DESIGN-SYSTEM.md](DESIGN-SYSTEM.md) keeps every screen looking like the same app.** It points at the components in `src/ui/`, lists which one to use for what, and holds a few rules (one job per color, one primary button per screen, cards only for things that open). Run the app and open `/parts` to see every component; [design/system/prototype.html](design/system/prototype.html) shows how the screens look and flow. A screen that needs a part the library doesn't have adds it there.

**[AGENTS.md](AGENTS.md) holds the standing rules for agents.** Agents read it at the start of every session. It points them at the four files above and at this README's build section, and sets how they write design findings. A rule we want every agent to follow goes here.

**[REVIEWING.md](REVIEWING.md) is the checklist a reviewing agent follows.** It is not session context like the four files above: agents read it only when they review a PR, so it costs nothing the rest of the time.

When a design call comes up, name the principle at stake ("this is a gulf of evaluation problem", "this fails Nielsen 1"). Using the course's terms is part of how the team learns them.

## How FixFinder is built and shipped

```mermaid
flowchart LR
  phone["Phone<br/>(the app: React + Vite)"]
  subgraph cf["Cloudflare"]
    worker["Worker<br/>/api/..."]
    calls[("D1: model calls<br/>and their cost")]
    demo[("D1: fixfinder-demo<br/>problems, reports, users")]
  end
  openrouter["OpenRouter<br/>(AI models)"]
  google["Google sign-in"]
  phone -- "photo, location" --> worker
  worker -- "every model call" --> openrouter
  worker --> calls
  worker --> demo
  worker --> google
```

| Part | What it is | Where it lives |
| --- | --- | --- |
| The app | TypeScript and React, built into plain web files by Vite. Bun installs packages and runs scripts. | `src/` |
| Hosting | Cloudflare, on its free plan. | `wrangler.jsonc` |
| The Worker | Answers every `/api/...` request: the AI steps, the shared data, and sign-in. Holds the OpenRouter key. | `worker/` |
| Model-call record | Every model call's operation, model, tokens, and cost, in a D1 database. | `migrations/` |
| Shared data | Problems, rabbles, campaigns, reports, and photos, in a second D1 database. | `migrations-demo/`, `worker/data/` |
| Sign-in | Google only, through Better Auth. | `worker/auth/` |

### Where the AI runs

Real AI calls run only on Cloudflare, in the Worker script in `worker/`, which answers the app's `/api/...` requests. The Worker holds the OpenRouter key, and every model call it makes goes through `worker/model-calls.ts`. That file records each call's operation, model, tokens, and cost in a Cloudflare database (D1). A test fails if any other file reaches OpenRouter, so no call goes unrecorded.

<details>
<summary>More detail: migrations and trying Worker changes</summary>

The database's tables are defined in `migrations/`. After adding a migration there, apply it with `bunx wrangler d1 migrations apply fixfinder-model-calls --remote`. On your own machine, `bun run dev` sends `/api/...` requests to the live Worker, so you never need a key. To try a change to the Worker code itself, push the branch and use its preview link, or run the app locally against it with `FIXFINDER_API_TARGET=https://<branch-preview-link> bun run dev:real-ai`. To develop the Worker's data or sign-in code on your machine, use `bun run dev:worker` (see [Run it locally](#run-it-locally)).

</details>

### Which AI steps there are

Each AI step is a Worker route, and each can use its own model, set in `worker/models.ts`.

| Step | Route | What it does |
| --- | --- | --- |
| Reading the photo | `POST /api/describe-photo` | Suggests a short description of the problem, like "Overflowing trash can", or says it couldn't tell. |
| Finding who is responsible | `POST /api/find-responsible-party` | Answers with ids from the routing table only: a party, the channels of that party that fit, and whether it is an emergency. |
| Writing the report text | `POST /api/draft-report` | Drafts the report for reports that go out by email or an online portal. |

All three share a daily cap: any call is refused once the day's recorded spend (UTC) reaches $0.50.

<details>
<summary>More detail: each step's guards, checks, and test scripts</summary>

- Reading the photo (`POST /api/describe-photo`, in `worker/describe-photo.ts`) suggests a short description of the problem, like "Overflowing trash can", or says it couldn't tell. The route is open to the internet, so it guards the budget before every call: it refuses a photo over 10 MB or in a format the model can't read (it reads JPEG, PNG, WebP, and GIF), more than about 20 calls a minute (Cloudflare's limit lets a few extra through), and any call once the day's recorded spend (UTC) reaches $0.50. The app shrinks each photo to a JPEG 1024 pixels on its long side before sending it. A HEIC photo (iPhones save them, and so can some Android phones) that the browser can't show, as in Chrome and Firefox, is first turned into a JPEG by `heic-to`, which loads only then (about 800 KB gzipped). When the browser can't shrink a photo at all, it sends the photo as it is, and a photo the route refuses gets Retake photo and Describe it yourself on Result, not Try again.
- Finding who is responsible (`POST /api/find-responsible-party`, in `worker/find-responsible-party.ts`) sends the same shrunk photo with the description and the location detail, and the model answers with ids from the routing table only: a party, the channels of that party that fit, and whether it is an emergency. The app checks those ids and picks the channel with the channel rule (`src/routing/responsible-party.ts`). Before any call, the app checks the location detail's city: outside Berkeley stops with a notice, and no model is called. The route has the same guards as the photo reader, with its own count of about 20 calls a minute and the same daily cap, shared across both steps. `bun run try-lookup <branch-preview-link> <case ids>` runs it on the Berkeley test cases you name and prints expected against got; each case in Berkeley is a real call.
- Writing the report text (`POST /api/draft-report`, in `worker/draft-report.ts`) runs once the lookup answers, for reports that go out by email or an online portal only. It sends the same shrunk photo with the description, the location's name, the responsible party, and the channel kind, so the draft can add a detail that helps someone find the problem. The draft makes the user's case: what they saw, why a problem like it matters to the people who live with it, and a sincere ask to fix it, without inventing incidents or details. The Worker checks the draft before answering, and throws out one with a placeholder, markdown, a subject line, a sign-off, a claim that the photo is attached or "the photo shows", or the location reworded; the app then shows its short sentence. It has the same guards as the other two steps, with its own count of about 20 calls a minute and the shared daily cap. `bun run try-draft <branch-preview-link> <case ids>` writes drafts for the Berkeley test cases you name and prints each one; each draft is a real call.

</details>

### Shared data and sign-in

What people add in the app (problems, rabbles, campaigns, joins, problem updates, campaign comments, filed reports, and their photos) is stored in a second D1 database, `fixfinder-demo`, bound as `DEMO_DB`. Live, every branch preview, and `bun run dev` all use this same data, the way they all use the live AI, so what you add while testing shows up for everyone until the demo is reset.

Signing in uses Google only, through Better Auth running in the Worker at `/api/auth/...` (`worker/auth/`), with users and sessions in `fixfinder-demo`. Sign-in is asked for only at the moment an action needs it (see Sign-in prompt in the [glossary](GLOSSARY.md)), and nothing from photo to Sent asks.

<details>
<summary>More detail: tables, routes, photos, and limits</summary>

The `fixfinder-demo` database is separate from the model-call record, so a reset or reseed of the demo can never touch the spend cap's record. Its tables are defined in `migrations-demo/`. After adding a migration there, apply it with `bunx wrangler d1 migrations apply fixfinder-demo --remote`. The Worker answers the app's reads and writes at `/api/data/...` (the routes are listed in `src/data/types.ts`, and the code is in `worker/data/`). Photos are kept in the database as the already-shrunk JPEG and served from a Worker route. Screens fetch when they open and when the app comes back into focus; nothing updates live. Problem updates need no sign-in, so that route allows about 20 a minute from one sender and caps the text's length.

The Worker answers `/api/auth/...` only on the live host, branch previews, and localhost.

</details>

### Seeding and resetting the demo data

`scripts/seed-demo.ts` fills the database with fake Berkeley activity: 8 fake users, 7 problems (4 of them rabbles), and 2 campaigns. Apply the migrations first, then:

```sh
bunx wrangler d1 migrations apply fixfinder-demo --local   # the local database, for dev:worker
bun scripts/seed-demo.ts --local                           # seed it
node scripts/seed-demo.ts --remote                         # seed the live database (needs `bunx wrangler login`)
node scripts/seed-demo.ts --remote --reset                 # empty the demo tables, then seed again
```

Reset before filming or showing the demo, to clear what testing added and to move the dates forward.

<details>
<summary>More detail: seed data, dates, and what a reset keeps</summary>

Its data is in `scripts/seed-data.ts`, and its photos are in `src/ui/parts/`, credited in `src/ui/parts/CREDITS.md`. Every date in it counts back from the day the seed runs (`daysAgo` in `seed-data.ts`), so the demo looks fresh whenever it is seeded: the same order and gaps, ages that read the same, and the Fallen street sign resolved 2 days ago, which is why it still shows with its Resolved chip in Near you. It is safe to run twice; a second run adds nothing and never overwrites what people have added since, so a change to a seeded row, and moving the dates forward, shows only after `--reset`.

The remote seed has to run with Node, not Bun, because wrangler's remote bindings don't work under Bun. Local seeding works with either. `--reset` empties only the demo tables and the seeded users (ids starting `seed-`); real users, their sessions, and the model-call database stay. Near you drops a settled problem 7 days after it settled, so the street sign's Resolved chip is gone about 5 days after a seed, and the other ages keep growing. Add `--reset` to a `--local` run to do the same to the local database.

</details>

### From branch to live

- **Push a branch:** Cloudflare builds the branch and puts it at its own preview link, so you can try your change on a phone before anyone merges it. The link is the branch name with slashes turned into dashes, then `-fixfinder.alexhagemeister.workers.dev`. For example, the branch `issue-1/phone-app-shell` lives at `issue-1-phone-app-shell-fixfinder.alexhagemeister.workers.dev`.
- **Open a pull request:** two automatic checks run on it. `ci` installs the app, checks the TypeScript, builds it, and runs the tests. `Workers Builds: fixfinder` is Cloudflare building the preview link. A red check means something broke.
- **Merge it:** Cloudflare rebuilds `main` and updates the live link. A phone that already has FixFinder open or on its home screen downloads the new version the next time the app opens, then reloads into it on its own.

## Keys and secrets

**This repo is public. Never commit an API key.**

- The team's OpenRouter key lives only in Cloudflare, as a secret on the Worker, never in the app's own code, since everything in the app is sent to every phone. Nobody needs a copy of it to build FixFinder.
- If a key does get committed, tell the team right away so it can be revoked. Deleting it in a later commit does not remove it from the history.

<details>
<summary>More detail: setting the secrets, Google sign-in, and deleting accounts</summary>

- Alex sets it. `bunx wrangler secret put OPENROUTER_API_KEY` sets it for the live app, and `bunx wrangler preview base-config secret put OPENROUTER_API_KEY` sets it for every branch preview created afterward. A branch pushed before that needs `bunx wrangler preview secret put OPENROUTER_API_KEY`, run on that branch. Without the key, the Worker fails and nothing is spent.
- Sign-in has four more secrets on the Worker: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `BETTER_AUTH_SECRET` (the key that signs sessions), and `OAUTH_PROXY_SECRET` (below). All four are set the same way as the OpenRouter key: `bunx wrangler secret put <NAME>` for the live app and `bunx wrangler preview base-config secret put <NAME>` for previews. Without them, sign-in fails and the rest of the app still works.
- Google sign-in uses the Google Cloud project "FixFinder" (`fixfinder-516802`). Its consent screen is published (In production), External, with only the basic scopes, and it links to the app's Privacy page. The OAuth client "FixFinder web" has these redirect URIs, each ending in `/api/auth/callback/google`: the live app, `http://localhost:5173`, and the previews of branches `issue-74/shared-demo-data` and `issue-78/report-status-tracker`, added before the relay below.
- Every other branch preview signs in through the live app, so no new preview needs registering. (The registered ones, listed in `worker/auth/hosts.ts`, and localhost sign in directly.) Google sends the sign-in to the live app, which passes it back to the preview, encrypted with `OAUTH_PROXY_SECRET`, and the preview signs the user in. This is Better Auth's oAuthProxy plugin, set up in `worker/auth/index.ts`. `OAUTH_PROXY_SECRET` is set on the live app and in the preview base config the same way as the others, with the same value on both. A preview signs in this way only once the live app runs the plugin, and a branch pushed before the secret was set needs `bunx wrangler preview secret put OAUTH_PROXY_SECRET`.
- Someone who wants their account and what they posted deleted taps Delete account in Settings (`DELETE /api/data/account`, in `worker/data/delete-account.ts`), or writes to hagemeister.alex@gmail.com, the contact on the Privacy page.

</details>

## AI usage

Our AI usage through the course is limited. Build and test against the stand-in AI step, which returns made-up but realistic results. Real AI calls spend the team's shared course budget, so make them on purpose and keep an eye on spend with `bun run model-calls`.

| | Stand-in | Real |
| --- | --- | --- |
| Where | `bun run dev` | The live app, every branch preview, and `bun run dev:real-ai` (http://localhost:5174) |
| What it returns | Every photo gets the description "Pothole" and City of Berkeley 311's pothole form, and the report text is a sample draft built from those. Nothing is sent. | The real photo reader, lookup, and report drafter. |
| Use it for | Screens, flows, wording, and layout. | Changes about what the AI says: its instructions or model in `worker/`, how the app handles its answers, or checking it on real photos. |

<details>
<summary>More detail: the Sample chip and cost records</summary>

Result and Check the report mark the stand-in's answers with a Sample chip. The tests never make real calls. A page that retries in a loop can spend the day's cap in minutes.

Every model call is recorded with what it cost. `bun run model-calls` saves the records to `model-calls.json` (not committed) and prints total spend, the most expensive operation, and the spend for each operation. Agents can search that file, for example with `jq`. The same records are at https://fixfinder.alexhagemeister.workers.dev/api/model-calls.

</details>

Mistakes the app's AI step makes during development go in the [AI failure log](docs/ai-failure-log.md).

## Run it locally

You need [Bun](https://bun.sh) 1.3 or later. You don't need an API key.

```sh
bun install          # install dependencies
bun run dev          # start the app at http://localhost:5173
bun run test         # run the tests once
bun run typecheck    # check the TypeScript, for the app and for the Worker
bun run build        # build the app into dist/
bun run dev:worker   # the app plus a Worker on this machine with its own local database
```

Use `bun run test`, not `bun test`: the second runs Bun's own test runner instead of Vitest.

`bun run dev` uses the live demo data, so what you add shows up for everyone. `bun run dev:worker` keeps your changes on your machine.

To check signed-in screens without Google, open http://localhost:5173/api/auth/test-session in the app's tab while `dev:worker` runs. It signs you in as the seeded user Sam, and `?user=seed-maya&redirect=/reports` picks another seeded user and where to land. It works only on localhost under `dev:worker`; the live app and previews answer 404.

<details>
<summary>More detail: how <code>dev:worker</code> works, and API keys</summary>

`bun run dev:worker` runs the Worker (`wrangler dev`, port 8787) and Vite together against a local D1 database, so your changes stay on your machine. Vite sends `/api/data/...` and `/api/auth/...` to that Worker, and the AI routes still go to the live Worker. The local database starts empty: apply the migrations and seed it first (see [Seeding and resetting the demo data](#seeding-and-resetting-the-demo-data)). The first run writes `.dev.vars` (not committed) with a random `BETTER_AUTH_SECRET` and placeholder Google values; leave the file alone once it exists. Google sign-in needs the real client ID and secret in it, and works at http://localhost:5173 only.

You don't need an API key. `bun run dev` sends the app's `/api/...` requests to the live Worker, which holds the key and records each call (see [Where the AI runs](#where-the-ai-runs)). Real AI calls from your machine still spend the team's budget.

</details>
