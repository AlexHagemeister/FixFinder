<div align="center">

<img src="docs/readme/slide-title.jpg" alt="FixFinder. Snap it. We'll find who fixes it. Team Octopod: Alan, Alex, Allena, Angy, Brian." width="100%">

**Photograph something broken in a public space. FixFinder finds who is responsible for fixing it and helps you report it.**

A CS 160 final project by Team 8, Octopod, at UC Berkeley, Fall 2026.

[**Open the app**](https://fixfinder.alexhagemeister.workers.dev) · [**Watch the video**](https://www.youtube.com/watch?v=A64xxVCyGRA) · [Presentation slides](docs/Team08_Presentation.pdf) · [How it's built](#how-its-built)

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

[Which AI steps there are](DEVELOPING.md#which-ai-steps-there-are) has the details, including the guards on each call and its daily spending cap.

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

The steps come from [Apple's iPhone guide](https://support.apple.com/guide/iphone/bookmark-a-website-iph42ab2f3a7/ios) and [Google's Chrome help](https://support.google.com/chrome/answer/9658361), read on 2026-12-05.

</details>

The app asks for your location when you take or choose a photo for a report, because it needs your location to find the agency responsible for the spot you photographed. Near you asks only when you tap Use my location, and opening Home never asks.

## How it's built

<img src="docs/readme/architecture.svg" alt="The phone sends the photo and location to the Worker on Cloudflare. The Worker sends every AI call to OpenRouter, uses Google for sign-in, and keeps two D1 databases: model calls with their tokens and cost, and the shared data." width="100%">

FixFinder is a web app written in TypeScript with React, built with Vite, and hosted on Cloudflare's free plan. A Cloudflare Worker runs the three AI steps through OpenRouter, records every model call with its cost, keeps the shared data in a D1 database, and handles Google sign-in.

We built FixFinder with help from AI coding agents. Shared files at the top of the repo kept everyone, people and agents, pointed the same way: [VISION.md](VISION.md) for what FixFinder is for, [GLOSSARY.md](GLOSSARY.md) for one word per thing, [DESIGN-VOCABULARY.md](DESIGN-VOCABULARY.md) for the course's design terms, and [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md) for one set of parts and rules. Work was tracked in [GitHub issues](https://github.com/AlexHagemeister/FixFinder/issues), and every change landed through a pull request.

[DEVELOPING.md](DEVELOPING.md) has how to run, test, and deploy it.

## Where the API key goes

FixFinder calls its AI models through OpenRouter. The key is never in the app's code. It is a secret on the Cloudflare Worker, and it is read in one place: [`worker/model-calls.ts`, line 37](worker/model-calls.ts#L37), where `createOpenRouter({ apiKey: env.OPENROUTER_API_KEY })` builds the client that every AI step uses.

To run FixFinder with your own key, deploy the Worker to your own Cloudflare account and set the secret:

```sh
bunx wrangler secret put OPENROUTER_API_KEY
```

[Keys and secrets](DEVELOPING.md#keys-and-secrets) has the full details, and [Where the AI runs](DEVELOPING.md#where-the-ai-runs) explains how every call is recorded with its cost.

## The team and the course

Octopod is Team 8:

- Allena Oglivie
- Alex Hagemeister
- Alan Li
- Brian Chu
- Angy He

FixFinder is the semester project for **CS 160: User Interface Design and Development** at UC Berkeley, taught by Eric Paulos in Fall 2026 ([course site](https://teaching.paulos.net/cs160_FL2026/)). The course asks each team to build a web app that uses AI.
