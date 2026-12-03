import { describe, expect, it } from "vitest";
import { CALL_911, PARTIES, ROUTES, type Channel, type Party } from "./berkeley-routing.ts";
import { TEST_CASES } from "./berkeley-test-cases.ts";
import { pickChannel } from "./channel-rule.ts";

const parties: readonly Party[] = PARTIES;
const partyById = new Map(parties.map((p) => [p.id, p]));
const allChannels: Channel[] = [CALL_911, ...parties.flatMap((p) => p.channels)];

function channelOf(party: Party, channelId: string): Channel | undefined {
  return channelId === CALL_911.id ? CALL_911 : party.channels.find((c) => c.id === channelId);
}

describe("the routing table", () => {
  it("gives every party and channel a unique id and a source URL", () => {
    expect(new Set(parties.map((p) => p.id)).size).toBe(parties.length);
    expect(new Set(allChannels.map((c) => c.id)).size).toBe(allChannels.length);
    for (const item of [...parties, ...allChannels]) {
      expect(item.source, item.id).toMatch(/^https:\/\//);
    }
  });

  // The portal handoff shows this on a phone as one numbered step, so it stays short and reads as a sentence.
  it("keeps every step for a party's own page short, a full sentence, and only on online portals", () => {
    const withStep = allChannels.filter((c) => c.onThePage !== undefined);
    expect(withStep.length).toBeGreaterThan(0);
    for (const channel of withStep) {
      expect(channel.kind, channel.id).toBe("form");
      expect(channel.onThePage!.length, channel.id).toBeLessThanOrEqual(90);
      expect(channel.onThePage, channel.id).toMatch(/^[A-Z].*\.$/);
    }
    // UC Facilities' link opens an information page with no form on it, so its step has to say where to tap (#56).
    expect(allChannels.find((c) => c.id === "uc-facilities-request-form")?.onThePage).toBe(
      "Scroll down and tap “Submit a service request”. It may ask for a Google sign-in.",
    );
    // A Berkeley 311 link opens straight on its form, so it has nothing special to say.
    expect(allChannels.find((c) => c.id === "berkeley-311-pothole-form")?.onThePage).toBeUndefined();
  });

  it.each(ROUTES.map((r) => [`${r.problem} on ${r.context}`, r] as const))(
    "routes %s to a channel the rule picks",
    (_, route) => {
      const party = partyById.get(route.party);
      expect(party, route.party).toBeDefined();
      expect(channelOf(party!, route.channel), route.channel).toBeDefined();
      expect(pickChannel(party!, route.problem, route.emergency)?.id).toBe(route.channel);
    },
  );

  it("has one route per kind of problem and context", () => {
    const keys = ROUTES.map((r) => `${r.problem}|${r.context}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("the Berkeley test cases", () => {
  it.each(TEST_CASES.map((c) => [c.id, c] as const))("case %s matches the routing table", (_, testCase) => {
    if (testCase.expectedParty === "out_of_bounds") {
      expect(testCase.context).toBeNull();
      expect(testCase.expectedChannel).toBeNull();
      return;
    }
    const party = partyById.get(testCase.expectedParty);
    expect(party, testCase.expectedParty).toBeDefined();
    expect(testCase.expectedChannel).not.toBeNull();
    expect(channelOf(party!, testCase.expectedChannel!), testCase.expectedChannel!).toBeDefined();
    expect(pickChannel(party!, testCase.problem, testCase.emergency)?.id).toBe(testCase.expectedChannel);

    const route = ROUTES.find((r) => r.problem === testCase.problem && r.context === testCase.context);
    expect(route, `route for ${testCase.problem} on ${testCase.context}`).toBeDefined();
    expect({ party: route!.party, channel: route!.channel, emergency: route!.emergency }).toEqual({
      party: testCase.expectedParty,
      channel: testCase.expectedChannel,
      emergency: testCase.emergency,
    });
  });

  it("keeps Brian's numbering, with case 19 split in two", () => {
    expect(TEST_CASES.map((c) => c.id)).toEqual([
      ...Array.from({ length: 18 }, (_, i) => String(i + 1)),
      "19a",
      "19b",
      ...Array.from({ length: 6 }, (_, i) => String(i + 20)),
    ]);
  });

  // A rough box around Berkeley and its edges (Oakland, Emeryville, Albany, Tilden), so a typo in a position shows up.
  it.each(TEST_CASES.map((testCase) => [testCase.id, testCase] as const))(
    "puts case %s's position in the Berkeley area",
    (_id, testCase) => {
      const { latitude, longitude } = testCase.position;
      expect(latitude).toBeGreaterThan(37.83);
      expect(latitude).toBeLessThan(37.91);
      expect(longitude).toBeGreaterThan(-122.32);
      expect(longitude).toBeLessThan(-122.23);
    },
  );
});

describe("the channel rule", () => {
  const party = (channels: Channel[]): Party => ({ id: "p", name: "P", handles: "", source: "https://x", sheetRow: 0, channels });
  const ch = (id: string, kind: Channel["kind"], extra: Partial<Channel> = {}): Channel => ({ id, kind, value: id, for: "", source: "https://x", ...extra });

  it("orders named email, form, general email, text, phone", () => {
    const channels = [
      ch("phone", "phone"),
      ch("text", "text"),
      ch("general", "email", { namedForProblem: false }),
      ch("form", "form"),
      ch("named", "email", { namedForProblem: true }),
    ];
    const order: string[] = [];
    let rest = channels;
    while (rest.length > 0) {
      const picked = pickChannel(party(rest), "pothole", false)!;
      order.push(picked.id);
      rest = rest.filter((c) => c !== picked);
    }
    expect(order).toEqual(["named", "form", "general", "text", "phone"]);
  });

  it("never picks an unverified channel, and prefers a form for this problem over a general one", () => {
    const p = party([ch("general-form", "form"), ch("pothole-form", "form", { problems: ["pothole"] }), ch("bad", "email", { namedForProblem: true, unverified: true })]);
    expect(pickChannel(p, "pothole", false)?.id).toBe("pothole-form");
    expect(pickChannel(p, "graffiti", false)?.id).toBe("general-form");
  });

  it("uses the party's own emergency line in an emergency, otherwise 911", () => {
    expect(pickChannel(party([ch("line", "phone", { emergencyLine: true })]), "pothole", true)?.id).toBe("line");
    expect(pickChannel(party([ch("form", "form")]), "pothole", true)?.id).toBe("call-911");
  });
});
