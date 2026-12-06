import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router";
import { useRabbleSession, type PendingAction } from "../rabbles/RabbleSession.tsx";
import { Button, Notice, Sheet, Small, useToast } from "../ui/index.ts";
import { renewSession, returnPath, SIGN_IN_RETURN_PARAM, startGoogleSignIn } from "./google.ts";
import {
  clearPendingSignIn, loadPendingSignIn, savePendingSignIn, type PendingSignIn, type SentSnapshot,
} from "./pending-sign-in.ts";

// Sign-in in the app (issue #74). Signing in with Google is asked only at the moment an action needs it: saving a
// report on Sent, joining a rabble or campaign, starting one, and adding a campaign comment. Nothing on the way from
// photo to Sent asks (VISION invariant 3).
//
// The sign-in prompt is one Sheet. Not now closes it and changes nothing. Sign in with Google saves the action on the
// phone (pending-sign-in.ts), then leaves for Google, which sends the user back to the same page with a marker in the
// address. App start sees the marker, picks the action back up, waits for the Worker to say who is signed in, and sends
// it, so the user lands where they were with the action done and a toast saying so (Nielsen 1).
//
// Only once the Worker has answered: before that nobody can sign in, and an action goes to the Worker as it is, which
// refuses it with a notice if it still can't be reached.

/** What a sign-in prompt waits on, and where the user lands after Google. */
export interface SignInAsk {
  action: PendingAction;
  /** Where to land after Google, with any hash, like "/#near-you". */
  after: string;
  sent?: SentSnapshot;
}

/** A sign-in the user came back from. `sending` while its action goes to the Worker; `signed-out` if they aren't signed in. */
export interface SignInReturn {
  record: PendingSignIn;
  status: "waiting" | "sending" | "done" | "failed" | "signed-out";
}

const SignInContext = createContext<{
  /** True when an action that needs sign-in would ask for it now: the data is live and nobody is signed in. */
  needed: boolean;
  /** Runs `act` now when no sign-in is needed; otherwise opens the sign-in prompt, and sends `ask.action` on return. */
  guard: (ask: SignInAsk, act: () => void) => void;
  /** Sign in with no action waiting (My activity, Settings). Resolves false, without leaving, when Google can't be reached. */
  signInFrom: (path: string) => Promise<boolean>;
  /** True while app start is reading back an action from before Google, so a page waits instead of moving on. */
  checkingReturn: boolean;
  /** The sign-in the user came back from on this page load, if any. */
  returned: SignInReturn | null;
} | null>(null);

function promptTitle(action: PendingAction): string {
  const kind = (action.body as { kind?: string } | undefined)?.kind;
  switch (action.route) {
    case "join": return kind === "Campaign" ? "Sign in to join the campaign" : "Sign in to join the rabble";
    case "startRabble": return "Sign in to start a rabble";
    case "startCampaign": return "Sign in to start a campaign";
    case "addComment": return "Sign in to comment";
    case "recordReport": return "Sign in to save your report";
    default: return "Sign in to continue";
  }
}

function doneMessage(action: PendingAction): string {
  const kind = (action.body as { kind?: string } | undefined)?.kind;
  switch (action.route) {
    case "join": return kind === "Campaign" ? "You joined the campaign" : "You joined the rabble";
    case "startRabble": return "You started a rabble";
    case "startCampaign": return "You started a campaign";
    case "addComment": return "Comment posted";
    case "recordReport": return "Saved to My activity";
    default: return "Done";
  }
}

