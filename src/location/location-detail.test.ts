import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  describeLocation,
  findLocation,
  findRoughLocation,
  IN_FRONT_OF_METERS,
  LANDMARK_ACCURACY_METERS,
  MAX_LANDMARK_NAME_LENGTH,
  ROUGH_ACCURACY_METERS,
  type Reading,
} from "./location-detail.ts";
import { clearGeocodeCache, type ReverseGeocode } from "./nominatim.ts";

// Answers shaped like Nominatim's, from real lookups on 2026-11-24 at public places in Berkeley and San Francisco. Each sits at the matched thing's
// own position, so a reading taken right there is inside it.
const BART_STATION: ReverseGeocode = {
  name: "Downtown Berkeley",
  category: "railway",
  type: "station",
  address: {
    railway: "Downtown Berkeley",
    house_number: "2160",
    road: "Shattuck Avenue",
    neighbourhood: "Downtown Berkeley",
    city: "Berkeley",
  },
  latitude: 37.8701,
  longitude: -122.2681,
};
const PEDESTRIAN_ROAD: ReverseGeocode = {
  name: "Sather Road",
  category: "highway",
  type: "pedestrian",
  address: { road: "Sather Road", neighbourhood: "Southside", city: "Berkeley" },
  latitude: 37.8703,
  longitude: -122.2595,
};
const OFFICE: ReverseGeocode = {
  name: "",
  category: "building",
  type: "office",
  address: { house_number: "3017", road: "Telegraph Avenue", city: "Berkeley" },
  latitude: 37.8555,
  longitude: -122.2597,
};
// One building with several house numbers, as OpenStreetMap lists them.
const SEVERAL_NUMBERS: ReverseGeocode = {
  name: "",
  category: "building",
  type: "yes",
  address: { house_number: "2449;2454;2460;2464", road: "Telegraph Avenue", city: "Berkeley" },
  latitude: 37.8657,
  longitude: -122.2589,
};
const NAMED_BUILDING: ReverseGeocode = {
  name: "Doe Library",
  category: "building",
  type: "university",
  address: { building: "Doe Library", road: "Sather Road", city: "Berkeley" },
  latitude: 37.8722,
  longitude: -122.2593,
};
const NAME_SAYS_ITS_KIND: ReverseGeocode = {
  name: "César Chávez Dog Park",
  category: "leisure",
  type: "dog_park",
  address: { leisure: "César Chávez Dog Park", road: "Spinnaker Way", city: "Berkeley" },
  latitude: 37.879,
  longitude: -122.319,
};
// San Francisco, by the Ferry Building: FixFinder's location works outside Berkeley too.
const SAN_FRANCISCO: ReverseGeocode = {
  name: "",
  category: "amenity",
  type: "waste_basket",
  address: { house_number: "1", road: "Herb Caen Way...", quarter: "Financial District", city: "San Francisco" },
  latitude: 37.7955,
  longitude: -122.3937,
};
// A named thing with no street and no neighbourhood, shaped like Nominatim's answer in a large park.
const LANDMARK_ONLY: ReverseGeocode = {
  name: "Tilden Regional Park",
  category: "leisure",
  type: "park",
  address: { leisure: "Tilden Regional Park", city: "Berkeley" },
  latitude: 37.8936,
  longitude: -122.2445,
};
const AREA_ONLY: ReverseGeocode = {
  name: "Downtown Berkeley",
  category: "place",
  type: "neighbourhood",
  address: { neighbourhood: "Downtown Berkeley", city: "Berkeley" },
  latitude: 37.87,
  longitude: -122.268,
};

