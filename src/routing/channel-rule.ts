// The channel rule from the #29 sheet: which of a party's reporting channels FixFinder uses for a kind of problem.
// Pure: it reads only the channels' own fields, never the routes, so the test can check the routes against it.
//
// Routine: an email the party names for this kind of problem > an official online form or app (handoff: open the link,
// copy the drafted text) > a general inbox > text > phone. Unverified channels are never picked. Within a step, a
// channel for this kind of problem beats one for anything, then table order decides.
// Emergencies: the party's own line where its page labels one emergency, urgent, dispatch, or 24/7; otherwise 911.

import { CALL_911, type Channel, type Party, type ProblemKind } from "./berkeley-routing.ts";

function takes(channel: Channel, problem: ProblemKind): boolean {
  if (channel.notFor?.includes(problem)) return false;
  return channel.problems === undefined || channel.problems.includes(problem);
}

function step(channel: Channel): number {
  switch (channel.kind) {
    case "email":
      return channel.namedForProblem ? 0 : 2;
    case "form":
    case "app":
      return 1;
    case "text":
      return 3;
    case "phone":
      return 4;
  }
}

export function pickChannel(party: Party, problem: ProblemKind, emergency: boolean): Channel | undefined {
  if (emergency) {
    return party.channels.find((c) => c.emergencyLine && !c.unverified && takes(c, problem)) ?? CALL_911;
  }
  const candidates = party.channels.filter((c) => !c.unverified && !c.emergencyLine && takes(c, problem));
  return candidates
    .map((channel, order) => ({ channel, order }))
    .sort(
      (a, b) =>
        step(a.channel) - step(b.channel) ||
        Number(a.channel.problems === undefined) - Number(b.channel.problems === undefined) ||
        a.order - b.order,
    )[0]?.channel;
}

/**
 * Ranks channels a party already chose for a problem (the AI lookup's pick, #26) by the same rule as `pickChannel`,
 * best first: the step above, then a channel with a `problems` list (problem-specific) before a general one, then
 * table order. It does not filter: the caller drops unverified, emergency, and other parties' channels first.
 */
export function rankChannels(party: Party, channels: readonly Channel[]): Channel[] {
  const order = (channel: Channel) => party.channels.findIndex((c) => c.id === channel.id);
  return [...channels].sort(
    (a, b) =>
      step(a) - step(b) ||
      Number(a.problems === undefined) - Number(b.problems === undefined) ||
      order(a) - order(b),
  );
}
