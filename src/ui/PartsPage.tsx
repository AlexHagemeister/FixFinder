import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  ActionButton, BackButton, BigMark, BodyText, CheckBadge, BrandRow, Button, ButtonPair, Carousel, Checkbox, Chip, Display, Dock,
  ExternalLink, Feed, FeedCard, Field, Group, GroupRow, Highlight, HistoryTimeline, Icon, ICON_NAMES, Label, Notice, NumberedSteps,
  PhotoOverlayButton, Quote, Count, DrawnCheck, JoinedChip, Swap, ReportCard, ReportPhoto, ReportRow, ReportStatus, Row, Rows, Screen, SeeAllCard, EmptyState, SectionHead, SectionTitle,
  Sheet, Small, StepList, SummaryRow, TextArea, TextInput, Title, TitleHead, ToastProvider, TopBar, useMorph, useSounds, useToast, Value,
  playCue, type Cue,
} from "./index.ts";
import { flipHiddenSwitch } from "./haptic.ts";
import pothole from "./parts/pothole.webp";
import streetSign from "./parts/street-sign.webp";
import streetSignFixed from "./parts/street-sign-fixed.webp";

// The parts page (/parts): every part of the design system, drawn by the real components, each with its rule.
// It is for the team and its agents, not for users. A new part gets a Part here in the same PR that adds it.

function Part({ name, rule, children }: { name: string; rule: ReactNode; children: ReactNode }) {
  return (
    <section className="ui-part" aria-label={name}>
      <SectionTitle>{name}</SectionTitle>
      <div className="ui-part-rule"><Small>{rule}</Small></div>
      {children}
    </section>
  );
}

/**
 * The haptic smoke test (issue #139): whether Safari still ticks when script flips the hidden switch inside a tap,
 * straight from the click (1) or from an effect after the click's state change, the way the cues play (2). (3) is a
 * real switch tapped directly, as the control.
 */
function HapticTest() {
  const [run, setRun] = useState(0);
  useEffect(() => {
    if (run > 0) flipHiddenSwitch();
  }, [run]);
  return (
    <div className="ui-part-row">
      <Button variant="outline" onClick={() => flipHiddenSwitch()}>1 From the click</Button>
      <Button variant="outline" onClick={() => setRun((n) => n + 1)}>2 From an effect</Button>
      <label className="ui-part-row">{/* React has no type for the switch attribute yet, so it is set on the element. */}<input type="checkbox" ref={(input) => input?.setAttribute("switch", "")} /> 3 Real switch</label>
    </div>
  );
}

/** The photo-grow demo: one photo, shown as a card or edge to edge, with the same useMorph ref in both. */
function MorphDemo({ wide }: { wide: boolean }) {
  const ref = useMorph(pothole);
  return wide ? (
    <div className="ui-part-bleed">
      <ReportPhoto ref={ref} src={pothole} />
    </div>
  ) : (
    <ReportPhoto ref={ref} src={pothole} />
  );
}

const SWATCHES = [
  ["accent", "Accent", "Things you can tap"],
  ["notice", "Notice", "Needs your attention"],
  ["success", "Success", "Worked, or resolved"],
  ["sample", "Sample", "The stand-in's answer"],
  ["bg", "Background", "The page"],
  ["surface", "Surface", "Cards, inputs, tab bar"],
  ["edge", "Edge", "Card edges, can be faint"],
  ["edge-strong", "Edge strong", "Button edges, 4:1 on the page"],
] as const;

const DRAFT = "Hello, I'd like to report a pothole at 2160 Shattuck Avenue, Berkeley. I noticed it today and attached a photo. Could you please take a look? Thank you.";

export function PartsPage() {
  return <ToastProvider><Parts /></ToastProvider>;
}

