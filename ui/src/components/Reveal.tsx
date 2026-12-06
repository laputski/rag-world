import type { ReactNode } from "react";
import { Box } from "@mui/material";
import { useReducedMotion } from "../useReducedMotion";

/**
 * Content that appears rather than jumps in.
 *
 * The content fades in and rises by a few pixels, and does so once, when it is
 * first drawn. To play it again for a new page, the place that holds the page
 * gives it a new key: the shell keys it by the path, so another page appears
 * anew while another order or anchor of the same page does not.
 *
 * The rise is small on purpose. It says "this is new" and is over before the
 * reader has begun to read; a long or large movement would be something to wait
 * for. A reader who asked for reduced motion sees the content at once.
 */
/*
  The frames are declared under a name of their own and referred to by it. The
  helper of the styling library hands back a token that means something only
  inside its own styles: put into a plain style it names no frames at all, and
  the content simply appears.
*/
const RISE = "rag-reveal-rise";
const FRAMES = {
  [`@keyframes ${RISE}`]: {
    from: { opacity: 0, transform: "translateY(4px)" },
    to: { opacity: 1, transform: "none" },
  },
};

export const REVEAL_MS = 220;

export function Reveal({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  return (
    <Box
      data-testid="reveal"
      style={{ animation: reduced ? "none" : `${RISE} ${REVEAL_MS}ms ease-out both` }}
      sx={FRAMES}
    >
      {children}
    </Box>
  );
}
