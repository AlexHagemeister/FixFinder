import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  ActionButton, BackButton, BigMark, BodyText, BrandRow, Button, ButtonPair, Carousel, Checkbox, Chip, Display, Dock,
  ExternalLink, Fact, Feed, FeedCard, FeedStatus, Field, Group, GroupRow, Highlight, HistoryTimeline, Icon, ICON_NAMES, Label, Notice, NumberedSteps,
  PhotoOverlayButton, Quote, ReportCard, ReportPhoto, ReportRow, ReportStatus, Row, Rows, Screen, SeeAllCard, EmptyState, SectionHead, SectionTitle,
  Sheet, Small, StatusTimeline, StepList, SummaryRow, TextArea, TextInput, Title, TitleHead, Toast, TopBar, Value,
} from "./index.ts";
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

const SWATCHES = [
  ["accent", "Accent", "Things you can tap"],
  ["notice", "Notice", "Needs your attention"],
  ["success", "Success", "Worked, or fixed"],
  ["sample", "Sample", "Not FixFinder's real answer"],
  ["bg", "Background", "The page"],
  ["surface", "Surface", "Cards, inputs, tab bar"],
  ["edge", "Edge", "Card edges, can be faint"],
  ["edge-strong", "Edge strong", "Button edges, 4:1 on the page"],
] as const;

const DRAFT = "Hello, I'd like to report a pothole at 2160 Shattuck Avenue, Berkeley. I noticed it today and attached a photo. Could you please take a look? Thank you.";