export function SignIn({ children }: { children: ReactNode }) {
  const { live, ready, user, needsSignIn, clearNeedsSignIn, replayPending } = useRabbleSession();
  const navigate = useNavigate();
  const location = useLocation();
  const [asking, setAsking] = useState<SignInAsk | null>(null);
  const [opening, setOpening] = useState(false);
  const [couldNotOpen, setCouldNotOpen] = useState(false);
  const [checkingReturn, setCheckingReturn] = useState(() => new URLSearchParams(location.search).has(SIGN_IN_RETURN_PARAM));
  const [returned, setReturned] = useState<SignInReturn | null>(null);
  const say = useToast();
  const started = useRef(false);
  const sent = useRef(false);
  const needed = live && !user;

  // App start. A load with the marker is the way back from Google: pick up its action and land where it said. Any
  // other load drops a record left behind, so an abandoned trip never sends an action after a later sign-in.
  useEffect(() => {
    // Once per app start, even when StrictMode runs effects twice: the record is read and removed in one go.
    if (started.current) return;
    started.current = true;
    const search = new URLSearchParams(location.search);
    if (!search.has(SIGN_IN_RETURN_PARAM)) {
      void clearPendingSignIn();
      return;
    }
    void (async () => {
      const record = await loadPendingSignIn();
      // Not awaited: a hung IndexedDB must not keep the page waiting. The record is in memory from here on.
      void clearPendingSignIn();
      if (record) {
        setReturned({ record, status: "waiting" });
        navigate(record.after, { replace: true });
      } else {
        search.delete(SIGN_IN_RETURN_PARAM);
        const query = search.toString();
        navigate({ pathname: location.pathname, search: query ? `?${query}` : "", hash: location.hash }, { replace: true });
      }
      setCheckingReturn(false);
    })();
    // Only at app start.
  }, []);

  // Renew the session cookie when the app opens and when it comes back into focus (google.ts, renewSession).
  useEffect(() => {
    void renewSession();
    const again = () => {
      if (document.visibilityState === "visible") void renewSession();
    };
    window.addEventListener("focus", again);
    document.addEventListener("visibilitychange", again);
    return () => {
      window.removeEventListener("focus", again);
      document.removeEventListener("visibilitychange", again);
    };
  }, []);

  // Once the Worker has said who is signed in, send the action, or let it go if sign-in didn't happen.
  useEffect(() => {
    if (!returned || returned.status !== "waiting" || !ready || sent.current) return;
    if (!live || !user) {
      setReturned({ ...returned, status: "signed-out" });
      return;
    }
    sent.current = true;
    const { action } = returned.record;
    setReturned({ ...returned, status: "sending" });
    void replayPending(action).then((ok) => {
      setReturned((current) => current && { ...current, status: ok ? "done" : "failed" });
      if (ok) say(doneMessage(action));
    });
  }, [returned, ready, live, user, replayPending, say]);

  // Back from Google with the browser's back button, the page can come back from its back-forward cache exactly as it
  // was left: "Opening Google…" and a record waiting. Start over, so the prompt works again and nothing is sent later.
  usePageRestored(() => {
    setOpening(false);
    void clearPendingSignIn();
  });

  // An action the Worker refused for want of sign-in anyway (a session that ran out) asks the same way. One the session
  // takes back (a leave the user undid) closes its prompt, so signing in can't send it.
  const refusedAction = useRef<PendingAction | null>(null);
  useEffect(() => {
    const withdrawn = refusedAction.current;
    refusedAction.current = needsSignIn;
    if (needsSignIn) {
      setCouldNotOpen(false);
      setAsking({ action: needsSignIn, after: `${location.pathname}${location.search}${location.hash}` });
    } else if (withdrawn && !opening) {
      setAsking((current) => current?.action === withdrawn ? null : current);
    }
    // Only when the refused action changes.
  }, [needsSignIn]);

  function guard(ask: SignInAsk, act: () => void) {
    if (!needed) {
      act();
      return;
    }
    setCouldNotOpen(false);
    setAsking(ask);
  }

  function cancel() {
    if (opening) return;
    setAsking(null);
    setCouldNotOpen(false);
    clearNeedsSignIn();
  }

  async function openGoogle() {
    if (!asking || opening) return;
    setOpening(true);
    setCouldNotOpen(false);
    const saved = await savePendingSignIn({ action: asking.action, after: asking.after, ...(asking.sent ? { sent: asking.sent } : {}) });
    const left = saved && await startGoogleSignIn(returnPath(asking.after));
    if (left) return; // The page is on its way to Google.
    if (saved) await clearPendingSignIn();
    setOpening(false);
    setCouldNotOpen(true);
  }

  return (
    <SignInContext.Provider value={{ needed, guard, signInFrom: startGoogleSignIn, checkingReturn, returned }}>
      {children}
      <Sheet open={asking !== null} onClose={cancel} title={asking ? promptTitle(asking.action) : ""} actions={(
        <>
          <Button onClick={() => void openGoogle()} disabled={opening}>
            {opening ? "Opening Google…" : "Sign in with Google"}
          </Button>
          <Button variant="text" onClick={cancel} disabled={opening}>Not now</Button>
        </>
      )}>
        <Small>You’ll come back here once you’re signed in. Reports and comments you post show your first name and last initial.</Small>
        {asking?.action.route === "recordReport" && <Small>Your saved report and photo show on the problem’s page, where anyone can see them.</Small>}
        {couldNotOpen && <Notice>FixFinder couldn’t open Google sign-in. Try again in a moment.</Notice>}
      </Sheet>
    </SignInContext.Provider>
  );
}

/** Runs `reset` when the browser shows this page again from its back-forward cache (back from Google). */
export function usePageRestored(reset: () => void) {
  const latest = useRef(reset);
  latest.current = reset;
  useEffect(() => {
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) latest.current();
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);
}

export function useSignIn() {
  const value = useContext(SignInContext);
  if (!value) throw new Error("useSignIn must be used within SignIn");
  return value;
}
