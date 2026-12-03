import { describe, expect, it, vi } from "vitest";
import type { LocationDetail } from "../location/location-detail.ts";
import { checkAnswer, chooseResponsibleParty } from "../routing/responsible-party.ts";
import { findResponsiblePartyFor, inBerkeley, sourceName, standInAnswer, toLookupResponse } from "./find-responsible-party.ts";

const BERKELEY: LocationDetail = {
  latitude: 37.8716,
  longitude: -122.2727,
  accuracyMeters: 8,
  address: { house_number: "2160", road: "Shattuck Avenue", city: "Berkeley", state: "California" },
  landmarks: [],
};
const OAKLAND: LocationDetail = { ...BERKELEY, address: { road: "Alcatraz Avenue", city: "Oakland", state: "California" } };
const PHOTO = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], { type: "image/jpeg" });

function workerAnswering(body: unknown, status = 200) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status }));
}

describe("inBerkeley", () => {
  it("is true when the city is Berkeley", () => {
    expect(inBerkeley(BERKELEY)).toBe(true);
  });

  it("is false when the address names another city", () => {
    expect(inBerkeley(OAKLAND)).toBe(false);
    expect(inBerkeley({ ...BERKELEY, address: { road: "64th Street", city: "Emeryville" } })).toBe(false);
    expect(inBerkeley({ ...BERKELEY, address: { road: "Solano Avenue", town: "Albany" } })).toBe(false);
  });

  it("is false for a Berkeley in another state", () => {
    expect(inBerkeley({ ...BERKELEY, address: { city: "Berkeley", state: "Missouri" } })).toBe(false);
  });

  it("can't tell, so carries on, when there is no address or no city", () => {
    expect(inBerkeley({ ...BERKELEY, address: null })).toBeNull();
    expect(inBerkeley({ ...BERKELEY, address: { road: "Wildcat Gorge Trail", county: "Contra Costa County" } })).toBeNull();
  });
});

describe("findResponsiblePartyFor", () => {
  it("stops outside Berkeley without asking the Worker", async () => {
    const fetchImpl = workerAnswering({});
    const answer = await findResponsiblePartyFor(
      { photo: PHOTO, description: "Pothole", location: OAKLAND },
      { fetchImpl },
    );
    expect(answer).toEqual({ outsideBerkeley: true });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("sends the photo, description, and location detail, and names the party, its source, and the best channel", async () => {
    const fetchImpl = workerAnswering({
      partyId: "berkeley-311",
      channelIds: ["berkeley-311-general-form", "berkeley-311-pothole-form"],
      emergency: false,
    });
    const answer = await findResponsiblePartyFor(
      { photo: PHOTO, description: "Pothole", location: BERKELEY },
      { baseUrl: "https://preview.example", fetchImpl },
    );
    expect(answer).toEqual({
      responsibleParty: "City of Berkeley 311 (Report & Pay)",
      source: { name: "berkeleyca.gov", url: "https://berkeleyca.gov/city-services/report-pay" },
      channel: { id: "berkeley-311-pothole-form", kind: "form", value: "https://berkeleyca.qscend.com/311/request/add?typeId=631" },
      emergency: false,
      generalRoute: false,
      placeholder: false,
    });
    const [url, init] = fetchImpl.mock.calls[0]! as unknown as [string, RequestInit];
    expect(url).toBe("https://preview.example/api/find-responsible-party");
    const form = init.body as FormData;
    expect(form.get("description")).toBe("Pothole");
    expect(JSON.parse(form.get("location") as string)).toEqual(BERKELEY);
    expect(form.get("photo")).toBeInstanceOf(Blob);
  });

  it("points to 311's general form, marked as a general route, when no party fits", async () => {
    const answer = await findResponsiblePartyFor(
      { photo: PHOTO, description: "Pothole", location: BERKELEY },
      { fetchImpl: workerAnswering({ partyId: null, channelIds: [], emergency: false }) },
    );
    expect(answer).toMatchObject({
      responsibleParty: "City of Berkeley 311 (Report & Pay)",
      channel: { id: "berkeley-311-general-form" },
      generalRoute: true,
    });
  });

  it("treats ids the table doesn't have as none fits", async () => {
    const answer = await findResponsiblePartyFor(
      { photo: PHOTO, description: "Pothole", location: BERKELEY },
      { fetchImpl: workerAnswering({ partyId: "oakland-public-works", channelIds: ["oakland-form"], emergency: false }) },
    );
    expect(answer).toMatchObject({ channel: { id: "berkeley-311-general-form" }, generalRoute: true });
  });

  it("asks the Worker when the address can't say whether it is Berkeley", async () => {
    const fetchImpl = workerAnswering({ partyId: "ebrpd", channelIds: ["ebrpd-park-watch-form"], emergency: false });
    const answer = await findResponsiblePartyFor(
      { photo: PHOTO, description: "Trail washout", location: { ...BERKELEY, address: null } },
      { fetchImpl },
    );
    expect(answer).toMatchObject({ responsibleParty: "East Bay Regional Park District", generalRoute: false });
  });

  it("throws when the Worker refuses or answers in the wrong shape, so the flow says the lookup didn't work", async () => {
    const request = { photo: PHOTO, description: "Pothole", location: BERKELEY };
    await expect(findResponsiblePartyFor(request, { fetchImpl: workerAnswering({ error: "busy" }, 429) })).rejects.toThrow();
    await expect(
      findResponsiblePartyFor(request, { fetchImpl: workerAnswering({ party: "Berkeley Public Works" }) }),
    ).rejects.toThrow();
  });
});

describe("standInAnswer", () => {
  it("is sample output from the routing table", () => {
    expect(standInAnswer()).toMatchObject({
      responsibleParty: "City of Berkeley 311 (Report & Pay)",
      channel: { id: "berkeley-311-pothole-form" },
      placeholder: true,
      generalRoute: false,
    });
  });
});

describe("toLookupResponse", () => {
  const choose = (partyId: string, channelId: string) =>
    toLookupResponse(chooseResponsibleParty(checkAnswer({ partyId, channelIds: [channelId], emergency: false })));

  it("carries what the party's own page needs from the user, for the portal handoff", () => {
    expect(choose("uc-facilities", "uc-facilities-request-form").channel).toEqual({
      id: "uc-facilities-request-form",
      kind: "form",
      value: "https://facilities.berkeley.edu/operating-units/customer-service-center/maintenance-requests",
      onThePage: "Scroll down and tap “Submit a service request”. It may ask for a Google sign-in.",
    });
  });

  it("leaves it out when the page needs nothing special", () => {
    expect(choose("berkeley-311", "berkeley-311-pothole-form").channel).toEqual({
      id: "berkeley-311-pothole-form",
      kind: "form",
      value: "https://berkeleyca.qscend.com/311/request/add?typeId=631",
    });
  });
});

describe("sourceName", () => {
  it("names the site", () => {
    expect(sourceName("https://www.ebparks.org/public-safety/incident/park-watch-report")).toBe("ebparks.org");
  });
});
