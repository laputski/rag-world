import { useLayoutEffect, useState } from "react";
import { Box } from "@mui/material";
import { MOTION, useReducedMotion } from "../useReducedMotion";

/**
 * A count that rolls to its new value, digit by digit, as a counter does.
 *
 * Only counts the reader changes are rolled: the total of the registry under a
 * filter, the tallies of the chronicle under another period. The roll says
 * that this number answered what the reader just did, and which way it went; a
 * number that simply swapped was easy to miss among the other digits on the
 * page. Counts that never change during a visit are left still, and no count
 * rolls when it is first drawn: a page whose numbers spun on arrival would be
 * putting on a show rather than reporting.
 *
 * The number is in the page once, as text: a screen reader reads it, a search
 * finds it, a copy takes it. The rolling digits beside it are drawn by the
 * style sheet and hidden from assistive technology, since a column of ten
 * digits read aloud is noise.
 */

/** The ten digits of a column, one per line, drawn by the style sheet rather than written. */
const DIGITS = '"0\\A 1\\A 2\\A 3\\A 4\\A 5\\A 6\\A 7\\A 8\\A 9"';

/** The height of one digit, in the font's own size, shared by the column and the strip. */
const LINE = "1.15em";

const HIDDEN = {
  position: "absolute", width: 1, height: 1, overflow: "hidden",
  clip: "rect(0 0 0 0)", whiteSpace: "nowrap",
} as const;

export function RollingNumber({ value }: { value: number }) {
  const reduced = useReducedMotion();
  // The first draw is never rolled: transitions are switched on after it.
  const [settled, setSettled] = useState(false);
  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() => setSettled(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  const text = String(value);
  const transition = reduced || !settled
    ? "none"
    : `transform ${MOTION.durationMs}ms ${MOTION.easingCss}`;

  return (
    <Box component="span" sx={{ position: "relative", display: "inline-block" }}>
      <span style={HIDDEN}>{text}</span>
      <Box
        component="span"
        aria-hidden
        data-testid="rolling-number"
        sx={{ display: "inline-flex", verticalAlign: "bottom", fontVariantNumeric: "tabular-nums" }}
      >
        {[...text].map((char, i) => {
          // Columns are matched from the right, so that the units stay the units
          // when the number gains or loses a digit.
          const key = text.length - i;
          if (!/\d/.test(char)) return <span key={key}>{char}</span>;
          return (
            <Box
              component="span"
              key={key}
              sx={{ display: "inline-block", height: LINE, lineHeight: LINE, overflow: "hidden" }}
            >
              <Box
                component="span"
                data-digit={char}
                style={{ transform: `translateY(-${Number(char) * 10}%)`, transition }}
                sx={{
                  display: "block",
                  "&::before": { content: DIGITS, whiteSpace: "pre", display: "block" },
                }}
              />
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}
