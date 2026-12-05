import { useState } from "react";
import { ActionButton, BodyText, Button, NumberedSteps, Sheet, Small, TextInput } from "../ui/index.ts";
import { stepsFor, type Device } from "./device.ts";
import { promptInstall, useInstallPrompt } from "./install-prompt.ts";

// The Home Screen steps (issue #58): a sheet with the steps for adding FixFinder to the phone's Home Screen, written for
// the browser it is open in (device.ts). Home opens it once per device; Settings' Add to Home Screen row opens it any
// time. Where Chrome has offered its own install prompt, Install opens it in one tap, and the written steps stay below
// it as the fallback.

const SEEN_KEY = "fixfinder.homeScreenSteps.seen";

/** True once the Home Screen steps have been closed on this device, so Home doesn't open them by itself again. */
export function homeScreenStepsSeen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === "1";
  } catch {
    // Storage blocked (some private modes): treat as seen, so the sheet can't open on every visit.
    return true;
  }
}

export function markHomeScreenStepsSeen() {
  try {
    localStorage.setItem(SEEN_KEY, "1");
  } catch {
    // Nothing to keep it in; the sheet stays closed for this visit anyway.
  }
}

export function HomeScreenSteps({ open, onClose, device }: { open: boolean; onClose: () => void; device: Device }) {
  const canInstall = useInstallPrompt();
  // "failed" when the clipboard refused (in-app browsers often block it): the address shows as text to copy by hand,
  // and takes the focus the Copy link button had, selected. The steps say "copy the link below" so they fit either way.
  const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");
  const address = window.location.origin + "/";
  const content = stepsFor(device);

  async function install() {
    const outcome = await promptInstall();
    if (outcome === "accepted") onClose();
    // Dismissed: the sheet stays open with the written steps, and the Install button goes (the event is used up).
  }

  async function copyLink() {
    try {
      if (!navigator.clipboard) throw new Error("No clipboard");
      await navigator.clipboard.writeText(address);
      setCopy("copied");
    } catch {
      setCopy("failed");
    }
  }

  const showInstall = canInstall && content.kind === "steps";
  return (
    <Sheet open={open} onClose={onClose} title="Add FixFinder to your Home Screen" actions={showInstall ? (
      <>
        <Button onClick={() => void install()}>Install</Button>
        <Button variant="text" onClick={onClose}>Not now</Button>
      </>
    ) : (
      <Button onClick={onClose}>Got it</Button>
    )}>
      {content.kind === "computer" ? (
        <BodyText>FixFinder is made for the phone. Open {window.location.host} on your phone to add it to its Home Screen.</BodyText>
      ) : (
        <>
          {showInstall && <Small>Tap Install, or add it yourself:</Small>}
          <BodyText>{content.intro}</BodyText>
          <NumberedSteps label="Steps to add FixFinder" steps={content.steps} />
          <Small>Once it’s added, FixFinder opens from your Home Screen like any other app.</Small>
          {content.kind === "open-elsewhere" && (copy === "failed" ? (
            <TextInput id="home-screen-steps-address" label="Copy this address" hint="Couldn’t copy it. Press and hold the address to copy it."
              value={address} readOnly autoFocus onFocus={(event) => event.currentTarget.select()} />
          ) : (
            <ActionButton icon={copy === "copied" ? "check" : "copy"} onClick={() => void copyLink()}>{copy === "copied" ? "Link copied" : "Copy link"}</ActionButton>
          ))}
        </>
      )}
    </Sheet>
  );
}
