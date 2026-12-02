// From the AI lookup's answer to the responsible party and reporting channel FixFinder names (#26).
//
// The model answers with ids only: a party id (or "none"), the ids of that party's channels that fit the problem, and
// whether it is an emergency. Code checks every id against the routing table and picks the channel with the channel
// rule, so nothing the model writes reaches the screen. Pure (no network, no DOM): the Worker, the app, and
// scripts/try-lookup.ts all use it.

import { CALL_911, PARTIES, type Channel, type Party } from "./berkeley-routing.ts";
import { rankChannels } from "./channel-rule.ts";

/** The party id the model gives when no party in the table fits. */
export const NONE_FITS = "none";

/** Where a report goes when no party fits: City of Berkeley 311's general form, marked as a general route. */
export const GENERAL_ROUTE = { party: "berkeley-311", channel: "berkeley-311-general-form" } as const;

const parties: readonly Party[] = PARTIES;

/** What the model answers, before any id is checked. */
export interface PartyAnswer {
  partyId: string;
  channelIds: readonly string[];
  emergency: boolean;
}

/** The answer with every id checked against the routing table. `partyId` is null when no party fits. */
export interface CheckedAnswer {
  partyId: string | null;
  channelIds: string[];
  emergency: boolean;
}

/**
 * Checks the model's ids against the table. An unknown party counts as none fits. A channel id is dropped when it does
 * not exist, belongs to another party, or is unverified. Duplicates go too.
 */
export function checkAnswer(answer: PartyAnswer): CheckedAnswer {
  const party = parties.find((p) => p.id === answer.partyId);
  if (!party) return { partyId: null, channelIds: [], emergency: answer.emergency };
  const channelIds = [...new Set(answer.channelIds)].filter((id) =>
    party.channels.some((channel) => channel.id === id && !channel.unverified),
  );
  return { partyId: party.id, channelIds, emergency: answer.emergency };
}

/** The responsible party and reporting channel FixFinder names. */
export interface ResponsiblePartyChoice {
  party: Party;
  channel: Channel;
  emergency: boolean;
  /** True when no party fit and the report goes to 311's general form: a general route, not a specific match. */
  generalRoute: boolean;
}

function generalRoute(emergency: boolean): ResponsiblePartyChoice {
  const party = parties.find((p) => p.id === GENERAL_ROUTE.party)!;
  const channel = emergency ? CALL_911 : party.channels.find((c) => c.id === GENERAL_ROUTE.channel)!;
  return { party, channel, emergency, generalRoute: true };
}

const routine = (channel: Channel) => !channel.unverified && !channel.emergencyLine;

/**
 * The party and channel for a checked answer.
 * - No party fits: 311's general form, marked as a general route (911 if it is an emergency).
 * - Emergency: the party's own emergency line if its page labels one, otherwise 911, as `pickChannel` does. The
 *   model's channel ids are not used.
 * - Routine: the best of the model's channels by the channel rule, never an emergency line. If none of them survives,
 *   the best of the party's general channels (those not limited to certain problems), and failing that the general route.
 */
export function chooseResponsibleParty(answer: CheckedAnswer): ResponsiblePartyChoice {
  const party = parties.find((p) => p.id === answer.partyId);
  if (!party) return generalRoute(answer.emergency);

  if (answer.emergency) {
    const line = party.channels.find((c) => c.emergencyLine && !c.unverified) ?? CALL_911;
    return { party, channel: line, emergency: true, generalRoute: false };
  }

  const picked = party.channels.filter((c) => answer.channelIds.includes(c.id) && routine(c));
  const general = party.channels.filter((c) => routine(c) && c.problems === undefined);
  const channel = rankChannels(party, picked)[0] ?? rankChannels(party, general)[0];
  if (!channel) return generalRoute(false);
  return { party, channel, emergency: false, generalRoute: false };
}
