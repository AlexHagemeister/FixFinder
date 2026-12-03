// The lookup: from a photo, its description, and where the problem is, find the problem's responsible party.
//
// Real or stand-in, like the photo reader: the live app, branch previews, and `bun run dev:real-ai` use the real
// lookup (find-responsible-party.ts), which checks the location is in Berkeley and then asks the Worker's
// /api/find-responsible-party. `bun run dev` uses a stand-in that makes no network or AI calls and answers with sample
// output from the routing table. The description comes from the photo reader (describe-photo.ts), not from here.

import type { LocationDetail } from "../location/location-detail.ts";
import type { ChannelKind } from "../routing/berkeley-routing.ts";
import { USE_REAL_PHOTO_READER } from "./describe-photo.ts";
import { findResponsiblePartyFor, inBerkeley, standInAnswer } from "./find-responsible-party.ts";
import { shrinkPhoto } from "./shrink-photo.ts";

/** What the app sends to the lookup. */
export interface LookupRequest {
  /** The photo the user took, as the camera returned it. */
  photo: Blob;
  /** The description of the problem, from the photo reader or typed by the user, like "Overflowing trash can". */
  description: string;
  /** Where the problem is: the exact position, how accurate it is, the address parts, and landmarks there. */
  location: LocationDetail;
}

/** Where FixFinder's answer about the responsible party came from, so the user can check it (VISION invariant 4). */
export interface LookupSource {
  /** Who published the source and which page it is, in words a person reads. */
  name: string;
  url: string;
}

/** The reporting channel FixFinder picked: how the responsible party takes this report. */
export interface LookupChannel {
  /** The channel's id in the routing table. */
  id: string;
  kind: ChannelKind;
  /** The address, link, number, or app name. */
  value: string;
  /** Online portals only: what the user has to do on the page the link opens, when it needs something special. */
  onThePage?: string;
}

/** What the lookup sends back when it found a responsible party. */
export interface LookupResponse {
  /** The responsible party by its public name, like "Berkeley Public Works". */
  responsibleParty: string;
  source: LookupSource;
  channel: LookupChannel;
  /** True when FixFinder read the problem as an emergency, so the channel is an emergency line or 911. */
  emergency: boolean;
  /** True when no party fit and the report goes to City of Berkeley 311's general form, not a specific match. */
  generalRoute: boolean;
  /** True when the answer is sample output and not a real lookup. The Result screen says so. */
  placeholder: boolean;
}

/** What the lookup sends back when the location is outside Berkeley. FixFinder covers Berkeley only for now. */
export interface OutsideBerkeley {
  outsideBerkeley: true;
}

/** How long the stand-in pretends to work, so Result's Responsible party row shows its spinner. */
export const PLACEHOLDER_DELAY_MS = 1200;

export async function lookup(request: LookupRequest): Promise<LookupResponse | OutsideBerkeley> {
  if (!USE_REAL_PHOTO_READER) {
    await new Promise((resolve) => setTimeout(resolve, PLACEHOLDER_DELAY_MS));
    // The Berkeley check is free and runs on the phone, so the stand-in makes it too, as the real lookup does.
    if (inBerkeley(request.location) === false) return { outsideBerkeley: true };
    return standInAnswer();
  }
  // The same shrunk photo the photo reader gets: 1024 px on its long side.
  const photo = await shrinkPhoto(request.photo);
  return findResponsiblePartyFor({ ...request, photo });
}
