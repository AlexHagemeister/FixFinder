import type { CSSProperties } from "react";

/** How many sparks each size bursts: a few from the Joined chip, more from Sent's big check, the app's biggest moment. */
const SPARK_COUNT = { chip: 8, mark: 12 } as const;

/**
 * A burst of small sparks out of the mark it sits beside, one after another like the strum's notes, in green and grey
 * (their colors are set once, on `.ui-sparks` in ui.css). `size="chip"` from the Joined chip; `size="mark"` from Sent's
 * big check: more sparks, a little bigger, flying further, gone in the same time. Decoration only: hidden from screen
 * readers, takes no taps and no space, and gone under Reduce Motion.
 */
export function Sparks({ size = "chip" }: { size?: keyof typeof SPARK_COUNT }) {
  const count = SPARK_COUNT[size];
  return (
    <span className={size === "mark" ? "ui-sparks is-mark" : "ui-sparks"} aria-hidden="true" data-testid="sparks">
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className="ui-spark" style={{ "--ui-spark-angle": `${(360 / count) * i + 360 / count / 2}deg`, "--ui-spark-i": i } as CSSProperties} />
      ))}
    </span>
  );
}
