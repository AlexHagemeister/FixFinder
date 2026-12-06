// Messages for Home when a run stops early. Each says what happened and what to do next (Nielsen 9).
// A denied location does not use these: it opens the Location needed screen, where Ask again keeps the photo.
export const NOTICES = {
  notAPhoto: "That file is not a photo, so FixFinder stopped. Tap the camera button to try again.",
  locationFailed: "FixFinder could not find your location, so it stopped. Tap the camera button to try again.",
  locationUnsupported: "This browser cannot share your location with FixFinder, so it stopped.",
} as const;