// The memorial at 2090 Kittredge Street (issue #100). Its name is an inscription nobody would use to say where they are.
// Shaped from what the location read on Dec 5; its category and type are inferred from the "memorial" it added.
const MEMORIAL: ReverseGeocode = {
  name: "Contribution Of The Citizens Of Berkeley To The Cause Of Education",
  category: "historic",
  type: "memorial",
  address: { historic: "Contribution Of The Citizens Of Berkeley To The Cause Of Education", house_number: "2090", road: "Kittredge Street", neighbourhood: "Downtown Berkeley", city: "Berkeley" },
  latitude: 37.8682,
  longitude: -122.2686,
};
// An information board by the library, from a real lookup on 2026-12-05. It is named for what it points to.
const INFORMATION_BOARD: ReverseGeocode = {
  name: "Berkeley Public Library",
  category: "information",
  type: "board",
  address: { information: "Berkeley Public Library", road: "Kittredge Street", neighbourhood: "Downtown Berkeley", city: "Berkeley" },
  latitude: 37.868214,
  longitude: -122.268766,
};

const EXACT = 10;
const ROUGH = ROUGH_ACCURACY_METERS + 1;
// One metre north is about 1 / 111,320 of a degree of latitude.
const METER = 1 / 111_320;

/** A reading at the matched thing itself, or `northMeters` north of it. */
function at(found: ReverseGeocode, accuracyMeters: number | null = EXACT, northMeters = 0): Reading {
  return { latitude: found.latitude! + northMeters * METER, longitude: found.longitude!, accuracyMeters };
}

