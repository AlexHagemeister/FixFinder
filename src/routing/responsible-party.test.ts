// @vitest-environment node
import { describe, expect, it } from "vitest";
import { PARTIES, ROUTES, type Channel, type Party, type ProblemKind } from "./berkeley-routing.ts";
import { pickChannel, rankChannels } from "./channel-rule.ts";
import { checkAnswer, chooseResponsibleParty, NONE_FITS } from "./responsible-party.ts";

const party = (id: string): Party => (PARTIES as readonly Party[]).find((p) => p.id === id)!;
const channels = (p: Party, ...ids: string[]): Channel[] => ids.map((id) => p.channels.find((c) => c.id === id)!);

describe("rankChannels", () => {
  it("puts a form above a general inbox and a phone, and a problem-specific form above the general one", () => {
    const city = party("berkeley-311");
    const ranked = rankChannels(
      city,
      channels(city, "berkeley-311-phone", "berkeley-311-email", "berkeley-311-general-form", "berkeley-311-pothole-form"),
    );
    expect(ranked.map((c) => c.id)).toEqual([
      "berkeley-311-pothole-form",
      "berkeley-311-general-form",
      "berkeley-311-email",
      "berkeley-311-phone",
    ]);
  });

  it("puts an email named for the problem above a form", () => {
    const uc = party("uc-ehs-creeks");
    const ranked = rankChannels(uc, channels(uc, "uc-creeks-concern-form", "uc-creeks-email"));
    expect(ranked[0]!.id).toBe("uc-creeks-email");
  });

  it("puts text above phone", () => {
    const bart = party("bart-police");
    const ranked = rankChannels(bart, channels(bart, "bart-police-text", "bart-watch-app"));
    expect(ranked.map((c) => c.id)).toEqual(["bart-watch-app", "bart-police-text"]);
  });

  // Given the channels pickChannel would consider, it picks the same one on every routine route in the table.
  it.each(ROUTES.filter((route) => !route.emergency))("agrees with pickChannel on $problem / $context", (route) => {
    const p = party(route.party);
    const takes = (c: Channel) =>
      !c.unverified &&
      !c.emergencyLine &&
      !c.notFor?.includes(route.problem as ProblemKind) &&
      (c.problems === undefined || c.problems.includes(route.problem as ProblemKind));
    expect(rankChannels(p, p.channels.filter(takes))[0]).toBe(pickChannel(p, route.problem, false));
  });
});

describe("checkAnswer", () => {
  it("treats an unknown party as none fits", () => {
    expect(checkAnswer({ partyId: "berkeley-parks-and-rec", channelIds: ["x"], emergency: false })).toEqual({
      partyId: null,
      channelIds: [],
      emergency: false,
    });
    expect(checkAnswer({ partyId: NONE_FITS, channelIds: [], emergency: true }).partyId).toBeNull();
  });

  it("drops channel ids that don't exist, belong to another party, or are unverified", () => {
    const checked = checkAnswer({
      partyId: "solano-bid",
      channelIds: ["solano-bid-contact-form", "solano-bid-email", "berkeley-311-general-form", "made-up", "solano-bid-contact-form"],
      emergency: false,
    });
    expect(checked).toEqual({ partyId: "solano-bid", channelIds: ["solano-bid-contact-form"], emergency: false });
  });

  // The creeks "Report a Concern" page has no form (#53), so the lookup can never send a user there to fill one in.
  it("never offers the UC creeks page as an online portal, even when the lookup picks only that", () => {
    const checked = checkAnswer({ partyId: "uc-ehs-creeks", channelIds: ["uc-creeks-concern-form"], emergency: false });
    expect(checked.channelIds).toEqual([]);
    expect(chooseResponsibleParty(checked).channel.kind).not.toBe("form");
  });
});

describe("chooseResponsibleParty", () => {
  it("sends a problem no party fits to 311's general form, marked as a general route", () => {
    const choice = chooseResponsibleParty({ partyId: null, channelIds: [], emergency: false });
    expect(choice.party.id).toBe("berkeley-311");
    expect(choice.channel.id).toBe("berkeley-311-general-form");
    expect(choice.generalRoute).toBe(true);
  });

  it("sends an emergency no party fits to 911", () => {
    const choice = chooseResponsibleParty({ partyId: null, channelIds: [], emergency: true });
    expect(choice.channel.id).toBe("call-911");
    expect(choice.generalRoute).toBe(true);
  });

  it("picks the best of the model's channels by the channel rule", () => {
    const choice = chooseResponsibleParty({
      partyId: "berkeley-311",
      channelIds: ["berkeley-311-email", "berkeley-311-general-form", "berkeley-311-graffiti-form"],
      emergency: false,
    });
    expect(choice.channel.id).toBe("berkeley-311-graffiti-form");
    expect(choice.generalRoute).toBe(false);
  });

  it("never picks an emergency line for a routine report", () => {
    const choice = chooseResponsibleParty({
      partyId: "ebmud",
      channelIds: ["ebmud-emergency-phone", "ebmud-email"],
      emergency: false,
    });
    expect(choice.channel.id).toBe("ebmud-email");
  });

  it("uses the party's emergency line in an emergency, whatever channels the model named", () => {
    const choice = chooseResponsibleParty({ partyId: "ebmud", channelIds: ["ebmud-leak-form"], emergency: true });
    expect(choice.channel.id).toBe("ebmud-emergency-phone");
    expect(choice.emergency).toBe(true);
  });

  it("uses 911 in an emergency when the party's page labels no emergency line", () => {
    const choice = chooseResponsibleParty({ partyId: "pge", channelIds: ["pge-phone"], emergency: true });
    expect(choice.party.id).toBe("pge");
    expect(choice.channel.id).toBe("call-911");
  });

  it("falls back to the party's best general channel when none of the model's channels survives", () => {
    // AC Transit's form is only for stops and shelters, so the fallback is its general phone line.
    const choice = chooseResponsibleParty({ partyId: "ac-transit", channelIds: [], emergency: false });
    expect(choice.channel.id).toBe("ac-transit-phone");
    expect(choice.generalRoute).toBe(false);
  });

  it("drops a channel id the check let through only if it is routine, then falls back", () => {
    // UC Facilities' emergency line is its own channel, so the check keeps it, but a routine report never uses it.
    const choice = chooseResponsibleParty({
      partyId: "uc-facilities",
      channelIds: ["uc-facilities-emergency-phone"],
      emergency: false,
    });
    expect(choice.channel.id).toBe("uc-facilities-request-form");
  });
});
