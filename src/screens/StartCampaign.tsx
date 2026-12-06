import { useId, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { findLocation, type FoundLocation } from "../location/location-detail.ts";
import { getPosition } from "../location/position.ts";
import { useRabbleSession } from "../rabbles/RabbleSession.tsx";
import { startCampaignAction } from "../signin/actions.ts";
import { useSignIn } from "../signin/SignIn.tsx";
import { BackButton, Button, ButtonPair, Notice, Screen, Small, TextInput, TitleHead, TopBar } from "../ui/index.ts";
import { ChangeLocation } from "./ChangeLocation.tsx";
import { PhotoInput } from "./PhotoInput.tsx";
import { useBack } from "./use-back.ts";
import type { HomeEntry } from "./Home.tsx";

export function StartCampaign() {
  const navigate = useNavigate();
  const back = useBack("Home", "/");
  const { startCampaign } = useRabbleSession();
  const { guard } = useSignIn();
  const [goal, setGoal] = useState("");
  const [location, setLocation] = useState("");
  const [found, setFound] = useState<FoundLocation>();
  const [finding, setFinding] = useState(false);
  const [locationNotice, setLocationNotice] = useState(false);
  const [changing, setChanging] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);
  const formId = useId();

  async function usePhoneLocation() {
    setFinding(true);
    setLocationNotice(false);
    try {
      const answer = await findLocation(await getPosition());
      setFound(answer);
      if (answer.location) setLocation(answer.location);
      else setLocationNotice(true);
    } catch {
      setLocationNotice(true);
    } finally {
      setFinding(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (finding || !goal.trim() || !location.trim()) return;
    // Signed out, the sign-in prompt asks first; after Google the user lands in Near you, where the campaign shows.
    // Signed in, the new campaign's card in Near you plays the Joined beat on arrival (justStarted).
    guard({ action: startCampaignAction(goal.trim(), location.trim(), photo), after: "/#near-you" }, () => {
      const id = startCampaign(goal.trim(), location.trim(), photo);
      navigate("/#near-you", { replace: true, state: { justStarted: id } satisfies HomeEntry });
    });
  }

  return (
    <Screen label="Start a campaign" actions={(
      <Button type="submit" form={formId} disabled={finding || !goal.trim() || !location.trim()}>Start a campaign</Button>
    )}>
      <TopBar><BackButton onClick={back.go}>{back.label}</BackButton></TopBar>
      <TitleHead title="Start a campaign" />
      {/* The fields join the form through its id, so each sits in the screen's own spacing like every other section. */}
      <form id={formId} onSubmit={submit} hidden />
      <TextInput id={`${formId}-goal`} form={formId} label="What do you want here?" placeholder="Public restrooms at Civic Center Park" value={goal} onChange={(event) => setGoal(event.target.value)} required />
      <TextInput id={`${formId}-location`} form={formId} label="Location" value={location} onChange={(event) => setLocation(event.target.value)} disabled={finding} required />
      <div>
        <Button variant="outline" icon="pin" disabled={finding} onClick={() => void usePhoneLocation()}>Use my location</Button>
        {found && <Button variant="text" onClick={() => setChanging(true)}>Change location on the map</Button>}
        {finding && <Small><span role="status">Finding your location…</span></Small>}
        {locationNotice && <Notice>FixFinder couldn’t name your location. You can enter it above.</Notice>}
      </div>
      <div role="group" aria-labelledby={`${formId}-photo`}>
        <span className="ui-field-label" id={`${formId}-photo`}>Photo (optional)</span>
        <ButtonPair>
          <Button variant="outline" wide onClick={() => camera.current?.click()}>Take a photo</Button>
          <Button variant="outline" wide onClick={() => library.current?.click()}>Choose a photo</Button>
        </ButtonPair>
        {photo && <Small>{photo.name}</Small>}
        {photo && <Button variant="text" onClick={() => setPhoto(null)}>Remove photo</Button>}
      </div>
      <PhotoInput ref={camera} onPick={setPhoto} />
      <PhotoInput ref={library} onPick={setPhoto} source="library" />
      {found && changing && <ChangeLocation location={found} onCancel={() => setChanging(false)} onConfirm={(answer) => {
        setFound(answer);
        if (answer.location) setLocation(answer.location);
        setLocationNotice(!answer.location);
        setChanging(false);
      }} />}
    </Screen>
  );
}
