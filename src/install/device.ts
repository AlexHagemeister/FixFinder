// Which steps for adding FixFinder to the phone's Home Screen fit the browser it is open in (issue #58). "Home" is
// FixFinder's first screen; "the phone's Home Screen" is the phone's. Keep the two apart in every line here.
//
// The step wording comes from each browser's own documentation, read on 2026-12-05:
// - iPhone Safari: https://support.apple.com/guide/iphone/bookmark-a-website-iph42ab2f3a7/ios ("Add a website icon to
//   your Home Screen") and https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios ("Turn a website
//   into an app"), both for iOS 27.
// - Chrome on Android: https://support.google.com/chrome/answer/9658361?hl=en&co=GENIE.Platform%3DAndroid ("Install a
//   web app").
// - Chrome on iPhone: https://support.google.com/chrome/answer/9658361?hl=en&co=GENIE.Platform%3DiOS ("Add to home
//   screen"). Google documents Add to Home Screen in Chrome on iPhone, so it gets its own steps instead of being sent
//   to Safari. To send it to Safari instead, change its row in BROWSER_STEPS below.
// The README's "Try it on your phone" steps say the same; change both together.

/** The browser FixFinder is open in, as far as its steps go. */
export type BrowserKind =
  | "ios-safari"
  | "ios-chrome"
  /** Another browser on iPhone whose docs FixFinder hasn't read (Firefox, Edge, and so on). */
  | "ios-other"
  /** A page opened inside another app (Instagram, Facebook, Gmail, an Android WebView). */
  | "in-app"
  | "android-chrome"
  /** Any other phone browser, like Samsung Internet or Firefox on Android. */
  | "other-phone"
  | "computer";

export interface Device {
  browser: BrowserKind;
  /** True on iPhone or iPad, so a page in another app is told to open it in Safari rather than Chrome. */
  ios: boolean;
}

// Pages opened inside another app. Android WebViews say "; wv)"; iOS ones often drop Safari's "Safari/" token.
const IN_APP = /FBAN|FBAV|FB_IAB|Instagram|Line\/|Twitter|LinkedInApp|Snapchat|musical_ly|BytedanceWebview|TikTok|Pinterest|GSA\/|WhatsApp|MicroMessenger|; wv\)/;
// Browsers on iPhone other than Safari name themselves with these tokens.
const IOS_OTHER = /FxiOS|EdgiOS|OPiOS|OPT\/|YaBrowser|DuckDuckGo|Ddg\/|Brave|Mercury|UCBrowser/;
// Android browsers built on Chrome that carry "Chrome/" in their user agent but have menus of their own.
const ANDROID_NOT_CHROME = /SamsungBrowser|EdgA?\/|OPR\/|Opera|Firefox|YaBrowser|UCBrowser|Vivaldi|DuckDuckGo|MiuiBrowser|HuaweiBrowser|HeyTap|Silk/;

/**
 * Reads the browser from its user agent. `maxTouchPoints` tells an iPad, which says "Macintosh" by default, from a Mac.
 * Pure, so tests pass user agents in directly.
 */
