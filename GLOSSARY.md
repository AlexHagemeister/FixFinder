# FixFinder glossary

The words the team and its agents use for things in FixFinder. One word per idea: when a term lists words to avoid, use the term instead, in conversation, in issues, in code, and on screen. Course design terms (affordance, gulf of evaluation, Nielsen's heuristics) live in [DESIGN-VOCABULARY.md](DESIGN-VOCABULARY.md), not here.

A term is added when the team settles on a word, not before, and only when it names something essential that could get mixed up with something else. When a screen, flow, or UI element gets such a name, it goes under a **Screens and flows** heading with the same rules. Wording that only appears on screen, such as a step title, notice, or button label, is copy and does not go here.

## The problem and the report

**Problem**:
Something broken or wrong that a user wants fixed, like a pothole or a smashed bus shelter.
_Avoid_: issue (that means a GitHub issue), hazard, incident

**Photo**:
The picture of a problem that the user takes, or chooses from the photos already on their phone. It is the starting point of every report.
_Avoid_: image, picture, snapshot

**Description**:
A short phrase saying what the problem is, like "Pothole" or "Window smashed on bus stop." FixFinder suggests it from the photo, and the user can edit it. FixFinder uses it, with the photo and the location, to find the responsible party.
_Avoid_: category, classification, label, type

**Location**:
Where the problem is, said the way a person would describe it (a street address, an intersection, a landmark). When the phone's reading is rough, it says "Near" and names only the street.
_Avoid_: place, spot, coordinates, GPS

**Location detail**:
The fuller record of where the problem is, for FixFinder's lookup and never shown as it is: the exact position from the phone, how accurate it is, the address parts, and any landmarks there. The location is the phrase the user sees, and the location detail is what the lookup works from.
_Avoid_: location data, geocode, coordinates

In code, `ReverseGeocode` names Nominatim's own answer for a position, which the location detail is built from. It is not another word for the location detail.

**Report**:
The message about one problem that goes to the responsible party. FixFinder drafts it, the user checks it, and only the user submits it.
_Avoid_: ticket, complaint, request, submission

**Report text**:
The body of the report, saying what the problem is and where. For a report that goes out by email or an online portal, FixFinder's report drafter writes it; for other reporting channels, or when the drafter can't write one, it is a short sentence naming the problem and the location. The user can edit it before submitting, and their own text is never replaced by a draft.
_Avoid_: description, message, body

## Who fixes it

**Responsible party**:
Whoever owns fixing a given problem at a given location: a public agency, a landlord, or a business. Finding it is FixFinder's central job.
_Avoid_: owner, handler, authority

**Agency**:
A public organization that is a responsible party, called by its public name (Berkeley Public Works, AC Transit, Caltrans).
_Avoid_: department, office, city

**Reporting channel**:
How a responsible party takes reports: an email address, an online portal, a phone number, or an API.
_Avoid_: method, contact, intake

**Routing table**:
The table in `src/routing/` that says, for each kind of problem in each context, which responsible party FixFinder routes the report to and which of its reporting channels it uses, each with a source. The channel comes from the channel rule written there. See [docs/berkeley-test-cases.md](docs/berkeley-test-cases.md).
_Avoid_: directory, agency list, contact sheet

**Source**:
Where FixFinder's answer about the responsible party came from, shown to the user so they can check it.
_Avoid_: citation, reference, evidence

## After the report

**Case**:
A responsible party's own record of a report once it has been received, often with a case number and a status.
_Avoid_: ticket, request, issue

**Report status**:
What FixFinder knows about a report, in two states: sent, shown as where it went and the date ("Sent to Berkeley Public Works · Nov 26"), and Reported resolved, active only while the newest problem update is marked Resolved. Responsible parties don't reply, so FixFinder can't follow the city's case and shows no steps; under the sent line it shows the latest problem update, if there is one. A report's card and its own page show the same Report status. FixFinder never says a report was received.
_Avoid_: hearing back, follow-up, received, in progress

**Problem update**:
A dated account of what someone saw about a problem. It can say the problem is still there, say it is Resolved, or describe what changed. Resolved is the one word for a problem that is taken care of, whether it was repaired or hauled away.
_Avoid_: fixed, gone

In code, the stored kind of a Resolved update is `"fixed"`, kept so updates saved before the word changed still count. It lives only in `RESOLVED` in `src/data/types.ts`; it is not another word for Resolved.

**Settled**:
A problem or rabble whose newest problem update says it is Resolved, so there is nothing left to check on or do. Any later update of another kind unsettles it. Near you drops a settled problem 7 days after it settled, Is this still there? never asks about one, neither Near you nor the problem's page offers Start a rabble on one, and neither Near you nor the rabble's page offers Join the rabble on one (a member keeps the Joined chip and can still leave). Used in code and conversation, not on screen.

## Screens and flows

**Problem updates**:
The timeline opened by the Problem updates link under Report status on a Problem, Rabble, or Report detail page. It shows the original submission first, then reports and updates in date order. The same problem keeps its history when a rabble forms around it.

**Near you**:
The feed on Home for nearby problems, rabbles, and campaigns. A problem can become a rabble. A rabble or campaign can be joined from its feed card or detail page. A line under its heading says what it is near (roughly where the user is, in the location's rough wording), or that it shows newest first because location is off, with a way to turn location on. Opening Home never asks for location. Signed in, it leaves out the user's own problems, which show in Your latest reports, and keeps the rabbles and campaigns they're part of.

**Start a campaign**:
The flow opened from the Start a campaign row near the top of Home, under Your latest reports and above Near you, for naming what people want at a location and adding an optional photo. The person who starts it is its first member.

**Start a rabble**:
The action on someone else's problem that brings the original reporter and the user into a rabble. It offers the same optional report prompt as Join the rabble.

**Joined chip**:
The green chip with a check that says the user is in a rabble or campaign, beside its kind on its page and in place of the join button on its feed card. On the page, tapping it opens Leave. Joining or starting plays it in: it pops in while its check draws on, a few sparks burst out of it with a soft chime, and the count ticks up. Leaving fades it out, with a soft chime that steps down. Undo in the "You left" toast brings it back quietly, with no sparks or chime, even on a settled rabble.

**File your own report**:
The way into the report flow from a rabble. It starts with the rabble's description and location. The user chooses the rabble's photo or takes a new one, then checks and can edit the details before submitting.

**Home**:
The first screen and the first tab. Its headline asks "See something broken?", and the camera button below it starts a report.

**Camera button**:
The round button beside the tab bar, on Home, My activity, and Settings. One tap opens the phone's own photo menu, where the user takes a photo or chooses one (on a computer, the file picker). FixFinder shows no menu of its own first, since an iPhone always shows its menu and the same choices would come twice. Either photo goes through the same report flow, and the location is where the phone is now, not where a chosen photo was taken. It hides with the tab bar during the report flow.
_Avoid_: FAB

**Sign-in prompt**:
The sheet that asks the user to sign in with Google at the moment an action needs it: saving a report on Sent, joining a rabble or campaign, starting one, or adding a campaign comment. Not now closes it and changes nothing. After Google, the user lands where they were with the action done. Settings and My activity offer Sign in with Google too, but they aren't the sign-in prompt, since no action is waiting.
_Avoid_: login, login wall, auth modal

**Tab bar**:
The bar at the bottom of the main screens (Home, My activity, and Settings), with one tab for each and the camera button beside it. It marks the current tab, and it hides during the report flow, so a tap on a tab cannot drop a report in progress.
_Avoid_: nav bar, menu, bottom bar

**My activity**:
The tab and screen that lists the problems the signed-in user reported and the rabbles and campaigns they are in (joined or started, and not left), from the shared demo data. A card shows no status of its own; a report whose newest problem update is marked Resolved gets the Resolved chip. Signed out, it asks the user to sign in; signed in with nothing yet, it says "Nothing here yet". Home's Your latest reports holds reports only, so it keeps its name.
_Avoid_: My reports (it holds rabbles and campaigns too)

**Report detail**:
The page for one report the user sent, opened from Home's Your latest reports: its photo, its report status, the responsible party, and what the user sent. A report the shared demo data doesn't have, or any report while signed out, goes to My activity instead.

**Settings**:
FixFinder's own settings tab and screen: the account (Sign in with Google, or the account's name, Sign out, and Delete account), the Sounds row, the Add to Home Screen row, and the Privacy page. It has no rows that do nothing. The phone's settings are always "the Settings app" or "your phone's settings", never just "Settings".
_Avoid_: preferences, options

**Sounds**:
The on/off row in Settings for every sound FixFinder plays: the chimes when the user gets into a rabble or campaign, when FixFinder finds who is responsible, and when a report is sent, and the softer one that steps down when they leave or something didn't work. On by default, and kept on this device, so it works signed out and survives a reload. Off changes nothing else: sparks and other motion still follow Reduce Motion, and the haptic with each sound still plays on a phone that can vibrate (Android). Turning it on plays a short chime. The phone's own silent switch also silences them.

**Delete account**:
The row in Settings, under the account and shown only when signed in, that deletes the account and everything the user posted. It opens a sheet that names what goes (the account, saved reports with their photos, campaigns they started, campaign comments, and joins) and says it can't be undone; Cancel is the sheet's main button. Confirming deletes all of it or none of it, signs the user out, and opens Home. A rabble whose first report was theirs keeps going on the next report, and a problem left with no reports goes. Problem updates carry no author, so they stay. Not the same as Sign out, which keeps everything, or leaving a rabble or campaign, which removes one join.
_Avoid_: close account, remove account, delete my data

**Home Screen steps**:
The sheet with the steps for adding FixFinder to the phone's Home Screen, written for the browser it is open in: Safari on iPhone, Chrome on iPhone, and Chrome on Android each get their own, a page inside another app (or another browser on iPhone) is told how to open it in one that can add it, and any other phone browser gets general steps. Where Chrome offers its own install prompt, an Install button opens it in one tap, with the written steps below as the fallback. Home opens it by itself once per device, the first time FixFinder opens in a phone browser, and never when FixFinder runs from the phone's Home Screen, during the report flow, or over a notice or another sheet. Home is FixFinder's first screen; the Home Screen is the phone's.
_Avoid_: install prompt (that is Chrome's own), onboarding, Home steps

**Add to Home Screen row**:
The row in Settings that reopens the Home Screen steps. It is hidden when FixFinder runs from the phone's Home Screen. On a computer it opens nothing and says FixFinder is made for the phone.

**Parts page**:
The page at `/parts` that shows every part of the design system in `src/ui/`, each with its rule. It is for the team and its agents, not for users. See [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md).
_Avoid_: storybook, style guide, component gallery

**Try again**:
Result's main next step when FixFinder couldn't reach the photo reader. It reads the same photo again. When a lookup of the responsible party fails, Try again in that row looks it up again.
_Avoid_: retry, reload

**Describe it yourself**:
Result's quieter next step when reading the photo didn't work, and the screen it opens. The user types the description, and the report carries on with the same photo back on Result.
_Avoid_: manual entry, enter description

**Location needed**:
The screen FixFinder shows when the user denies location. It says FixFinder needs the location to find who is responsible and stops there, and offers Ask again, which carries on with the same photo. When the phone will likely not ask again, it lists the steps for turning location back on in the phone's settings.

**Result**:
The screen FixFinder shows right after the photo is taken, and the one it works on. While FixFinder works, it shows the photo, "Working on your report", and one step each for reading the photo, pinning down the location, and finding who is responsible, each with a mark for where it stands (waiting, running, done, or failed); the description shows under its step as soon as it is in, with Edit beside it. The lookup starts on its own once the description and location are in, with them as Result shows them. Once there is an answer, the photo fills the top and the Result details panel rises over its lower edge: the description as its headline, with Edit, then the location with its map preview and Change, then the responsible party with its source. If the lookup fails, the Responsible party field says so with a notice and Try again, or with a notice that FixFinder covers Berkeley only for now if the location is outside Berkeley. After the lookup, editing the description looks up the responsible party again; drafting waits for that, and if it fails, Result keeps the earlier answer with a notice and Try again. Picking a new location on Change location looks it up again from scratch, since the earlier answer was for another place. When reading the photo doesn't work, its step says so with a notice, and Result offers Retake photo or Try again, and Describe it yourself. Cancel goes back to Home until there is an answer; then the photo carries Retake photo, which opens the camera for a new report, and the bottom holds Draft the report, which opens Check the report, and Done for now, which goes back to Home. Tapping the photo opens the photo viewer.

**Check the report**:
The screen after Result where the user reviews who the report goes to (with its source and reporting channel), the photo, the description, the location, and the drafted report text, and edits the report text before submitting. While the report drafter is still writing, the report text field shows a "Writing the report" step in place of the box, and the button at the bottom is off; when the drafter couldn't write one, the short sentence shows with a line saying so. Its button at the bottom sends the report the way the reporting channel takes it: Submit by email opens the user's mail app, and Copy and open the form starts the portal handoff.

**Portal handoff**:
What Check the report does when the reporting channel is an online portal, since FixFinder can't fill in or submit another site's form. Copy and open the form copies the report text, with the location written in, and opens the responsible party's form in a new tab. The button is a real link to the form, so a phone doesn't block it as a pop-up. Numbered steps say what is left to do there, and a Copy button beside the report text copies it again. When the party's page needs something of its own before the form (a tap, a choice, a scroll past a menu), one step says so in the page's own words; the routing table holds it. Back in FixFinder, a sheet asks "Did you submit the form?": Yes opens Sent, and Not yet keeps the report text and the button.
_Avoid_: redirect, deep link, autofill

**Sent**:
The screen shown after the user confirms they sent the report by email or submitted it on the responsible party's online portal. It confirms who the report went to and how, and saves the report to My activity: signed in, it is already saved; signed out, Save to My activity opens the sign-in prompt. A report filed from a rabble also shows in the rabble's Reports. When FixFinder can't reach its data, Sent says the report went out but couldn't be saved.

**Sample chip**:
The small grey "Sample" chip beside an answer that came from the stand-in (`bun run dev` only), not from FixFinder's real AI step: the responsible party on Result, the report text's "Drafted by FixFinder" label on Check the report, and the "Sent to" heading on Sent. The description carries none, since "Here is what FixFinder found" already says whose it is. It is the only Sample chip: everything from the shared demo data is real data and carries none.
_Avoid_: placeholder result (the note it replaced)

**Your edit chip**:
The small chip beside the description on Result marked "Your edit" after the user edits FixFinder's suggestion, so the user can tell their own wording apart from FixFinder's guess.

**Photo reader**:
The AI step that reads the photo and suggests the description, or says it couldn't tell what the problem is. It runs in the Worker (`POST /api/describe-photo`). "Can't reach the photo reader" covers no connection, no answer in time, and the photo reader refusing a call to protect the budget.
_Avoid_: classifier, vision model, image AI

**Report drafter**:
The AI step that writes the report text from the photo and what FixFinder found: the description, the location's name, the responsible party, and whether it goes out by email or an online portal. It makes the user's case: what they saw, why a problem like it matters to the people who live with it, and a sincere ask to fix it, with at most one detail from the photo and nothing it would have to guess. It runs in the Worker (`POST /api/draft-report`) once the lookup answers, and only for reports that go out by email or an online portal. A draft that adds a placeholder, a sign-off, a claim that the photo is attached, or rewords the location is thrown out, and Check the report shows the short sentence instead.
_Avoid_: writer, generator, composer

**Stand-in**:
A part of FixFinder that answers with made-up but realistic output instead of doing the real work, so the team can build without spending the AI budget. `bun run dev` uses the stand-in photo reader, the stand-in lookup, and the stand-in report drafter, and the live app uses the real ones.
_Avoid_: mock (that means a test double), fake, dummy

**Test mode**:
While real report addresses are off (`USE_REAL_REPORT_ADDRESSES` in `src/flow/email-report.ts`), every report email goes to fixfinder-test@example.com instead of the responsible party. Check the report and Sent each say so in one line. An online portal has no test address to swap in, so in test mode the portal handoff still opens the real form, and its line tells testers to stop before the form's submit button. Test mode is about where a report goes; the stand-in and the Sample chip are about where an answer came from. Test mode is off as of #148: report emails go to the real address, and testers don't press Send. Set `USE_REAL_REPORT_ADDRESSES` to `false` to turn it back on.

**Change location**:
The location picker opened from Result. The user moves the map beneath a centered pin and taps Use this location to keep the selected location. Once the lookup has started, that looks up the responsible party again at the new location. Cancel keeps the previous location.

**Map preview**:
The small map on Result that shows the pin alongside the location, with OpenStreetMap's credit in its corner. Tapping the map preview opens Change location.

**Result details**:
The panel on Result's answer that rises over the photo's lower edge, with a grab handle on top and "Here is what FixFinder found". It holds the description, the location with its map preview, and the responsible party, and scrolls with the page.

**Photo viewer**:
The full-screen view of the user's photo, shown whole, that opens when the user taps the photo on Result. Close, or the back gesture, returns to Result.

**Notice**:
A short orange message that says why FixFinder stopped, like Home's message when FixFinder could not find the location, Result's message when it couldn't read the photo or look up who is responsible or the location is outside Berkeley, or Location needed's line when location is still off after Ask again.

**Report flow**:
The path one photo takes through the screens: Home, then Result, then Check the report, then Sent, or Location needed when the user denies location, or Describe it yourself when FixFinder couldn't read the photo. In code, `ReportFlow` holds the report in progress.

## Rabbles and campaigns

**Rabble**:
Everyone behind one problem: the people who reported it and the people who joined it. "Rabble" stays inside the app; anything a responsible party sees says "12 residents reported this." See #35.

**Campaign**:
A group of people behind something a place is missing, like public restrooms in a park. It involves no report. See #40.

**Campaign comment**:
A member’s entry in a campaign’s Comments section, where people discuss the goal, why they joined, and possible next steps.

**Feed card**:
How a problem, rabble, or campaign shows in a list (Near you and My activity): a thumbnail, its kind, what it is, where, how many people are in it, and one action or status. Tapping it opens its page.
