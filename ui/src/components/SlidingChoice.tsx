import { useLayoutEffect, useRef, useState } from "react";
import { Box, ButtonBase } from "@mui/material";
import { MOTION, useReducedMotion } from "../useReducedMotion";

/**
 * A choice of one among a few, as above the map and the registry.
 *
 * The chosen option is marked by a hairline under it, and the hairline slides
 * to a newly chosen option. The portal separates by lines rather than by boxes,
 * so the mark is a line and not a pill: a filled pill would be the one heavy
 * shape on a page made of rules.
 *
 * The weight of the label still changes, as it did before the line arrived, so
 * the choice reads without the line too. A label's width is reserved for its
 * bold form in advance: otherwise choosing an option widens it and pushes its
 * neighbours aside under the moving line.
 */
interface Option<T extends string> {
  value: T;
  label: string;
}

interface Props<T extends string> {
  /** What is being chosen, for a screen reader: the group has no visible title. */
  label: string;
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
  fontSize?: string;
}

/** The mark is small, and a long slide on a small thing reads as lag. */
const SLIDE_MS = 220;

export function SlidingChoice<T extends string>({
  label, options, value, onChange, fontSize = "0.85rem",
}: Props<T>) {
  const reduced = useReducedMotion();
  const group = useRef<HTMLDivElement>(null);
  const [mark, setMark] = useState<{ left: number; width: number } | null>(null);
  // The first placement is never animated: the line would fly in from the edge.
  const [placed, setPlaced] = useState(false);

  useLayoutEffect(() => {
    const root = group.current;
    if (!root) return;
    const measure = () => {
      const active = root.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (!active) return setMark(null);
      setMark({ left: active.offsetLeft, width: active.offsetWidth });
    };
    measure();
    // Widths change when the fonts arrive and when the language changes.
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    observer?.observe(root);
    return () => observer?.disconnect();
  }, [value, options]);

  useLayoutEffect(() => {
    if (mark && !placed) {
      const frame = requestAnimationFrame(() => setPlaced(true));
      return () => cancelAnimationFrame(frame);
    }
  }, [mark, placed]);

  const transition = reduced || !placed
    ? "none"
    : `transform ${SLIDE_MS}ms ${MOTION.easingCss}, width ${SLIDE_MS}ms ${MOTION.easingCss}`;

  return (
    <Box
      ref={group}
      role="group"
      aria-label={label}
      sx={{ position: "relative", display: "inline-flex", gap: 2.5, alignItems: "center" }}
    >
      {options.map((option) => {
        const chosen = option.value === value;
        return (
          <ButtonBase
            key={option.value}
            aria-pressed={chosen}
            onClick={() => onChange(option.value)}
            disableRipple
            sx={{
              fontFamily: "inherit",
              fontSize,
              lineHeight: 1.6,
              color: chosen ? "text.primary" : "text.secondary",
              fontWeight: chosen ? 600 : 400,
              borderRadius: 0.5,
              "&:hover": { color: "text.primary" },
              "&.Mui-focusVisible": { outline: 2, outlineColor: "primary.main", outlineOffset: 2 },
              // The bold form takes its width in advance; see above. Both forms
              // share one cell of a grid, so the button is as wide as the wider.
              display: "inline-grid",
              "& > span": { gridArea: "1 / 1" },
            }}
          >
            <span>{option.label}</span>
            {/*
              A hidden copy rather than generated content: a browser counts
              generated text into the name of a button, and a screen reader would
              announce the label twice.
            */}
            <span aria-hidden style={{ fontWeight: 600, visibility: "hidden" }}>
              {option.label}
            </span>
          </ButtonBase>
        );
      })}
      <Box
        data-testid="sliding-choice-mark"
        aria-hidden
        style={{
          transform: `translateX(${mark?.left ?? 0}px)`,
          width: mark?.width ?? 0,
          transition,
        }}
        sx={{
          position: "absolute",
          left: 0,
          bottom: -3,
          height: "1.5px",
          bgcolor: "text.primary",
          opacity: mark ? 1 : 0,
          pointerEvents: "none",
        }}
      />
    </Box>
  );
}
