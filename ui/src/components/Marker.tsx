import { useEffect, useRef, useState } from "react";
import { Box, alpha } from "@mui/material";
import { useReducedMotion } from "../useReducedMotion";

/**
 * The one sentence of a page a reader must not miss, marked as by hand.
 *
 * The mark is drawn across the sentence when the reader scrolls it into view,
 * once: the motion leads the eye to the sentence at the moment it arrives, and
 * after that the mark simply stays. A sentence already in view when the page
 * opens is marked at once, since a mark that swept across on arrival would be a
 * show rather than a pointer, and so is every sentence for a reader who asked
 * for reduced motion.
 *
 * The colour is a pale tint of the accent the links already use. A saturated
 * colour on this portal means a stratum and nothing else, and a mark in one
 * would claim a stratum for a sentence about method.
 *
 * It is a `mark` element, so assistive technology that reports highlighted
 * text reports this one too.
 */

const SWEEP_MS = 900;

/** The text split around the sentence to mark, or null when the text does not hold it. */
export function splitAround(text: string, sentence: string): [string, string, string] | null {
  const at = sentence ? text.indexOf(sentence) : -1;
  if (at < 0) return null;
  return [text.slice(0, at), sentence, text.slice(at + sentence.length)];
}

type State = "waiting" | "sweep" | "still";

export function Marker({ children }: { children: React.ReactNode }) {
  const reduced = useReducedMotion();
  const node = useRef<HTMLElement>(null);
  // Without a way to tell when the sentence is in view, it is marked at once.
  const [state, setState] = useState<State>(() =>
    typeof IntersectionObserver === "function" ? "waiting" : "still");

  useEffect(() => {
    if (state !== "waiting" || !node.current) return;
    let first = true;
    const observer = new IntersectionObserver((entries) => {
      const seen = entries.some((e) => e.isIntersecting);
      // The first report describes the page as it opened: a sentence in view
      // then is marked without motion.
      if (seen) {
        setState(first ? "still" : "sweep");
        observer.disconnect();
      }
      first = false;
    }, { threshold: 1 });
    observer.observe(node.current);
    return () => observer.disconnect();
  }, [state]);

  const drawn = state !== "waiting";
  return (
    <Box
      component="mark"
      ref={node}
      data-drawn={drawn}
      style={{
        backgroundSize: drawn || reduced ? "100% 100%" : "0% 100%",
        transition: state === "sweep" && !reduced
          ? `background-size ${SWEEP_MS}ms cubic-bezier(0.25, 0.1, 0.25, 1)`
          : "none",
      }}
      sx={{
        color: "inherit",
        backgroundColor: "transparent",
        backgroundImage: (theme) => {
          const tint = alpha(theme.palette.primary.main, theme.palette.mode === "dark" ? 0.24 : 0.14);
          return `linear-gradient(${tint}, ${tint})`;
        },
        backgroundRepeat: "no-repeat",
        backgroundPosition: "0 0",
        px: "0.1em",
        mx: "-0.1em",
        borderRadius: "2px",
      }}
    >
      {children}
    </Box>
  );
}
