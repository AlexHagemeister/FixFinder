// The haptic that goes with each cue (issue #139). On iPhone, Safari has no vibration API, so a hidden
// <input type="checkbox" switch> is flipped through its label, which gives Safari's own tick (iOS 18 and later), but
// only while a tap is being handled. Whether current iOS still ticks for a flip made from script is being checked on
// /parts' Haptic test before the rest is built.

let hiddenLabel: HTMLLabelElement | null = null;

/**
 * The one hidden switch, made the first time it is needed: a label wrapping the switch, both display:none, so screen
 * readers skip it and it takes no focus (aria-hidden and tabindex=-1 make that explicit).
 */
function hiddenSwitch(): HTMLLabelElement | null {
  if (typeof document === "undefined") return null;
  if (hiddenLabel?.isConnected) return hiddenLabel;
  const label = document.createElement("label");
  label.setAttribute("aria-hidden", "true");
  label.style.display = "none";
  const input = document.createElement("input");
  input.type = "checkbox";
  input.setAttribute("switch", "");
  input.tabIndex = -1;
  input.setAttribute("aria-hidden", "true");
  label.append(input);
  document.body.append(label);
  hiddenLabel = label;
  return label;
}

/** Flips the hidden switch through its label, for Safari's tick. Does nothing where there is no document. */
export function flipHiddenSwitch() {
  try {
    hiddenSwitch()?.click();
  } catch {
    // No tick is fine: a haptic only adds to its moment.
  }
}
