import { useEffect, useState } from "react";
import { Box, LinearProgress, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { useReducedMotion } from "../useReducedMotion";

/**
 * The wait for a page or a part of it.
 *
 * Nothing is shown while the wait is short. A page usually arrives within tens
 * of milliseconds, and a spinner drawn for that long is a blink and nothing
 * else; every page used to draw one of its own size in a place of its own, so
 * one transition blinked twice in two different spots. When the wait is long
 * enough to be noticed, a quiet notice says what is happening, in words and
 * with a thin bar under them.
 *
 * A reader who asked for reduced motion gets the words without the bar, which
 * never stops moving.
 *
 * The room is kept from the first moment, empty or not: a block that collapses
 * while it waits and opens when it is done makes everything below it jump twice.
 */
export const LOADING_DELAY_MS = 400;

// Declared under a name of its own, for the reason given in Reveal.
const APPEAR = "rag-loading-appear";
const FRAMES = { [`@keyframes ${APPEAR}`]: { from: { opacity: 0 }, to: { opacity: 1 } } };

interface Props {
  /** The height to hold while waiting, in pixels. */
  minHeight?: number;
}

export function PageLoading({ minHeight = 240 }: Props) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const [late, setLate] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setLate(true), LOADING_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <Box
      style={{ minHeight }}
      sx={{ display: "flex", alignItems: "center", justifyContent: "center" }}
    >
      {late && (
        <Box
          role="status"
          style={{ animation: reduced ? "none" : `${APPEAR} 300ms ease-out` }}
          sx={{ ...FRAMES, width: 160, textAlign: "center" }}
        >
          <Typography variant="caption" sx={{ display: "block", mb: 1 }}>
            {t("common.loading")}
          </Typography>
          {!reduced && <LinearProgress sx={{ height: 2, borderRadius: 1 }} />}
        </Box>
      )}
    </Box>
  );
}
