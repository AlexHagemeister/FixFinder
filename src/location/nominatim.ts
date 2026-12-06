// Turns a position into place names with Nominatim, OpenStreetMap's free reverse lookup. This is the only file that
// knows which service FixFinder uses, so swapping it (for Google's, say) changes this file alone.
//
// Nominatim's usage policy (https://operations.osmfoundation.org/policies/nominatim/) allows a moderate number of users,
// at most one lookup a second. Most lookups are ones the user starts: taking a photo for a report, or Use my location.
// One is not: when the user has already allowed location, opening any page looks up roughly where they are, for the
// line under Home's Near you (feed-location.ts, which RabbleSession runs around every page). That runs once per change
// of rough position (about 100 m) in a page's life, not on every page the user opens, and the cache below reuses the
// answer. The phone calls Nominatim directly: the browser's Referer names FixFinder, which the policy accepts in place of
// a custom User-Agent. Result credits OpenStreetMap, as it also asks.

const ENDPOINT = "https://nominatim.openstreetmap.org/reverse";

/** How long FixFinder waits for an answer before carrying on without one. */
export const GEOCODE_TIMEOUT_MS = 5_000;

/** What Nominatim knows about a position, cut down to what FixFinder uses. */
export interface ReverseGeocode {
  /** The name of the thing there, like "Downtown Berkeley" (a station) or "Sather Road". Empty when unnamed. */
  name: string;
  /** OpenStreetMap's kind of thing, like "railway", "highway", or "building". */
  category: string;
  /** The finer kind within the category, like "station" or "pedestrian". */
  type: string;
  /** Address parts under OpenStreetMap's keys: house_number, road, neighbourhood, city, postcode, and so on. */
  address: Record<string, string>;
  /** Where the thing Nominatim matched is (a building's middle, say), which can differ from the phone's position. */
  latitude: number | null;
  longitude: number | null;
}

// Coordinates rounded to 4 decimals (about 11 m) count as one position, so a retake from the same place reuses the answer, as
// the usage policy asks, instead of asking again. The rounded position is also what goes to Nominatim, so the answer a
// retake reuses is exactly the one it would get.
const cache = new Map<string, ReverseGeocode | null>();

/** Forgets every answer. Tests use it so one test's answer does not leak into the next. */
export function clearGeocodeCache() {
  cache.clear();
}

/**
 * What Nominatim knows about the position, or null when it has nothing there (the open ocean, say).
 * Throws when it cannot be reached or does not answer within GEOCODE_TIMEOUT_MS.
 */
export async function reverseGeocode(latitude: number, longitude: number): Promise<ReverseGeocode | null> {
  const lat = latitude.toFixed(4);
  const lon = longitude.toFixed(4);
  const key = `${lat},${lon}`;
  if (cache.has(key)) return cache.get(key)!;

  // zoom 18 asks for the most detailed answer: a building or address, not just the street or neighbourhood.
  const url = `${ENDPOINT}?format=jsonv2&addressdetails=1&zoom=18&lat=${lat}&lon=${lon}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(GEOCODE_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`Nominatim answered ${response.status}`);
  const body = (await response.json()) as Partial<Omit<ReverseGeocode, "latitude" | "longitude">> & {
    error?: string;
    lat?: string;
    lon?: string;
  };

  // Nominatim says "Unable to geocode" when nothing is there. That is an answer, so it is remembered too.
  const result: ReverseGeocode | null = body.error
    ? null
    : {
        name: body.name ?? "",
        category: body.category ?? "",
        type: body.type ?? "",
        address: body.address ?? {},
        // Nominatim sends these as text.
        latitude: body.lat !== undefined && Number.isFinite(Number(body.lat)) ? Number(body.lat) : null,
        longitude: body.lon !== undefined && Number.isFinite(Number(body.lon)) ? Number(body.lon) : null,
      };
  cache.set(key, result);
  return result;
}
