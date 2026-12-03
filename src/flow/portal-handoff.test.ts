import { afterEach, describe, expect, it, vi } from "vitest";
import { copyText, openPortal, portalClipboardText, portalTestModeLine } from "./portal-handoff.ts";

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, "clipboard");
});

describe("portal handoff", () => {
  it("copies the report text as it is when it already names the location", () => {
    expect(portalClipboardText("Pothole at 2160 Shattuck Avenue, Berkeley.\n", "2160 Shattuck Avenue, Berkeley")).toBe(
      "Pothole at 2160 Shattuck Avenue, Berkeley.",
    );
    // The drafted text lowers a leading "In front of" or "Near", and that still counts as naming the location.
    expect(portalClipboardText("Pothole near Shattuck Avenue, Berkeley.", "Near Shattuck Avenue, Berkeley")).toBe(
      "Pothole near Shattuck Avenue, Berkeley.",
    );
  });

  it("writes the location in on its own line when the user edited it out, so one paste carries both", () => {
    expect(portalClipboardText("Big pothole in the bike lane.", "2160 Shattuck Avenue, Berkeley")).toBe(
      "Big pothole in the bike lane.\nLocation: 2160 Shattuck Avenue, Berkeley",
    );
    expect(portalClipboardText("Big pothole in the bike lane.", null)).toBe("Big pothole in the bike lane.");
  });

  it("says whether the copy worked, and never throws when the phone refuses or has no clipboard", async () => {
    expect(await copyText("text")).toBe(false);

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    expect(await copyText("text")).toBe(true);
    expect(writeText).toHaveBeenCalledWith("text");

    writeText.mockRejectedValue(new Error("NotAllowedError"));
    expect(await copyText("text")).toBe(false);
  });

  it("opens the form in a new tab, so FixFinder stays open behind it", () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    openPortal("https://csr.dot.ca.gov");
    expect(open).toHaveBeenCalledWith("https://csr.dot.ca.gov", "_blank", "noopener,noreferrer");
  });

  it("tells testers to stop before the form's submit button while real reports are off", () => {
    expect(portalTestModeLine("check")).toBe(
      "Test mode: this opens the real form. Stop before its submit button, so no real report is filed.",
    );
    expect(portalTestModeLine("sent")).toBe("Test mode: if you stopped before the form's submit button, nothing was filed.");
  });
});
