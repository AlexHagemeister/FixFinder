import { useEffect, useState } from "react";
import { useRabbleSession, type FeedLocation } from "../rabbles/RabbleSession.tsx";
import { settingsStepsDue } from "../rabbles/feed-location.ts";
import { ActionButton, Button, SectionHead, Sheet, Small, useAppear } from "../ui/index.ts";
import { LocationSettingsSteps } from "./LocationSettingsSteps.tsx";

// The top of Home's Near you (issue #103): its heading, and a line under it saying what the feed is near, roughly where
// the user is ("Near Shattuck Avenue, Berkeley"), or that it is newest first and why (Nielsen 1). Its action on the
// right turns location on: Use my location asks the phone, and only on that tap; when the phone won't ask again, How
// to turn it on opens the same settings steps as Location needed.

/** The line under the heading. */
function lineFor(feedLocation: FeedLocation): string {
  switch (feedLocation.status) {
    case "checking":
      // Holds the line's space until it is known, so nothing below moves (Nielsen 8).
      return " ";
    case "finding":
      return "Finding your location…";
    case "near":
      return feedLocation.location ?? "Nearest to you first";
    case "newest":
      if (feedLocation.off === "denied") return "Newest first. Location is off for FixFinder.";
      if (feedLocation.off === "failed") return "Newest first. FixFinder couldn’t find your location.";
      if (feedLocation.off === "unsupported") return "Newest first. This browser can’t share your location.";
      return "Newest first";
  }
}

export function NearYouHead() {
  const { feedLocation, askForLocation } = useRabbleSession();
  const [stepsOpen, setStepsOpen] = useState(false);
  const appear = useAppear(feedLocation.status !== "checking");

  // A tap on Use my location that the phone denies on its own opens the steps straight away, so the tap visibly did
  // something (Nielsen 1). The denial says it answered a tap, so this works even when it arrived before Home showed,
  // as after Use my location's reload.
  useEffect(() => {
    if (settingsStepsDue(feedLocation)) setStepsOpen(true);
  }, [feedLocation]);

  const newest = feedLocation.status === "newest" ? feedLocation : null;
  const action = !newest || newest.off === "unsupported" ? undefined : newest.phoneWillNotAsk ? (
    <ActionButton icon="pin" onClick={() => setStepsOpen(true)}>How to turn it on</ActionButton>
  ) : (
    <ActionButton icon="pin" onClick={askForLocation}>Use my location</ActionButton>
  );

  return (
    <>
      <SectionHead title="Near you" end={action} />
      <Small>
        <span role="status" className={feedLocation.status === "checking" ? undefined : appear(feedLocation.status)}>
          {lineFor(feedLocation)}
        </span>
      </Small>
      <Sheet
        open={stepsOpen}
        onClose={() => setStepsOpen(false)}
        title="Turn on location"
        actions={
          <>
            <Button onClick={() => { setStepsOpen(false); askForLocation(); }}>Use my location</Button>
            <Button variant="text" onClick={() => setStepsOpen(false)}>Not now</Button>
          </>
        }
      >
        <LocationSettingsSteps then="Come back to FixFinder and tap Use my location." />
      </Sheet>
    </>
  );
}