describe("describeLocation", () => {
  it("names a landmark with its kind, its street address, and the city", () => {
    expect(describeLocation(BART_STATION, at(BART_STATION))).toBe(
      "Downtown Berkeley station, 2160 Shattuck Avenue, Berkeley",
    );
  });

  it("leaves the kind off a name that already says it", () => {
    expect(describeLocation(NAME_SAYS_ITS_KIND, at(NAME_SAYS_ITS_KIND))).toBe(
      "César Chávez Dog Park, Spinnaker Way, Berkeley",
    );
  });

  it("leaves the kind off a named building", () => {
    expect(describeLocation(NAMED_BUILDING, at(NAMED_BUILDING))).toBe("Doe Library, Sather Road, Berkeley");
  });

  it("gives a street address when nothing named is there", () => {
    expect(describeLocation(OFFICE, at(OFFICE))).toBe("3017 Telegraph Avenue, Berkeley");
  });

  it("gives only the first of several house numbers", () => {
    expect(describeLocation(SEVERAL_NUMBERS, at(SEVERAL_NUMBERS))).toBe("2449 Telegraph Avenue, Berkeley");
  });

  it("says In front of when the phone is outside the matched building", () => {
    expect(describeLocation(OFFICE, at(OFFICE, EXACT, IN_FRONT_OF_METERS + 5))).toBe(
      "In front of 3017 Telegraph Avenue, Berkeley",
    );
  });

  it("does not say In front of when the phone is at the building", () => {
    expect(describeLocation(OFFICE, at(OFFICE, EXACT, IN_FRONT_OF_METERS - 5))).toBe(
      "3017 Telegraph Avenue, Berkeley",
    );
  });

  it("says In front of only when the gap is bigger than the reading could be off", () => {
    const accuracy = 40;
    expect(describeLocation(OFFICE, at(OFFICE, accuracy, accuracy - 5))).toBe("3017 Telegraph Avenue, Berkeley");
    expect(describeLocation(OFFICE, at(OFFICE, accuracy, accuracy + 5))).toBe(
      "In front of 3017 Telegraph Avenue, Berkeley",
    );
  });

  it("names a landmark only when the reading is accurate enough to put the phone at it", () => {
    expect(describeLocation(BART_STATION, at(BART_STATION, LANDMARK_ACCURACY_METERS))).toBe(
      "Downtown Berkeley station, 2160 Shattuck Avenue, Berkeley",
    );
    expect(describeLocation(BART_STATION, at(BART_STATION, LANDMARK_ACCURACY_METERS + 1))).toBe(
      "2160 Shattuck Avenue, Berkeley",
    );
  });

  it("does not count a road's own name as a landmark", () => {
    expect(describeLocation(PEDESTRIAN_ROAD, at(PEDESTRIAN_ROAD))).toBe("Sather Road, Berkeley");
  });

  it("leaves out a memorial and reads as the address", () => {
    expect(describeLocation(MEMORIAL, at(MEMORIAL))).toBe("2090 Kittredge Street, Berkeley");
  });

  it("leaves out a memorial or plaque even with a short name, and keeps other historic things", () => {
    const historic = (type: string): ReverseGeocode => ({ ...MEMORIAL, name: "Founders Rock", type, address: { road: "Kittredge Street", city: "Berkeley" } });
    expect(describeLocation(historic("memorial"), at(MEMORIAL))).toBe("Kittredge Street, Berkeley");
    expect(describeLocation(historic("plaque"), at(MEMORIAL))).toBe("Kittredge Street, Berkeley");
    expect(describeLocation(historic("monument"), at(MEMORIAL))).toBe("Founders Rock monument, Kittredge Street, Berkeley");
  });

  it("leaves out an information board, which is named for what it points to", () => {
    expect(describeLocation(INFORMATION_BOARD, at(INFORMATION_BOARD))).toBe("Kittredge Street, Berkeley");
  });

  it("leaves out a name too long to read at a glance, and keeps one right at the limit", () => {
    const park = (name: string): ReverseGeocode => ({ ...NAME_SAYS_ITS_KIND, name, type: "park", address: { road: "Center Street", city: "Berkeley" } });
    const atLimit = "Martin Luther King Jr. Civic Center Park";
    expect(atLimit).toHaveLength(MAX_LANDMARK_NAME_LENGTH);
    expect(describeLocation(park(atLimit), at(NAME_SAYS_ITS_KIND))).toBe(`${atLimit}, Center Street, Berkeley`);
    expect(describeLocation(park(`${atLimit}s`), at(NAME_SAYS_ITS_KIND))).toBe("Center Street, Berkeley");
  });

  it("works outside Berkeley", () => {
    expect(describeLocation(SAN_FRANCISCO, at(SAN_FRANCISCO))).toBe("1 Herb Caen Way..., San Francisco");
  });

  it("says Near and names only the street when the reading is rough", () => {
    expect(describeLocation(BART_STATION, at(BART_STATION, ROUGH))).toBe("Near Shattuck Avenue, Berkeley");
    expect(describeLocation(OFFICE, at(OFFICE, ROUGH, 40))).toBe("Near Telegraph Avenue, Berkeley");
  });

  it("treats a reading right at the line as exact", () => {
    expect(describeLocation(OFFICE, at(OFFICE, ROUGH_ACCURACY_METERS))).toBe("3017 Telegraph Avenue, Berkeley");
  });

  it("treats a reading of unknown accuracy as exact", () => {
    expect(describeLocation(OFFICE, at(OFFICE, null))).toBe("3017 Telegraph Avenue, Berkeley");
  });

  it("falls back to Near the neighbourhood when there is no street", () => {
    expect(describeLocation(AREA_ONLY, at(AREA_ONLY))).toBe("Near Downtown Berkeley, Berkeley");
  });

  it("names a landmark alone when there is no street", () => {
    expect(describeLocation(LANDMARK_ONLY, at(LANDMARK_ONLY))).toBe("Tilden Regional Park, Berkeley");
  });

  it("says Near a landmark when the reading is too rough and there is no street or neighbourhood", () => {
    expect(describeLocation(LANDMARK_ONLY, at(LANDMARK_ONLY, ROUGH))).toBe("Near Tilden Regional Park, Berkeley");
    expect(describeLocation(LANDMARK_ONLY, at(LANDMARK_ONLY, LANDMARK_ACCURACY_METERS + 1))).toBe(
      "Near Tilden Regional Park, Berkeley",
    );
  });

  it("gives nothing when there is nothing a person would recognize", () => {
    const reading = { latitude: 37.86, longitude: -122.34, accuracyMeters: EXACT };
    expect(describeLocation(null, reading)).toBeNull();
    const ocean = { name: "", category: "", type: "", address: { country: "United States" }, latitude: null, longitude: null };
    expect(describeLocation(ocean, reading)).toBeNull();
  });
});

