import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { playChime } from "./chime.ts";
import { Chip } from "./Feedback.tsx";
import { DrawnCheck, Icon } from "./Icon.tsx";
import { useEntry, useLeave, usePresence } from "./motion.ts";

// The "that worked" moment and the parts it is made of (DESIGN-SYSTEM.md rule 9). Joining a rabble or campaign, or
// starting a rabble, plays it the same way wherever it happens: the count ticks, and the Joined chip pops in while its
// check draws on in green, a few sparks burst out of it, and a soft chime plays. Leaving is the quieter version: the count ticks down and the chip fades out.
// A screen plays a change only when the user made it in front of them (a tap, or the page that tap opened), never when
// data simply changes underneath (a reload, a refused join coming back off), so nothing celebrates what didn't happen.

/**
 * One thing turning into another where it sits: the old one leaves while the new one arrives in the same spot, so the
 * change reads as the thing changing, not as one thing swapped for another (a count ticking, Problem becoming Rabble,
 * Join becoming Joined). `id` is what is showing; a new `id` is a change. It animates only with `play` (the user just
 * made the change); otherwise it changes at once. `from` is what showed before when the page was opened by the change,
 * so it plays on arrival. `motion` is "pop" (a chip or button) or "tick" (a number, up or `down`). `enter={false}` when
 * the new content plays its own entry (the Joined chip). `afterSheet` waits out a closing sheet's exit first, so the
 * change isn't hidden behind its backdrop. `onSettled` runs once a played change has finished, as on the Joined chip,
 * so a screen knows the user's change has played and can stop playing changes.
 */
export function Swap({
  id, children, from, play, motion = "pop", down = false, enter = true, afterSheet = false, align = "start", onSettled,
}: {
  id: string | number;
  children: ReactNode;
  from?: ReactNode;
  play: boolean;
  motion?: "pop" | "tick";
  down?: boolean;
  enter?: boolean;
  afterSheet?: boolean;
  align?: "start" | "end";
  onSettled?: () => void;
}) {
  const settled = useRef(onSettled);
  settled.current = onSettled;
  const arriving = play && from !== undefined;
  const [shown, setShown] = useState({ id, node: children, entering: arriving });
  const [leaving, setLeaving] = useState<{ key: number; node: ReactNode } | null>(arriving ? { key: 0, node: from } : null);
  // A change: what showed leaves (only when played), and the new content takes its place.
  if (id !== shown.id) {
    setLeaving(play ? { key: (leaving?.key ?? 0) + 1, node: shown.node } : null);
    setShown({ id, node: children, entering: play });
  }
  const className = ["ui-swap", `is-${motion}`, down && "is-down", afterSheet && "is-after-sheet", align === "end" && "is-end"].filter(Boolean).join(" ");
  return (
    <span className={className}>
      {/* Keys are prefixed: React treats the number 1 and the string "1" as the same key, so a leaving layer numbered 1
          and a count showing 1 would collide and leave stale layers behind. */}
      {leaving && <SwapLeaving key={`out-${leaving.key}`} onDone={() => {
        setLeaving(null);
        settled.current?.();
      }}>{leaving.node}</SwapLeaving>}
      <span key={`in-${shown.id}`} className={shown.entering && enter ? "ui-swap-in is-entering" : "ui-swap-in"}>{children}</span>
    </span>
  );
}

function SwapLeaving({ children, onDone }: { children: ReactNode; onDone: () => void }) {
  const ref = useLeave(onDone);
  return <span className="ui-swap-out" ref={ref} aria-hidden="true" inert>{children}</span>;
}

/**
 * A number that ticks when the user changes it: up when they join, down when they leave (Swap). `from` is the number
 * before, when the page was opened by the change. Changes the user didn't just make show at once. `onSettled` runs once
 * a tick has played (Swap).
 */
export function Count({ value, from, play, afterSheet, onSettled }: { value: number; from?: number; play: boolean; afterSheet?: boolean; onSettled?: () => void }) {
  const [last, setLast] = useState({ value, down: from !== undefined && from > value });
  if (value !== last.value) setLast({ value, down: value < last.value });
  return (
    <Swap id={value} from={from} play={play} motion="tick" down={last.down} afterSheet={afterSheet} onSettled={onSettled}>{value}</Swap>
  );
}

/**
 * The green Joined chip: the user is in this rabble or campaign. With `fresh` (they just joined or started it), it pops
 * in while its check draws on, sparks burst out of it, and the chime plays (chime.ts), and `onSettled` runs once that beat has played, so a screen can hold what comes next
 * (the report sheet) until then without timers. Without `fresh` it is simply there, and `onSettled` runs at once.
 * `onLeave` makes it the button that opens Leave; during the beat it waits, and its chevron fades in after.
 * When `joined` turns false it fades out, after a closing sheet's exit (Leave), and takes no taps on the way.
 */
export function JoinedChip({ joined = true, fresh = false, onSettled, onLeave }: { joined?: boolean; fresh?: boolean; onSettled?: () => void; onLeave?: () => void }) {
  const view = usePresence<null, HTMLSpanElement>(joined, null);
  // Each time it turns joined again counts as arriving again, even when that happens during its fade-out (a quick
  // rejoin), so a fresh join still plays its beat and settles.
  const [arrivals, setArrivals] = useState({ joined, count: 0 });
  if (joined !== arrivals.joined) setArrivals({ joined, count: arrivals.count + (joined ? 1 : 0) });
  if (!view.present) return null;
  return (
    <span className="ui-joined-slot" role="status" data-state={view.state} ref={view.ref} inert={view.closing}>
      <JoinedChipBody key={arrivals.count} fresh={fresh} onSettled={onSettled} onLeave={onLeave} />
    </span>
  );
}

function JoinedChipBody({ fresh, onSettled, onLeave }: { fresh: boolean; onSettled?: () => void; onLeave?: () => void }) {
  const entry = useEntry(fresh, onSettled);
  // Only on arrival, like the beat: the sparks stay until they have played, even once the screen stops calling it fresh.
  const [celebrate] = useState(fresh);
  useEffect(() => {
    if (celebrate) playChime();
  }, []);
  // Leave that turns up after the chip showed (held through the beat, or once the join has saved) fades its chevron in.
  const [leaveLater] = useState(fresh || !onLeave);
  const className = ["ui-joined", entry.playing && "is-fresh", leaveLater && "is-leave-later"].filter(Boolean).join(" ");
  return (
    <>
      <span className={className} ref={entry.ref}>
        <Chip tone="ok" onClick={entry.playing ? undefined : onLeave}>
          {entry.playing ? <DrawnCheck size={11} strokeWidth={2.2} /> : <Icon name="check" size={11} strokeWidth={2.2} />}
          Joined
        </Chip>
      </span>
      {/* Outside the entry's ref, so the beat settles (and the report sheet opens) on its own timing. */}
      {celebrate && <Sparks />}
    </>
  );
}

const SPARK_COUNT = 8;

/**
 * A burst of small sparks out of the chip it sits beside, one after another like the chime's strum, in green and grey (their colors are set once, on
 * `.ui-sparks` in ui.css). Decoration only: hidden from screen readers, takes no taps and no space, and gone under
 * Reduce Motion.
 */
function Sparks() {
  return (
    <span className="ui-sparks" aria-hidden="true" data-testid="sparks">
      {Array.from({ length: SPARK_COUNT }, (_, i) => (
        <span key={i} className="ui-spark" style={{ "--ui-spark-angle": `${(360 / SPARK_COUNT) * i + 360 / SPARK_COUNT / 2}deg`, "--ui-spark-i": i } as CSSProperties} />
      ))}
    </span>
  );
}
