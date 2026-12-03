// The portal handoff (#39): when the reporting channel is an online portal, FixFinder can't fill in or submit the
// party's form, so it copies the report text, opens the form, and asks afterwards whether the user submitted it.

import { USE_REAL_REPORT_ADDRESSES } from "./email-report.ts";

/**
 * The text the handoff copies: the report text as the user left it, with the location written in so one paste carries
 * both. The drafted text already names the location; it is added on its own line only when the user edited it out.
 */
export function portalClipboardText(reportText: string, locationName: string | null): string {
  const text = reportText.trim();
  if (!locationName || text.toLowerCase().includes(locationName.toLowerCase())) return text;
  return `${text}\nLocation: ${locationName}`;
}

/**
 * Copies text to the phone's clipboard. Resolves false when the phone refuses or has no clipboard, and never throws.
 * Call it inside the tap, before anything is awaited, since phones only allow a copy the user just asked for.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Opens the party's form in a new tab, so FixFinder stays open behind it with the report. Call it inside the tap,
 * before anything is awaited, so phones don't block it. Kept in its own module so tests can replace it.
 */
export function openPortal(url: string): void {
  window.open(url, "_blank", "noopener,noreferrer");
}

/**
 * The test-mode line for the portal handoff on Check the report (`"check"`) and Sent (`"sent"`), or null once real
 * reports are on. A portal has no test address to swap in: the link opens the party's real form, so the line tells
 * testers to stop before the form's submit button.
 */
export function portalTestModeLine(where: "check" | "sent"): string | null {
  if (USE_REAL_REPORT_ADDRESSES) return null;
  return where === "check"
    ? "Test mode: this opens the real form. Stop before its submit button, so no real report is filed."
    : "Test mode: if you stopped before the form's submit button, nothing was filed.";
}
