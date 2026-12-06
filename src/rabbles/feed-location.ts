import { useCallback, useEffect, useRef, useState } from "react";
import { reloadPage } from "../flow/reload.ts";
import { findRoughLocation } from "../location/location-detail.ts";
import { permissionState, phoneWillNotAskAgain } from "../location/permission.ts";
import { getPosition, knownPosition, PositionError, positionWithoutPrompt, roughPosition, type Position } from "../location/position.ts";

// What Near you is near (issue #103): roughly where the user is, or why the feed is newest first instead. RabbleSession
// keeps it beside the feed it describes, and the line under the Near you heading says it (Nielsen 1).
//
// Opening Home never makes the phone ask for location. A position comes without a prompt only when the user already
// allowed location (positionWithoutPrompt), or when the report flow got one earlier in this page's life. Otherwise only
// a tap on Use my location asks.

/** Why Near you is newest first. Null when nothing went wrong: location just hasn't been turned on here. */
export type LocationOff = "denied" | "failed" | "unsupported" | null;

export type FeedLocation =
  /** Not known yet, on opening: the line holds its space, so it never says one thing and then another. */
  | { status: "checking" }
  /** After Use my location, while the phone answers and FixFinder puts the position into words. */
  | { status: "finding" }
  /** Nearest first. `location` is roughly where the user is, or null when it couldn't be put into words. */
  | { status: "near"; location: string | null }
  /** Newest first. `phoneWillNotAsk` is true when only the phone's settings can turn location back on. */
  | { status: "newest"; off: LocationOff; phoneWillNotAsk: boolean };

// Set just before the reload that follows a denial, so the page that loads asks straight away (the user tapped).
const ASK_AFTER_RELOAD_KEY = "fixfinder.askLocationAfterReload";

function takeAskAfterReload(): boolean {
  try {
    const asked = sessionStorage.getItem(ASK_AFTER_RELOAD_KEY) === "1";
    sessionStorage.removeItem(ASK_AFTER_RELOAD_KEY);
    return asked;
  } catch {
    return false;
  }
}

function markAskAfterReload(): boolean {
  try {
    sessionStorage.setItem(ASK_AFTER_RELOAD_KEY, "1");
    return true;
  } catch {
    return false;
  }
}

function geolocationMissing(): boolean {
  return typeof navigator === "undefined" || !navigator.geolocation;
}

/**
 * Near you's location for RabbleSession. `onPosition` runs when a new position arrives (so the feed loads again, nearest
 * first). Each rough position (about 100 m) is put into words once, so Nominatim is asked at most once per change of
 * rough position, not on every load of the feed.
 */
export function useFeedLocation(pathname: string, onPosition: () => void) {
  const [feedLocation, setFeedLocation] = useState<FeedLocation>({ status: "checking" });
  const current = useRef(feedLocation);
  current.current = feedLocation;
  const onPositionRef = useRef(onPosition);
  onPositionRef.current = onPosition;
  /** The rough position last put into words, and its words once they arrive. */
  const described = useRef<{ key: string; location?: string | null } | null>(null);
  const started = useRef(false);

  const describe = useCallback(async (position: Position) => {
    const rough = roughPosition(position);
    const key = `${rough.latitude},${rough.longitude}`;
    if (described.current?.key === key) {
      // Already put into words, or on its way (that answer sets the line when it arrives).
      const { location } = described.current;
      if (location !== undefined) setFeedLocation({ status: "near", location });
      return;
    }
    described.current = { key };
    const location = await findRoughLocation(position);
    if (described.current?.key !== key) return;
    described.current = { key, location };
    setFeedLocation({ status: "near", location });
  }, []);

  const ask = useCallback(async () => {
    setFeedLocation({ status: "finding" });
    const askedAt = Date.now();
    try {
      const position = await getPosition();
      onPositionRef.current();
      await describe(position);
    } catch (error) {
      const reason = error instanceof PositionError ? error.reason : "unavailable";
      if (reason === "denied") {
        const phoneWillNotAsk = await phoneWillNotAskAgain(Date.now() - askedAt);
        setFeedLocation({ status: "newest", off: "denied", phoneWillNotAsk });
      } else {
        setFeedLocation({ status: "newest", off: reason === "unsupported" ? "unsupported" : "failed", phoneWillNotAsk: false });
      }
    }
  }, [describe]);

  // On opening: a position without a prompt, if there is one, or why there isn't.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (takeAskAfterReload()) {
      void ask();
      return;
    }
    const known = knownPosition();
    if (known) {
      void describe(known);
      return;
    }
    if (geolocationMissing()) {
      setFeedLocation({ status: "newest", off: "unsupported", phoneWillNotAsk: false });
      return;
    }
    void (async () => {
      const position = await positionWithoutPrompt();
      if (position) {
        onPositionRef.current();
        await describe(position);
        return;
      }
      // The Permissions API's "denied" means the phone won't ask. Its "prompt" proves nothing (permission.ts), so
      // anything else offers Use my location, and a denial on tap tells the two apart.
      const denied = (await permissionState()) === "denied";
      if (current.current.status === "checking") {
        setFeedLocation({ status: "newest", off: denied ? "denied" : null, phoneWillNotAsk: denied });
      }
    })();
  }, [ask, describe]);

  // A position the report flow got since (the user allowed location there) moves Near you to it too.
  useEffect(() => {
    const known = knownPosition();
    if (known && current.current.status !== "checking" && current.current.status !== "finding") void describe(known);
  }, [pathname, describe]);

  /**
   * Use my location: asks the phone. After a denial, the ask happens after a reload, as on Location needed, because
   * Safari keeps a denial for the life of the page even once the user turns location back on in its settings.
   */
  const askForLocation = useCallback(() => {
    const now = current.current;
    if (now.status === "newest" && now.off === "denied" && markAskAfterReload()) {
      reloadPage();
      return;
    }
    void ask();
  }, [ask]);

  return { feedLocation, askForLocation };
}
