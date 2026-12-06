import { detectPlatform, isHomeScreenApp, type SettingsPlatform } from "../location/platform.ts";
import { NumberedSteps, Small } from "../ui/index.ts";

// Turning location back on in the phone's settings, when the phone will not ask again after a denial. Shared by
// Location needed and Home's Near you, so both say the same thing.

// The prototype's general wording, used where a platform's steps could not be checked against its maker's own help.
const GENERAL_STEP = "Turn on location for this site in your browser settings.";

// Steps for turning location back on, one list per platform. Each step was checked against the maker's own help:
// - Location Services: https://support.apple.com/en-us/102647
// - Safari's location setting and per-site exceptions: https://support.apple.com/guide/iphone/browse-the-web-privately-iphb01fc3c85/ios
// - Android's Use location: https://support.google.com/android/answer/3467281
// - Chrome's Site controls and Permissions: https://support.google.com/chrome/answer/114662?co=GENIE.Platform%3DAndroid
// - Chrome's More button on the right of the address bar: https://support.google.com/chrome/answer/142065?co=GENIE.Platform%3DAndroid
// Neither maker's per-site page names the choices on that last screen, so those steps say what to do, not which label.
// No Apple page says how a home-screen app's location is set, so that list keeps the general wording after the
// Location Services step, which holds for every iPhone app.
const LOCATION_SERVICES_STEP =
  "Open the Settings app, tap Privacy & Security, then Location Services. Make sure Location Services is on.";

const SETTINGS_STEPS: Record<SettingsPlatform, string[]> = {
  iphoneSafari: [
    LOCATION_SERVICES_STEP,
    "In Settings, tap Apps, then Safari. Tap Location, then choose Ask or Allow.",
    "In Safari, on this page, tap the Page Menu button on the left side of the search field, then tap Website Settings. Below Website Settings For, tap Location and change it so FixFinder can use your location.",
  ],
  iphoneHomeScreen: [LOCATION_SERVICES_STEP, GENERAL_STEP],
  androidChrome: [
    "Open the Settings app, tap Location, and turn on Use location.",
    "In Chrome, on this page, tap More on the right of the address bar, then Site controls, then Permissions.",
    "Tap Location and change it so FixFinder can use your location.",
  ],
  other: [GENERAL_STEP],
};

/**
 * The steps for turning location back on in the phone's settings, for the phone and browser FixFinder is running in.
 * `then` is the last step: how to come back and ask again from the screen showing them.
 */
export function LocationSettingsSteps({ then }: { then: string }) {
  const steps = SETTINGS_STEPS[detectPlatform(navigator.userAgent, isHomeScreenApp())];
  return (
    <>
      <Small>If your phone does not ask, turn location on in its settings:</Small>
      <NumberedSteps label="Steps to turn location on" steps={[...steps, then]} />
    </>
  );
}