function Parts() {
  const [joined, setJoined] = useState(false);
  const [stillThere, setStillThere] = useState<boolean | null>(null);
  const [text, setText] = useState(DRAFT);
  const [sheetOpen, setSheetOpen] = useState(false);
  const say = useToast();
  const closeSheet = useCallback(() => setSheetOpen(false), []);
  // The late-content demo: each run starts without its content and gets it a moment later.
  const [lateRun, setLateRun] = useState(0);
  const [lateLoaded, setLateLoaded] = useState(true);
  const [located, setLocated] = useState(false);
  const [photoWide, setPhotoWide] = useState(false);
  const replayLate = () => {
    setLateLoaded(false);
    setLateRun((run) => run + 1);
  };
  // The joined demo: on a page (the chip in the title row, Leave quieter) and in a feed card (Join turns into Joined).
  const [members, setMembers] = useState(4);
  const [inIt, setInIt] = useState(false);
  const [moment, setMoment] = useState<"joined" | "left" | null>(null);
  const [cardJoined, setCardJoined] = useState(false);
  const [cardFresh, setCardFresh] = useState(false);
  const [kindRun, setKindRun] = useState(0);
  const [checkRun, setCheckRun] = useState(0);
  // The sparks and chime on their own, replayed by Again beside the chip.
  const [burst, setBurst] = useState(0);
  // The win demo: Sent's big check, the small check by a saved heading, a resolved update, and something added to a list.
  const [winRun, setWinRun] = useState(0);
  // The Sounds demo: the same setting as Settings' Sounds row, so turning it off here silences every cue.
  const [sounds, setSounds] = useSounds();
  useEffect(() => {
    if (lateLoaded) return;
    const timer = setTimeout(() => setLateLoaded(true), 900);
    return () => clearTimeout(timer);
  }, [lateLoaded]);

  return (
    <Screen
      label="Parts"
      footer={
        <Dock
          tabs={[
            { to: "/parts", label: "Home", icon: "home" },
            { to: "/reports", label: "My activity", icon: "list" },
            { to: "/settings", label: "Settings", icon: "sliders" },
          ]}
          onPhoto={() => say("Add a photo")}
        />
      }
    >
      <BrandRow end={<span className="ui-avatar"><Icon name="user" /></span>} />
      <div>
        <Display>FixFinder <Highlight>parts</Highlight></Display>
      </div>
      <BodyText>
        Every part of the design system, drawn by the real components in src/ui. Build screens from these. The rules for
        when to use each are under its name and in DESIGN-SYSTEM.md.
      </BodyText>

      <Part name="Color roles" rule="Each color has one job. Blue means you can tap it. Amber asks for attention. Green means something worked or got resolved. Grey marks the stand-in's answer. Everything else is greys.">
        <div className="ui-swatches">
          {SWATCHES.map(([key, name, role]) => (
            <div key={key} className="ui-swatch">
              <div className={`ui-swatch-color is-${key}`} />
              <span className="ui-swatch-name">{name}</span>
              <span className="ui-swatch-role">{role}</span>
            </div>
          ))}
        </div>
      </Part>

      <Part name="Type" rule="One Display per screen, at the top. Muted text is for details, never for what the user came to read.">
        <Display>See something <Highlight>broken?</Highlight></Display>
        <Title as="h2">Working on your report</Title>
        <SectionTitle>Near you</SectionTitle>
        <Value>2160 Shattuck Avenue, Berkeley</Value>
        <BodyText>Who fixes a problem depends on where it is.</BodyText>
        <Small>A few words is enough. FixFinder uses it to find who is responsible.</Small>
        <Label icon="pin">Location</Label>
      </Part>

      <Part name="Title head" rule="The top of a report-flow screen: the Title, a Sample chip beside it when the answer came from the stand-in, and the screen's one line under it.">
        <TitleHead title="Sent to Berkeley Public Works" chip={<Chip tone="sample">Sample</Chip>}>
          <BodyText>It went by email, from your own address.</BodyText>
        </TitleHead>
      </Part>

      <Part name="Primary button" rule="At most one per screen, at the bottom: the step forward. Greyed out until it can do something.">
        <Button>Done</Button>
        <Button disabled>Continue</Button>
        <Button iconAfter="arrow">Continue to the form</Button>
      </Part>

      <Part name="Text button" rule="The quieter choice, right under a primary button.">
        <Button icon="camera">Retake photo</Button>
        <Button variant="text">Describe it yourself</Button>
      </Part>

      <Part name="Outline button" rule="An action inside the page, next to what it acts on. Grey edge at 4:1; blue when it's on.">
        <div className="ui-part-row">
          <Button variant="outline" icon={joined ? "check" : "plus"} on={joined} onClick={() => setJoined(!joined)}>
            {joined ? "Joined" : "Join"}
          </Button>
        </div>
        <ButtonPair>
          <Button variant="outline" wide icon="x" on={stillThere === true} onClick={() => setStillThere(true)}>Still there</Button>
          <Button variant="outline" wide icon="check" on={stillThere === false} onClick={() => setStillThere(false)}>Resolved</Button>
        </ButtonPair>
        <ButtonPair>
          <Button variant="outline" wide>Cancel</Button>
          <Button variant="outline-accent" wide>Save</Button>
        </ButtonPair>
      </Part>

      <Part name="Back, actions, and links" rule="Back and Cancel sit top left. Edit and Change sit on the right of the field they change. Links to other sites end with the arrow-out icon.">
        <TopBar end={<Small>Step 2 of 3</Small>}>
          <BackButton />
        </TopBar>
        <div className="ui-part-row">
          <BackButton arrow={false}>Cancel</BackButton>
          <ActionButton icon="pencil">Edit</ActionButton>
          <ActionButton>Change</ActionButton>
          <ActionButton icon="copy">Copy</ActionButton>
        </div>
        <ExternalLink href="https://www.openstreetmap.org/copyright">Location names © OpenStreetMap contributors</ExternalLink>
      </Part>

      <Part name="Undo button" rule="Use the light button to reverse the change the user just made.">
        <Button variant="inverse">Undo</Button>
      </Part>

      <Part name="Button on a photo" rule="Only on top of a photo. Frosted glass with a white edge, so it shows on any photo.">
        <div className="ui-photo-demo">
          <img src={pothole} alt="A pothole" />
          <PhotoOverlayButton>Retake photo</PhotoOverlayButton>
        </div>
      </Part>

      <Part name="Photo button and tab bar" rule="At the bottom of this page. The tab bar shows only on Home, My activity, and Settings. One tap on the camera opens the phone’s own photo menu, with no menu of ours in front of it.">
        <Small>Try the camera button below.</Small>
      </Part>

      <Part name="Text input" rule="Label above, hint below. The edge turns blue while you type. The big size is for editing a headline in place.">
        <TextInput id="parts-describe" label="What is wrong?" placeholder="Like: Overflowing trash can" hint="A few words is enough. FixFinder uses it to find who is responsible." />
        <TextInput id="parts-big" big defaultValue="Pothole" aria-label="Description" />
      </Part>

      <Part name="Long text input" rule="For the report text. Say who wrote it beside the label (Drafted by FixFinder); the Your edit chip replaces that once the user changes it. It grows with its text.">
        <Field first label="Report text" chip={text === DRAFT ? null : <Chip tone="yours" icon="pencil">Your edit</Chip>} action={text === DRAFT ? <Small>Drafted by FixFinder</Small> : null}>
          <TextArea value={text} onChange={(event) => setText(event.target.value)} aria-label="Report text" />
        </Field>
      </Part>

      <Part name="Checkbox" rule="The whole label is tappable. Use it for an optional on/off choice in a form.">
        <Checkbox label="Mark as resolved" />
      </Part>

      <Part name="Chips" rule="Small labels beside a field name. Sample: the stand-in's answer, not FixFinder's real one (bun run dev only). Your edit and Your pick: the user changed it, told apart by an outline, not a color.">
        <div className="ui-part-row">
          <Chip tone="sample">Sample</Chip>
          <Chip tone="yours" icon="pencil">Your edit</Chip>
          <Chip tone="yours" icon="pin">Your pick</Chip>
          <Chip tone="ok" icon="check">Resolved</Chip>
        </div>
      </Part>

      <Part name="Tappable chip" rule="A chip with onClick is a button that opens a sheet about its state, like Joined opening Leave. The blue chevron says it opens; its tap target is 40 px tall.">
        <div className="ui-part-row">
          <Chip tone="ok" icon="check" onClick={() => {}}>Joined</Chip>
        </div>
      </Part>

      <Part name="Notice" rule="When something went wrong or needs the user. Says what happened and what to do next. Amber, never red.">
        <Notice alert={false}>FixFinder couldn't tell what the problem is from this photo.</Notice>
      </Part>

      <Part name="Big mark" rule="At the top of a screen that stops the flow, amber with an icon. The one screen where things went well that gets one is Sent: green, with a check (tone ok), in the Title head's mark.">
        <div className="ui-part-row">
          <BigMark icon="pinOff" />
          <BigMark tone="ok" />
        </div>
      </Part>

      <Part name="Check badge" rule="The small green check in a disc: a problem marked Resolved, a report saved. Smaller on a card. With fresh, right after the user made it so, it pops in while its check draws on (see Sent and Resolved).">
        <div className="ui-part-row">
          <CheckBadge label="Reported resolved" />
          <CheckBadge size={10} strokeWidth={2} label="Reported resolved" />
        </div>
      </Part>

      <Part name="Field" rule="One fact FixFinder found. Label with icon, chip after the label, action on the right, then the value.">
        <div>
          <Field first label="Location" icon="pin" chip={<Chip tone="yours" icon="pin">Your pick</Chip>} action={<ActionButton>Change</ActionButton>}>
            <Value>Shattuck Ave &amp; Center St, Berkeley</Value>
          </Field>
          <Field label="Responsible party" icon="building" chip={<Chip tone="sample">Sample</Chip>}>
            <Value>Berkeley Public Works</Value>
            <ExternalLink href="https://berkeleyca.gov">Source: City of Berkeley Street Repair</ExternalLink>
          </Field>
        </div>
      </Part>

      <Part name="Rows" rule="Lists sit on the page, split by thin lines, with their action on the right. A row that opens its own page takes onOpen: its title gets a chevron, and it can take a photo at its left.">
        <Rows>
          <Row title="Pothole" photo={pothole} meta="Shattuck Ave & Rose St · 4 joined · 2 days ago" onOpen={() => say("Opens the pothole's page")} action={<Button variant="outline" icon="plus">Join</Button>} />
          <Row title="Graffiti" meta="Milvia St & Allston Way · reported 3 weeks ago">
            <div className="ui-hint">
              <ButtonPair>
                <Button variant="outline" wide icon="x">Still there</Button>
                <Button variant="outline" wide icon="check">Resolved</Button>
              </ButtonPair>
            </div>
          </Row>
        </Rows>
      </Part>

      <Part name="Summary row" rule="One report summed up, photo beside what and where (Sent). It doesn't open, so it sits in Rows with no chevron. A note under a section heading sits right under it.">
        <div>
          <SectionHead title="Added to My activity" />
          <Small>Saved reports show on the problem&apos;s page, where anyone can see them.</Small>
          <Rows>
            <SummaryRow photo={pothole} alt="Your photo" title="Pothole" meta="2160 Shattuck Avenue, Berkeley" />
          </Rows>
        </div>
      </Part>

      <Part name="Group" rule="Rows that each open something, in one card: icon tile, name, current value, chevron.">
        <Group label="Settings">
          <GroupRow icon="mail" title="Reports are sent from" value="Your email" />
          <GroupRow icon="pin" title="Location" value="Asked when you report" />
          <GroupRow icon="contrast" title="Appearance" value="Matches your phone" />
        </Group>
      </Part>

      <Part name="Report card" rule="One report on its own (Home). A card is something that opens: it gets an edge and a chevron. Under the photo, its Report status, the same as on the report's own page.">
        <Carousel label="Your latest reports">
          <ReportCard title="Pothole" place="2160 Shattuck Ave" photo={pothole} sent="Sent to Berkeley Public Works" sentOn="Nov 12" update={{ text: "Still fills with water after rain.", byline: "Nov 16" }} />
          <ReportCard title="Broken streetlight" place="Telegraph Ave & Dwight Way" sent="Sent to Berkeley Public Works" sentOn="Nov 12" />
          <ReportCard title="Pothole" place="Shattuck Ave & Rose St" photo={pothole} sent="Sent to Berkeley Public Works" sentOn="Nov 20" update={{ text: "The pothole has been filled.", byline: "Sam P. · Nov 26", resolved: true }} />
          <SeeAllCard to="/reports">See all your reports</SeeAllCard>
        </Carousel>
      </Part>

      <Part name="Empty state" rule="What a section shows when it has nothing yet (Home's Your latest reports, signed in with no reports): a grey icon, a short title, and the next step. Signed out, the next step is Sign in with Google, never sample content. No edge or chevron, since it doesn't open.">
        <EmptyState icon="camera" title="No reports yet">Tap the camera to report something broken.</EmptyState>
      </Part>

      <Part name="Report photo" rule="The photo, large, at the top of its own page (Report detail, a rabble, campaign, or problem). Shows how many photos a rabble holds; with no photo, an empty box with an icon stands in. Once someone reported it resolved with a photo, the two sit side by side, square, labeled Before and After on the photos.">
        <ReportPhoto src={pothole} photos={7} />
        <ReportPhoto icon="pin" word="Civic Center Park" />
        <ReportPhoto src={streetSign} after={streetSignFixed} />
      </Part>

      <Part name="Photo that grows" rule="When the same photo moves to a new layout, it grows or shrinks from where it was instead of cutting (Working on your report into its answer). Give both layouts' boxes the ref from useMorph with the photo's address as the key; a different photo cuts.">
        <Button variant="outline" onClick={() => setPhotoWide((wide) => !wide)}>{photoWide ? "Back to the card" : "Grow it to full width"}</Button>
        <MorphDemo wide={photoWide} />
      </Part>

      <Part name="Report row" rule="A report in a list, in a Group. Three lines only: what, where, and one line of its Report status: Sent and the date, or Reported resolved (green) and the date of that update.">
        <Group label="Reports">
          <ReportRow title="Pothole" place="2160 Shattuck Avenue, Berkeley" photo={pothole} date="Nov 14" />
          <ReportRow title="Fallen street sign" place="Hearst Ave & Oxford St" photo={streetSign} resolved date="Nov 6" />
        </Group>
      </Part>

      <Part name="Feed card" rule="A problem, rabble, or campaign in a feed (Near you, My activity). The top opens its page; the bottom row holds how many are in it and one action. Its kind is a grey chip; a green Resolved chip joins it while the newest problem update marks it Resolved (Near you and My activity alike). At the top of its own page it loses its edge and chevron.">
        <Feed label="Feed card examples">
          <FeedCard kind="Rabble" title="Deep pothole in the bike lane" place="Shattuck & Center · 0.1 mi" thumb={pothole} photos={5} count="12 joined" end={<Button variant="outline">Join the rabble</Button>} />
          <FeedCard kind="Rabble" yours title="Streetlight out" place="Telegraph & Dwight" thumb="Streetlight" photos={7} count="7 joined" />
          <FeedCard kind="Problem" yours reportedResolved title="Fallen street sign" place="Hearst Ave & Oxford St" thumb={streetSign} count="1 report" countIcon="list" />
          <FeedCard kind="Campaign" title="Public restrooms open" place="Civic Center Park" thumb="pin" count="34 joined" end={<Chip tone="ok" icon="check">Joined</Chip>} />
          <FeedCard kind="Problem" reportedResolved title="Bus shelter glass smashed" place="University & Milvia · 0.3 mi" thumb="Bus shelter" count="1 report" countIcon="list" end={<Button variant="outline">Start a rabble</Button>} />
        </Feed>
      </Part>

      <Part name="Report status" rule="Only what FixFinder knows: where the report was sent and when, then the latest problem update under it with its byline. No steps: responsible parties don't reply, so nothing here claims the city's progress. A Resolved update gets a green check and green text (Reported resolved). The page shows it full size, with Add update and a Problem updates link under it; Home's card uses compact, with the date on its own line.">
        <Label>No update yet</Label>
        <ReportStatus sent="Sent to Caltrans · Nov 30" />
        <Label>With the latest update</Label>
        <ReportStatus sent="Sent to Berkeley Public Works · Nov 12" update={{ text: "The streetlight is still out.", byline: <span>Nov 14</span> }} />
        <Label>Reported resolved</Label>
        <ReportStatus sent="Sent to Berkeley Public Works · Oct 28" update={{ text: "The street sign is back on its post.", byline: "Nov 6", resolved: true }} />
        <Label>On a page, with Add update and the way to Problem updates</Label>
        <ReportStatus sent="Sent to Berkeley Public Works · Nov 12" action={<Button variant="outline">Add update</Button>} history={{ to: "/updates/telegraph-streetlight" }} />
        <Label>Compact, on a card</Label>
        <ReportStatus compact sent="Sent to Berkeley Public Works" sentOn="Nov 12" update={{ text: "Still fills with water after rain.", byline: "Nov 16" }} />
      </Part>

      <Part name="History timeline" rule="Every report and problem update about a problem, dated, oldest first, with the first report at the top (Problem updates).">
        <HistoryTimeline entries={[
          { id: "sent", title: "Report filed", icon: "send", detail: "Sent to Berkeley Public Works · Nov 12" },
          { id: "update", title: "Update", icon: "message", detail: <>The streetlight is still out.<span className="ui-small">Nov 14</span></> },
        ]} />
      </Part>

      <Part name="Step list" rule="What FixFinder is doing, one row per step (the report flow's steps). Blue spinner on the current step; a done step shows what it found, and an action like Edit on its right when the user can correct it. A step that finishes while the list shows pops its check in and fills the line down to the next step; steps already done when it opens don't move.">
        <StepList
          steps={[
            { title: "Reading the photo", detail: "Pothole", status: "done", action: <ActionButton>Edit</ActionButton> },
            located
              ? { title: "Pinning down the location", detail: "2160 Shattuck Ave", status: "done" }
              : { title: "Pinning down the location", detail: "Getting your location", status: "current" },
            located
              ? { title: "Finding who is responsible", detail: "Checking who maintains this location", status: "current" }
              : { title: "Finding who is responsible", detail: "Waiting", status: "waiting" },
          ]}
        />
        <Button variant="outline" onClick={() => setLocated((done) => !done)}>
          {located ? "Reset the step" : "Finish the location step"}
        </Button>
        <StepList label="A step that failed" steps={[{ title: "Reading the photo", detail: "Couldn't tell what the problem is", status: "failed" }]} />
      </Part>

      <Part name="Numbered steps" rule="What to do somewhere FixFinder can't reach. One action per step.">
        <NumberedSteps steps={["Tap Open the form. Your report text is copied.", "Paste it where the form asks what's wrong. Add your photo if it asks for one.", "Submit the form, then come back here."]} />
      </Part>

      <Part name="Quote" rule="Text the user wrote or sent, shown back to them. A grey bar, no box.">
        <Quote>{DRAFT}</Quote>
      </Part>

      <Part name="Sheet and toast" rule="A sheet asks one question FixFinder can't answer itself, or shows steps the user takes outside FixFinder (the Home Screen steps); one tap closes it. A toast confirms something that happened out of sight, then goes away. Both leave the way they came: the sheet slides back down as its backdrop fades, and the toast fades out (usePresence).">
        <ButtonPair>
          <Button variant="outline" wide onClick={() => setSheetOpen(true)}>Show the sheet</Button>
          <Button variant="outline" wide onClick={() => say("Report text copied")}>Show a toast</Button>
        </ButtonPair>
      </Part>

      <Part name="Toast with an action" rule="One light Undo button at the toast's end, for taking back the change it confirms (You left the rabble). It stays up 6 s instead of 3, waits while the pointer is over it or focus is inside it, and tapping the button runs it and closes the toast. Pass the action to useToast's say; a toast without one is unchanged.">
        <Button variant="outline" onClick={() => say("You left the rabble", { label: "Undo", onClick: () => say("You’re back in the rabble") })}>Show a toast with Undo</Button>
      </Part>

      <Part name="Pressed state" rule="Press and hold any of these. Every tappable part answers the finger: it shrinks a little and fills or dims. Under Reduce Motion only the fill or dim stays. A part that doesn't open never presses.">
        <div className="ui-part-row">
          <Button variant="outline" icon="plus">Join</Button>
          <Chip tone="ok" icon="check" onClick={() => say("Opens Leave")}>Joined</Chip>
          <ActionButton icon="pencil">Edit</ActionButton>
        </div>
        <Group>
          <GroupRow icon="users" title="A row that opens" value="Fills while pressed" onClick={() => say("Opens its page")} />
          <GroupRow icon="clock" title="A row that doesn't" value="Never presses" />
        </Group>
        <Feed label="Pressed feed card">
          <FeedCard kind="Rabble" title="Pothole in the bike lane" place="Shattuck & Rose" thumb={pothole} count="5 joined" onOpen={() => say("Opens the rabble")} />
        </Feed>
      </Part>

      <Part name="Content that arrives late" rule="When part of a page arrives after the page opened (a rabble's reports, where its report was sent), its space is held and it fades in where it lands, so nothing is pushed down. No 0 that then changes (useAppear).">
        <Button variant="outline" icon="retry" onClick={replayLate}>Load it again</Button>
        <ReportStatus key={lateRun} pending={!lateLoaded} sent={lateLoaded ? "Sent to Berkeley Public Works · Nov 29" : undefined}
          update={lateLoaded ? { text: "Someone put a cone beside the pothole.", byline: "Dec 1" } : undefined} />
      </Part>

      <Part name="Joined" rule="The one moment for joining a rabble or campaign or starting one: the count ticks up, the Joined chip pops in while its check draws on in green, a few green and grey sparks burst out of it, and the join cue strums up a major chord (JoinedChip, Count, DrawnCheck). Under Reduce Motion there are no sparks, and the sound still plays. Leaving is quieter: the count ticks down, the chip fades out after the sheet's exit, a toast confirms, and the soft fail cue steps down. Something turning into something else changes in place (Swap). Each plays only when the user just made the change.">
        <div className="ui-title-row">
          <Chip tone="kind">Campaign</Chip>
          <JoinedChip joined={inIt} fresh={moment === "joined"} onSettled={() => setMoment((now) => now === "joined" ? null : now)}
            onLeave={() => {
              setMoment("left");
              setInIt(false);
              setMembers((n) => n - 1);
              playCue("fail");
              say("You left the campaign");
            }} />
        </div>
        <div className="ui-title-row">
          <JoinedChip key={burst} fresh={burst > 0} />
          <Button variant="outline" icon="retry" onClick={() => setBurst((run) => run + 1)}>Again</Button>
        </div>
        <Small>Civic Center Park · <Count value={members} play={moment !== null} afterSheet={moment === "left"} /> joined</Small>
        {!inIt && <Button variant="outline" icon="plus" onClick={() => {
          setMoment("joined");
          setInIt(true);
          setMembers((n) => n + 1);
        }}>Join campaign</Button>}
        <Feed label="Joined demo">
          <FeedCard kind="Campaign" title="Public restrooms in Civic Center Park" place="Civic Center Park" thumb="pin"
            count={<><Count value={cardJoined ? 13 : 12} play={cardFresh} /> joined</>}
            end={<Swap id={cardJoined ? "joined" : "join"} play={cardFresh} enter={false} align="end">
              {cardJoined
                ? <JoinedChip fresh={cardFresh} onSettled={() => setCardFresh(false)} />
                : <Button variant="outline" onClick={() => {
                  setCardFresh(true);
                  setCardJoined(true);
                }}>Join campaign</Button>}
            </Swap>} />
        </Feed>
        <div className="ui-part-row">
          <Swap key={kindRun} id="Rabble" from={kindRun > 0 ? <Chip tone="kind">Problem</Chip> : undefined} play={kindRun > 0}>
            <Chip tone="kind">Rabble</Chip>
          </Swap>
          <span className="ui-part-check"><DrawnCheck key={checkRun} size={30} /></span>
        </div>
        <ButtonPair>
          <Button variant="outline" wide onClick={() => setKindRun((run) => run + 1)}>Start a rabble</Button>
          <Button variant="outline" wide icon="retry" onClick={() => {
            setCheckRun((run) => run + 1);
            setCardJoined(false);
          }}>Again</Button>
        </ButtonPair>
      </Part>

      <Part name="Sent and Resolved" rule="The two big wins play the same beat as Joined. Sent, the app's biggest moment, opens with the big green check drawing itself on while what's under it rises in, a bigger burst of sparks flies out of it (Sparks size mark), and the sent cue plays. The small green check (CheckBadge) does the same, smaller: by Added to My activity when the save lands, and on an update marked Resolved. Something the user just added rises into its list (ui-rise): their report on Home, a problem update, a comment. After a sheet it waits out the sheet's exit (is-after-sheet). Each plays only when the user just made the change.">
        {/* Its own box, so only what follows the big mark inside the demo rises in, not Play it. */}
        <div key={winRun}>
          <TitleHead mark={<BigMark tone="ok" fresh={winRun > 0} />} title="Sent to Berkeley Public Works">
            <BodyText>It went by email, from your own address.</BodyText>
          </TitleHead>
          <SectionHead mark={<CheckBadge fresh={winRun > 0} />} title="Added to My activity" />
          <ReportStatus sent="Sent to Berkeley Public Works · Nov 12" update={{ text: "Resolved", byline: "Dec 5", resolved: true }} fresh={winRun > 0} />
          <Rows>
            <Row className={winRun > 0 ? "ui-rise" : undefined} title="You" meta="Dec 5"><p className="post-text">Count me in.</p></Row>
          </Rows>
        </div>
        <Button variant="outline" icon="retry" onClick={() => setWinRun((run) => run + 1)}>Play it</Button>
      </Part>

      <Part name="Sounds" rule="Every sound is one of four cues from one shared part (playCue in chime.ts), in one soft-bell voice. join: getting into a rabble or campaign, a strum up a major chord. found: the responsible party found on Result, the strum's first two notes. sent: Sent's big check, the strum plus one note on top, the fullest. fail: leaving, or something that didn't work, two notes stepping down, further apart and quieter. Each plays only when the user just made it happen. Settings' Sounds row (GroupRow with toggle, the whole row is the switch) turns them all off, kept on this device; turning it on plays found.">
        <Group label="Sounds demo">
          <GroupRow icon="sound" title="Sounds" value="A soft chime when something works or doesn’t"
            toggle={{ on: sounds, onChange: (on) => {
              setSounds(on);
              if (on) playCue("found");
            } }} />
        </Group>
        <div className="ui-part-row">
          {(["join", "found", "sent", "fail"] as Cue[]).map((cue) => (
            <Button key={cue} variant="outline" icon="sound" onClick={() => playCue(cue)}>{cue}</Button>
          ))}
        </div>
      </Part>

      <Part name="Haptic test" rule="A smoke test, not a part: on iPhone, does each of these tick? 1 flips the hidden switch from the click, 2 from an effect after the click (how the cues play), 3 is a real switch tapped directly. It goes once the result is in (issue #139).">
        <HapticTest />
      </Part>

      <Part name="Icons" rule="Line icons in the text color. Use these names with <Icon name=...>; add a new one to Icon.tsx.">
        <div className="ui-icon-grid">
          {ICON_NAMES.map((name) => (
            <span key={name} className="ui-icon-cell"><Icon name={name} />{name}</span>
          ))}
        </div>
      </Part>

      <Sheet
        open={sheetOpen}
        onClose={closeSheet}
        title="Did you send the email?"
        actions={
          <>
            <Button onClick={closeSheet}>Yes, I sent it</Button>
            <Button variant="text" onClick={closeSheet}>Not yet</Button>
          </>
        }
      >
        <Small>FixFinder can't see your mail app, so it asks.</Small>
      </Sheet>
    </Screen>
  );
}