describe("findLocation", () => {
  const position = { latitude: 37.87012, longitude: -122.26812, accuracyMeters: EXACT };

  beforeEach(() => clearGeocodeCache());
  afterEach(() => vi.unstubAllGlobals());

  // Nominatim's own shape: the matched thing's position comes as text under lat and lon.
  function answerWith(found: ReverseGeocode | { error: string }) {
    const body =
      "error" in found
        ? found
        : { ...found, lat: String(found.latitude), lon: String(found.longitude), latitude: undefined, longitude: undefined };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  it("returns the location and the location detail, with landmarks", async () => {
    answerWith(BART_STATION);
    const found = await findLocation(position);
    expect(found.location).toBe("Downtown Berkeley station, 2160 Shattuck Avenue, Berkeley");
    expect(found.detail).toEqual({
      latitude: 37.87012,
      longitude: -122.26812,
      accuracyMeters: EXACT,
      address: BART_STATION.address,
      landmarks: ["Downtown Berkeley station"],
    });
  });

  it("reads the matched thing's position from Nominatim's text", async () => {
    // The phone is about 30 m north of the office, so the location says In front of.
    answerWith(OFFICE);
    const found = await findLocation({ latitude: OFFICE.latitude! + 30 * METER, longitude: OFFICE.longitude!, accuracyMeters: EXACT });
    expect(found.location).toBe("In front of 3017 Telegraph Avenue, Berkeley");
  });

  it("leaves landmarks out of the detail when the reading is rough", async () => {
    answerWith(BART_STATION);
    const found = await findLocation({ ...position, accuracyMeters: ROUGH });
    expect(found.detail.landmarks).toEqual([]);
  });

  it("leaves a memorial out of the location and the detail's landmarks", async () => {
    answerWith(MEMORIAL);
    const found = await findLocation(at(MEMORIAL));
    expect(found.location).toBe("2090 Kittredge Street, Berkeley");
    expect(found.detail.landmarks).toEqual([]);
  });

  it("asks Nominatim for the position rounded to about 11 m, and reuses the answer for the same position", async () => {
    const fetchMock = answerWith(OFFICE);
    await findLocation(position);
    await findLocation({ ...position, latitude: 37.87014 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const url = new URL(fetchMock.mock.calls[0]![0] as string);
    expect(url.origin + url.pathname).toBe("https://nominatim.openstreetmap.org/reverse");
    expect(url.searchParams.get("lat")).toBe("37.8701");
    expect(url.searchParams.get("lon")).toBe("-122.2681");
  });

  it("keeps the exact position when Nominatim cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const found = await findLocation(position);
    expect(found.location).toBeNull();
    expect(found.detail).toEqual({ ...position, address: null, landmarks: [] });
  });

  it("keeps the exact position when Nominatim has nothing there", async () => {
    answerWith({ error: "Unable to geocode" });
    const found = await findLocation(position);
    expect(found.location).toBeNull();
    expect(found.detail.address).toBeNull();
  });

  it("keeps the exact position when Nominatim answers with an error status", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("busy", { status: 503 })));
    const found = await findLocation(position);
    expect(found.location).toBeNull();
  });
});

describe("findRoughLocation", () => {
  beforeEach(() => clearGeocodeCache());
  afterEach(() => vi.unstubAllGlobals());

  it("puts Near you's rounded position into words, always rough: the street, never a house number or landmark", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ...BART_STATION, lat: String(BART_STATION.latitude), lon: String(BART_STATION.longitude) }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    // An exact reading right at the station still reads rough: Near you only has it rounded to about 100 m.
    expect(await findRoughLocation({ latitude: 37.87012, longitude: -122.26812 })).toBe("Near Shattuck Avenue, Berkeley");
    // Nominatim gets the rounded position, the same one the feed sorts by, not the exact one.
    expect(String(fetchMock.mock.calls[0]![0])).toContain("lat=37.8700&lon=-122.2680");
  });

  it("is null when Nominatim can't be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    expect(await findRoughLocation({ latitude: 37.87012, longitude: -122.26812 })).toBeNull();
  });
});

