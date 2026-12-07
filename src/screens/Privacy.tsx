import type { ReactNode } from "react";
import { USE_REAL_REPORT_ADDRESSES } from "../flow/email-report.ts";
import { BackButton, BodyText, Display, Screen, SectionTitle, Small, TopBar } from "../ui/index.ts";
import { useBack } from "./use-back.ts";

// Privacy: what FixFinder keeps and who sees it (#74). Google's sign-in consent screen links here as the privacy
// policy, so every line must match what the code does: the demo tables in migrations-demo/, the AI step in worker/,
// and the model-call record in migrations/. Change this page in the same PR as anything that makes a line untrue.

export const PRIVACY_CONTACT = "hagemeister.alex@gmail.com";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <SectionTitle>{title}</SectionTitle>
      {children}
    </section>
  );
}

export function Privacy() {
  const back = useBack("Settings", "/settings");
  return (
    <Screen label="Privacy">
      <TopBar>
        <BackButton onClick={back.go}>{back.label}</BackButton>
      </TopBar>
      <Display>Privacy</Display>
      <Small>
        FixFinder is a student project for CS 160, User Interface Design and Development, at UC Berkeley. It is a class
        demo, so its data may be cleared at any time.
      </Small>

      <Section title="Without an account">
        <BodyText>
          You can take a photo and send a report without signing in. You sign in with Google only to save your reports,
          join or start a rabble or campaign, or comment on a campaign.
        </BodyText>
      </Section>

      <Section title="What Google sign-in shares">
        <BodyText>
          Google gives FixFinder your name, email address, a link to your profile picture, and your Google account id.
          FixFinder uses them to know it’s you when you come back and to put your name on what you post. Others see only
          your first name and last initial. FixFinder never shows your email address or sends you email.
        </BodyText>
        <BodyText>
          While you’re signed in, FixFinder keeps a sign-in session, which can note your IP address and browser.
        </BodyText>
      </Section>

      <Section title="What FixFinder keeps">
        <BodyText>
          The reports you save, with their photos; the rabbles and campaigns you join or start; your campaign comments;
          and problem updates. A problem update keeps what was seen and the date, with no name, and isn’t tied to your
          account.
        </BodyText>
      </Section>

      <Section title="Who can see it">
        <BodyText>
          Anyone using FixFinder. A report you save shows on its problem’s page with its photo, location, report text,
          and your first name and last initial. Campaign comments show the same name. Problem updates show
          no name. Who joined a rabble or campaign shows only as a count.
        </BodyText>
      </Section>

      <Section title="The AI step">
        <BodyText>
          To read your photo and find who is responsible, FixFinder sends the photo, its description, and its location
          to an AI model through OpenRouter. To draft your report text, it sends the description, the location’s name,
          and who is responsible, without the photo. FixFinder’s record of each model call keeps the time, the model,
          and the cost, but no photos, prompts, or answers.
        </BodyText>
      </Section>

      <Section title="Other services">
        <BodyText>
          Your phone looks up the address of a location with OpenStreetMap’s Nominatim and loads maps from
          OpenStreetMap. FixFinder runs on Cloudflare, and Google handles sign-in.
        </BodyText>
        <BodyText>
          If you’ve let FixFinder use your location, the app sends roughly where you are, to within about 100 m, so Home
          can list nearby problems first and show how far away they are. FixFinder doesn’t keep it. Your phone also sends
          that rough position to Nominatim, so Home can say roughly where you are.
        </BodyText>
      </Section>

      <Section title="Sending a report">
        <BodyText>
          FixFinder doesn’t send reports for you. An email report opens in your own email app, from your address, and you
          send it. A report to an online form opens the responsible party’s site, and you submit it there.
          {!USE_REAL_REPORT_ADDRESSES && " For now, report emails go to a test address instead of the responsible party."}
        </BodyText>
      </Section>

      <Section title="No selling, no ads">
        <BodyText>FixFinder doesn’t sell anything about you or use it for ads.</BodyText>
      </Section>

      <Section title="Deleting your data">
        <BodyText>
          Signed in, go to Settings and tap Delete account. FixFinder deletes your account, your saved reports with their
          photos, the campaigns you started, your campaign comments, and your joins, all at once, and signs you out. It
          can’t be undone.
        </BodyText>
        <BodyText>
          A problem you reported first stays if others reported it too, with their reports. It takes the next report’s
          description and location, and FixFinder forgets where you were standing. It keeps your photo only if their
          reports used it and none has a photo of its own. Problem updates aren’t tied to you, so they stay.
        </BodyText>
        <BodyText>
          You can also email{" "}
          <a className="ui-link" href={`mailto:${PRIVACY_CONTACT}?subject=${encodeURIComponent("FixFinder data deletion")}`}>
            {PRIVACY_CONTACT}
          </a>{" "}
          to have it deleted.
        </BodyText>
      </Section>
    </Screen>
  );
}
