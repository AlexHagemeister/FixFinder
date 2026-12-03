/**
 * Safe test recipient used in every build (including live) until the team intentionally enables real responsible
 * party addresses. Prevents accidental real reports while building or testing.
 */
export const TEST_REPORT_EMAIL = "fixfinder-test@example.com";

/** Deliberate toggle for switching from the example.com test address to real responsible party addresses. */
export const USE_REAL_REPORT_ADDRESSES: boolean = false;

/**
 * How long the "Opening your mail app…" toast shows before FixFinder asks whether the email was sent. The portal
 * handoff waits the same time after opening the party's form.
 */
export const MAIL_APP_PAUSE_MS = 1500;

/**
 * The test-mode line for Check the report (`"check"`) and Sent (`"sent"`): says where the email really goes while
 * real addresses are off, or null once they are on.
 */
export function testModeLine(where: "check" | "sent", realRecipient: string): string | null {
  if (USE_REAL_REPORT_ADDRESSES) return null;
  return where === "check"
    ? `Test mode: the email goes to ${TEST_REPORT_EMAIL} instead.`
    : `Test mode: it went to ${TEST_REPORT_EMAIL}, not to ${realRecipient}.`;
}

export interface EmailReportDraft {
  responsibleParty: string;
  description: string;
  locationName: string | null;
  reportText: string;
  recipientAddress?: string;
}

/** Chooses the email address `mailto:` sends to: always `TEST_REPORT_EMAIL` until real addresses are turned on. */
export function resolveEmailRecipient(realAddress?: string): string {
  if (USE_REAL_REPORT_ADDRESSES && realAddress) return realAddress;
  return TEST_REPORT_EMAIL;
}

/** Formats an email subject naming both the problem and the location. */
export function buildReportSubject(description: string, locationName: string | null): string {
  return locationName ? `${description} — ${locationName}` : description;
}

/** Formats the email body with the report text and names the real responsible party even during test-address mode. */
export function buildReportEmailBody(responsibleParty: string, reportText: string): string {
  return `${reportText}\n\nResponsible party: ${responsibleParty}`;
}

/** Builds a `mailto:` URI using `encodeURIComponent` (percent-encoded spaces work reliably in mobile mail apps). */
export function buildReportMailto(draft: EmailReportDraft): string {
  const to = resolveEmailRecipient(draft.recipientAddress);
  const subject = encodeURIComponent(buildReportSubject(draft.description, draft.locationName));
  const body = encodeURIComponent(buildReportEmailBody(draft.responsibleParty, draft.reportText));
  return `mailto:${to}?subject=${subject}&body=${body}`;
}

/** Opens the phone's mail app via a `mailto:` URL. Kept in its own module so tests can spy on it without navigation. */
export function openMailto(url: string): void {
  window.location.href = url;
}

const PHOTO_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
};

/** The file name Save photo downloads under, with the extension that matches the photo's type (jpg when unknown). */
export function savedPhotoName(type: string): string {
  return `fixfinder-photo.${PHOTO_EXTENSIONS[type] ?? "jpg"}`;
}
