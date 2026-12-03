import { describe, expect, it } from "vitest";
import type { FoundLocation } from "../location/location-detail.ts";
import {
  buildReportEmailBody,
  buildReportMailto,
  buildReportSubject,
  resolveEmailRecipient,
  TEST_REPORT_EMAIL,
  savedPhotoName,
  testModeLine,
  USE_REAL_REPORT_ADDRESSES,
} from "./email-report.ts";
import { buildDefaultReportText } from "./flow-context.ts";

describe("email-report", () => {
  it("always sends to the example.com test address instead of any real responsible party address", () => {
    expect(USE_REAL_REPORT_ADDRESSES).toBe(false);
    expect(TEST_REPORT_EMAIL).toMatch(/@example\.com$/);
    expect(resolveEmailRecipient("publicworks@berkeleyca.gov")).toBe(TEST_REPORT_EMAIL);
    expect(resolveEmailRecipient(undefined)).toBe(TEST_REPORT_EMAIL);
  });

  it("says where test mode sends the email, on Check the report and on Sent", () => {
    expect(testModeLine("check", "publicworks@berkeleyca.gov")).toBe(
      `Test mode: the email goes to ${TEST_REPORT_EMAIL} instead.`,
    );
    expect(testModeLine("sent", "Berkeley Public Works")).toBe(
      `Test mode: it went to ${TEST_REPORT_EMAIL}, not to Berkeley Public Works.`,
    );
  });

  it("drafts email report text that doesn't claim an attachment, and keeps Photo attached for other channels", () => {
    const place = { location: "2160 Shattuck Avenue, Berkeley" } as FoundLocation;
    expect(buildDefaultReportText("Pothole", place, { photoAttached: false })).toBe(
      "Pothole at 2160 Shattuck Avenue, Berkeley.",
    );
    expect(buildDefaultReportText("Pothole", place)).toBe("Pothole at 2160 Shattuck Avenue, Berkeley. Photo attached.");
    // A location that opens with its own preposition joins on without "at".
    expect(
      buildDefaultReportText("Pothole", { ...place, location: "In front of 2274 Shattuck Avenue, Berkeley" }, { photoAttached: false }),
    ).toBe("Pothole in front of 2274 Shattuck Avenue, Berkeley.");
    expect(buildDefaultReportText("Pothole", { ...place, location: "Near Shattuck Avenue, Berkeley" })).toBe(
      "Pothole near Shattuck Avenue, Berkeley. Photo attached.",
    );

    const body = decodeURIComponent(
      buildReportMailto({
        responsibleParty: "Berkeley Public Works",
        description: "Pothole",
        locationName: place.location,
        reportText: buildDefaultReportText("Pothole", place, { photoAttached: false }),
      }),
    );
    expect(body).not.toMatch(/attach/i);
  });

  it("builds a mailto URL with percent-encoded subject and body naming the problem, location, and responsible party", () => {
    expect(buildReportSubject("Overflowing trash can", "2160 Shattuck Avenue, Berkeley")).toBe(
      "Overflowing trash can — 2160 Shattuck Avenue, Berkeley",
    );
    expect(buildReportSubject("Overflowing trash can", null)).toBe("Overflowing trash can");

    expect(buildReportEmailBody("Berkeley Public Works", "Custom wording from user.")).toBe(
      "Custom wording from user.\n\nResponsible party: Berkeley Public Works",
    );

    const url = buildReportMailto({
      responsibleParty: "Berkeley Public Works",
      description: "Overflowing trash can",
      locationName: "2160 Shattuck Avenue, Berkeley",
      reportText: "Custom wording from user.",
      recipientAddress: "publicworks@berkeleyca.gov",
    });

    expect(url.startsWith(`mailto:${TEST_REPORT_EMAIL}?subject=`)).toBe(true);
    expect(url).not.toContain("berkeleyca.gov");
    // Mobile mail apps display `+` literally, so mailto parameters must use `%20` for spaces.
    expect(url).not.toContain("+");

    const parsed = new URL(url);
    expect(parsed.pathname).toBe(TEST_REPORT_EMAIL);
    expect(decodeURIComponent(url)).toContain("Overflowing trash can — 2160 Shattuck Avenue, Berkeley");
    expect(decodeURIComponent(url)).toContain("Custom wording from user.");
    expect(decodeURIComponent(url)).toContain("Responsible party: Berkeley Public Works");
  });

  it("names the saved photo after its type, and falls back to jpg", () => {
    expect(savedPhotoName("image/jpeg")).toBe("fixfinder-photo.jpg");
    expect(savedPhotoName("image/webp")).toBe("fixfinder-photo.webp");
    expect(savedPhotoName("image/png")).toBe("fixfinder-photo.png");
    expect(savedPhotoName("")).toBe("fixfinder-photo.jpg");
  });
});