export function detectDevice(userAgent: string, maxTouchPoints = 0): Device {
  const ios = /iPhone|iPod|iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  if (ios) {
    if (IN_APP.test(userAgent)) return { browser: "in-app", ios };
    if (/CriOS/.test(userAgent)) return { browser: "ios-chrome", ios };
    if (IOS_OTHER.test(userAgent)) return { browser: "ios-other", ios };
    // Safari says both "Version/" and "Safari/"; a view inside another app usually leaves one out.
    if (/Version\//.test(userAgent) && /Safari\//.test(userAgent)) return { browser: "ios-safari", ios };
    return { browser: "in-app", ios };
  }
  if (/Android/.test(userAgent)) {
    if (IN_APP.test(userAgent)) return { browser: "in-app", ios };
    if (/Chrome\/\d/.test(userAgent) && !ANDROID_NOT_CHROME.test(userAgent)) return { browser: "android-chrome", ios };
    return { browser: "other-phone", ios };
  }
  if (/Mobi|Mobile/.test(userAgent)) return { browser: "other-phone", ios };
  return { browser: "computer", ios };
}

/** True when FixFinder was launched from the phone's Home Screen: no browser around it. */
export function isStandalone(win: Window = window): boolean {
  const nav = win.navigator as Navigator & { standalone?: boolean };
  if (nav?.standalone === true) return true;
  if (typeof win.matchMedia !== "function") return false;
  // The manifest asks for standalone. Not fullscreen: an ordinary tab in browser fullscreen can match that.
  return win.matchMedia("(display-mode: standalone)").matches;
}

export function currentDevice(win: Window = window): Device {
  try {
    return detectDevice(win.navigator.userAgent ?? "", win.navigator.maxTouchPoints ?? 0);
  } catch {
    // A navigator that can't be read (a stand-in in some tests) counts as a computer, where nothing opens by itself.
    return { browser: "computer", ios: false };
  }
}

/** What the sheet says for one browser: its steps, or where to open the page instead. */
export type BrowserSteps =
  | { kind: "steps"; intro: string; steps: string[] }
  | { kind: "open-elsewhere"; intro: string; steps: string[] }
  | { kind: "computer" };

// Checked on a real iPhone (Alex, Dec 5): the menu button sits at the left of the address bar, and Share's list shows
// Add to Home Screen without editing it, so the steps say only that.
const IOS_SAFARI_STEPS = [
  "Tap the menu button at the left of the address bar, then tap Share.",
  "Scroll down and tap Add to Home Screen.",
  "If you see Open as Web App, turn it on.",
  "Tap Add.",
];

/**
 * The steps for each browser. Only the menu labels are copied from each browser's docs (see the top of this file);
 * the rest is FixFinder's own wording.
 */
export const BROWSER_STEPS: Record<BrowserKind, (ios: boolean) => BrowserSteps> = {
  "ios-safari": () => ({ kind: "steps", intro: "In Safari:", steps: IOS_SAFARI_STEPS }),
  "ios-chrome": () => ({
    kind: "steps",
    intro: "In Chrome:",
    steps: [
      "Tap Share on the right of the address bar.",
      "Find and tap Add to Home Screen.",
      "Check the name, then tap Add.",
    ],
  }),
  "ios-other": () => ({
    kind: "open-elsewhere",
    intro: "To add FixFinder to your Home Screen, open this page in Safari.",
    steps: ["Copy the link below.", "Open Safari and paste the link into the address bar.", "FixFinder shows the steps there. They’re also in Settings."],
  }),
  "in-app": (ios) => {
    const browser = ios ? "Safari" : "Chrome";
    return {
      kind: "open-elsewhere",
      intro: `This page is open inside another app. To add FixFinder to your Home Screen, open it in ${browser}.`,
      steps: [
        `Open this app’s menu (often ••• or ⋮) and tap Open in ${browser} or Open in browser, if it has one.`,
        `If it doesn’t, copy the link below and paste it into ${browser}’s address bar.`,
        "FixFinder shows the steps there. They’re also in Settings.",
      ],
    };
  },
  "android-chrome": () => ({
    kind: "steps",
    intro: "In Chrome:",
    steps: [
      "Tap More (⋮) on the right of the address bar.",
      "Tap Install and create shortcut, then tap Install.",
      "Follow the steps on screen.",
    ],
  }),
  "other-phone": () => ({
    kind: "steps",
    intro: "In your browser:",
    steps: [
      "Open the browser’s menu or its Share button.",
      "Tap Add to Home Screen or Install, whichever your browser shows.",
      "Follow the steps on screen.",
    ],
  }),
  computer: () => ({ kind: "computer" }),
};

export function stepsFor(device: Device): BrowserSteps {
  return BROWSER_STEPS[device.browser](device.ios);
}