export function PartsPage() {
  const [joined, setJoined] = useState(false);
  const [stillThere, setStillThere] = useState<boolean | null>(null);
  const [text, setText] = useState(DRAFT);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const closeSheet = useCallback(() => setSheetOpen(false), []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 1800);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <Screen
      label="Parts"
      footer={
        <Dock
          tabs={[
            { to: "/parts", label: "Home", icon: "home" },
            { to: "/reports", label: "My reports", icon: "list" },
            { to: "/settings", label: "Settings", icon: "sliders" },
          ]}
          onTakePhoto={() => setToast("Take a photo")}
          onChoosePhoto={() => setToast("Choose a photo")}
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

      <Part name="Color roles" rule="Each color has one job. Blue means you can tap it. Amber asks for attention. Green means something worked or got fixed. Grey marks sample content. Everything else is greys.">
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

      <Part name="Title head" rule="The top of a report-flow screen: the Title, a Sample chip beside it when the content is sample, and the screen's one line under it.">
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
          <Button variant="outline" wide icon="check" on={stillThere === true} onClick={() => setStillThere(true)}>Still there</Button>
          <Button variant="outline" wide icon="x" on={stillThere === false} onClick={() => setStillThere(false)}>It is gone</Button>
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

      <Part name="Photo button and tab bar" rule="At the bottom of this page. The tab bar shows only on Home, My reports, and Settings. One tap on the camera opens both ways to start a report.">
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
        <Checkbox label="Mark as fixed" />
      </Part>

      <Part name="Chips" rule="Small labels beside a field name. Sample: not FixFinder's real answer. Your edit and Your pick: the user changed it, told apart by an outline, not a color.">
        <div className="ui-part-row">
          <Chip tone="sample">Sample</Chip>
          <Chip tone="yours" icon="pencil">Your edit</Chip>
          <Chip tone="yours" icon="pin">Your pick</Chip>
          <Chip tone="ok" icon="check">Resolved</Chip>
        </div>
      </Part>

      <Part name="Notice" rule="When something went wrong or needs the user. Says what happened and what to do next. Amber, never red.">
        <Notice alert={false}>FixFinder couldn't tell what the problem is from this photo.</Notice>
      </Part>

      <Part name="Big mark" rule="Only at the top of a screen that stops the flow. A screen where things went well doesn't need one.">
        <BigMark icon="pinOff" />
      </Part>

      <Part name="Fact" rule="A short fact with a large icon beside it, for a list of them (a summary's points), so it isn't a wall of text.">
        <Fact icon="alert" label="Why it matters">Two reports say walking home feels unsafe.</Fact>
        <Fact icon="clock" label="How long">First reported Nov 12. Newest report Nov 20.</Fact>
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
          <Row title="Pothole" photo={pothole} meta="Shattuck Ave & Rose St · 4 joined · 2 days ago" onOpen={() => setToast("Opens the pothole's page")} action={<Button variant="outline" icon="plus">Join</Button>} />
          <Row title="Graffiti" meta="Milvia St & Allston Way · reported 3 weeks ago">
            <div className="ui-hint">
              <ButtonPair>
                <Button variant="outline" wide icon="check">Still there</Button>
                <Button variant="outline" wide icon="x">It is gone</Button>
              </ButtonPair>
            </div>
          </Row>
        </Rows>
      </Part>

      <Part name="Summary row" rule="One report summed up, photo beside what and where (Sent). It doesn't open, so it sits in Rows with no chevron. A note under a section heading sits right under it.">
        <div>
          <SectionHead title="Will be saved to My reports" end={<Chip tone="sample">Sample</Chip>} />
          <Small>Saving isn&apos;t built yet.</Small>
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

      <Part name="Report card" rule="One report on its own (Home). A card is something that opens: it gets an edge and a chevron.">
        <Carousel label="Your latest reports">
          <ReportCard title="Pothole" place="2160 Shattuck Ave" photo={pothole} status="Submitted" updated line="Still fills with water after rain." />
          <ReportCard title="Broken streetlight" place="Telegraph Ave & Dwight Way" status="Submitted" line="Sent to Berkeley Public Works." />
          <ReportCard title="Pothole" place="Shattuck Ave & Rose St" photo={pothole} line="The pothole has been filled." update={{ byline: "Sam P. · Nov 26", fixed: true }} />
          <SeeAllCard to="/reports">See all your reports</SeeAllCard>
        </Carousel>
      </Part>

      <Part name="Empty state" rule="What a section shows when it has nothing yet (Home's Your latest reports, signed in with no reports): a grey icon, a short title, and the next step. No edge or chevron, since it doesn't open.">
        <EmptyState icon="camera" title="No reports yet">Tap the camera to report something broken.</EmptyState>
      </Part>

      <Part name="Report photo" rule="The photo, large, at the top of its own page (Report detail, a rabble, campaign, or problem). Shows how many photos a rabble holds; with no photo, an empty box with an icon stands in. Once someone reported it fixed with a photo, the two sit side by side, square, labeled Before and After on the photos.">
        <ReportPhoto src={pothole} photos={7} />
        <ReportPhoto icon="pin" word="Civic Center Park" />
        <ReportPhoto src={streetSign} after={streetSignFixed} />
      </Part>

      <Part name="Report row" rule="A report in a list (My reports). Three lines only: what, where, one status line. Rows sit in a Group under a status heading.">
        <div>
          <SectionHead title="Not fixed yet" end={1} />
          <Group label="Not fixed yet">
            <ReportRow title="Pothole" place="2160 Shattuck Avenue, Berkeley" photo={pothole} status="Submitted" date="Nov 14" />
          </Group>
        </div>
        <div>
          <SectionHead title="Fixed" end={1} />
          <Group label="Fixed">
            <ReportRow title="Missing street sign" place="Hearst Ave & Oxford St" status="Fixed" date="Nov 6" />
          </Group>
        </div>
      </Part>

      <Part name="Feed card" rule="A problem, rabble, or campaign in a feed (Near you, My reports). The top opens its page; the bottom row holds how many are in it and one action or status. Its kind is a grey chip. At the top of its own page it loses its edge and chevron.">
        <Feed label="Feed card examples">
          <FeedCard kind="Rabble" title="Deep pothole in the bike lane" place="Shattuck & Center · 0.1 mi" thumb={pothole} photos={5} count="12 joined" end={<Button variant="outline">Join the rabble</Button>} />
          <FeedCard kind="Rabble" yours title="Streetlight out" place="Telegraph & Dwight" thumb="Streetlight" photos={7} count="7 joined" end={<FeedStatus status="Submitted" />} />
          <FeedCard kind="Campaign" title="Public restrooms open" place="Civic Center Park" thumb="pin" count="34 joined" end={<Chip tone="ok" icon="check">Joined</Chip>} />
          <FeedCard kind="Problem" reportedFixed title="Bus shelter glass smashed" place="University & Milvia · 0.3 mi" thumb="Bus shelter" count="1 report" countIcon="list" end={<Button variant="outline">Start a rabble</Button>} />
        </Feed>
      </Part>

      <Part name="Report status" rule="Three steps joined by a line: Submitted, Latest update, and Reported fixed. Responsible parties don't reply, so every step after Submitted comes from people's problem updates. Done steps are white, the furthest one has a halo, the rest are dashed. Green only while the newest update reports it fixed. A line in words always sits under it.">
        <ReportStatus status="Submitted" line="Sent to Caltrans." />
        <ReportStatus status="Submitted" updated line="Still fills with water after rain." />
        <ReportStatus status="Fixed" updated line="The street sign is back on its post." />
      </Part>

      <Part name="Status timeline" rule="The report status top to bottom on its own page: when the report was sent, the latest problem update, and Reported fixed while the newest update says so. Show more opens the full timeline.">
        <StatusTimeline
          submitted="Sent to Berkeley Public Works · Nov 12"
          update={<><span className="ui-body-text ui-status-message">The streetlight is still out.</span><span className="ui-small">Maya R. · Nov 14</span></>}
          fixed={<><span className="ui-body-text ui-status-message">The light was on last night.</span><span className="ui-small">Daniel K. · Nov 20</span></>}
          more={{ to: "/updates/telegraph-streetlight" }}
        />
      </Part>

      <Part name="History timeline" rule="Show all reports and updates in date order, with the original submission at the top.">
        <HistoryTimeline entries={[
          { id: "sent", title: "Submitted", icon: "send", detail: "Sent to Berkeley Public Works · Nov 12" },
          { id: "update", title: "Update", icon: "inbox", detail: <>The streetlight is still out.<span className="ui-small">Maya R. · Nov 14</span></> },
        ]} />
      </Part>

      <Part name="Step list" rule="What FixFinder is doing, one row per step (the report flow's steps). Blue spinner on the current step; a done step shows what it found, and an action like Edit on its right when the user can correct it.">
        <StepList
          steps={[
            { title: "Reading the photo", detail: "Pothole", status: "done", action: <ActionButton>Edit</ActionButton> },
            { title: "Pinning down the location", detail: "Getting your location", status: "current" },
            { title: "Finding who is responsible", detail: "Waiting", status: "waiting" },
          ]}
        />
        <StepList label="A step that failed" steps={[{ title: "Reading the photo", detail: "Couldn't tell what the problem is", status: "failed" }]} />
      </Part>

      <Part name="Numbered steps" rule="What to do somewhere FixFinder can't reach. One action per step.">
        <NumberedSteps steps={["Tap Open the form. Your report text is copied.", "Paste it where the form asks what's wrong. Add your photo if it asks for one.", "Submit the form, then come back here."]} />
      </Part>

      <Part name="Quote" rule="Text the user wrote or sent, shown back to them. A grey bar, no box.">
        <Quote>{DRAFT}</Quote>
      </Part>

      <Part name="Sheet and toast" rule="A sheet asks one question FixFinder can't answer itself. A toast confirms something that happened out of sight, then goes away.">
        <ButtonPair>
          <Button variant="outline" wide onClick={() => setSheetOpen(true)}>Show the sheet</Button>
          <Button variant="outline" wide onClick={() => setToast("Report text copied")}>Show a toast</Button>
        </ButtonPair>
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
      {toast && <Toast>{toast}</Toast>}
    </Screen>
  );
}
