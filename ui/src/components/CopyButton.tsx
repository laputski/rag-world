import { useEffect, useRef, useState } from "react";
import { Box, Button } from "@mui/material";
import ContentCopyOutlinedIcon from "@mui/icons-material/ContentCopyOutlined";
import CheckIcon from "@mui/icons-material/Check";
import { useTranslation } from "react-i18next";
import { useReducedMotion } from "../useReducedMotion";

/**
 * The button that copies a citation or an example.
 *
 * A copy is confirmed only once the browser has confirmed it. The button used
 * to say "copied" the moment it was pressed: where the clipboard is not
 * available, or the browser refuses it, the reader was told the text was copied
 * and found nothing to paste. Now a refused copy selects the text instead, so
 * that the reader's own copy command takes it, and says so.
 *
 * The confirmation is a tick in place of the copy mark and a word beside the
 * button, held for a while after the last press. The label of the button stays
 * "copy" throughout: a button that changed its name under the reader's finger
 * would be announced as another one, and a visible label that differs from the
 * name leaves a reader who speaks to the computer saying a word it does not
 * know. The word beside it is a status line, so a screen reader says it too.
 */
export const COPIED_MS = 2000;

/** The swap of the marks is small and quick: it confirms, it is not a show. */
const SWAP_MS = 180;

type Outcome = "idle" | "copied" | "failed";

interface Props {
  text: string;
  /** The element holding the text, selected when the copy cannot be made. */
  target?: () => HTMLElement | null;
}

function select(element: HTMLElement | null | undefined) {
  if (!element) return;
  const selection = window.getSelection();
  if (!selection) return;
  const range = document.createRange();
  range.selectNodeContents(element);
  selection.removeAllRanges();
  selection.addRange(range);
}

export function CopyButton({ text, target }: Props) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const [outcome, setOutcome] = useState<Outcome>("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    clearTimeout(timer.current);
    try {
      if (!navigator.clipboard?.writeText) throw new Error("no clipboard");
      await navigator.clipboard.writeText(text);
      setOutcome("copied");
      timer.current = setTimeout(() => setOutcome("idle"), COPIED_MS);
    } catch {
      select(target?.());
      setOutcome("failed");
    }
  };

  const copied = outcome === "copied";
  const swap = (shown: boolean) => ({
    opacity: shown ? 1 : 0,
    transform: shown ? "scale(1)" : "scale(0.6)",
    transition: reduced
      ? "none"
      : `opacity ${SWAP_MS}ms ease-out, transform ${SWAP_MS}ms cubic-bezier(0.34, 1.56, 0.64, 1)`,
  });

  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1, mt: 0.5, flexWrap: "wrap" }}>
      <Button
        size="small"
        onClick={copy}
        startIcon={
          // The two marks share one place; one shrinks away as the other grows in.
          <Box component="span" sx={{ position: "relative", display: "inline-flex", width: 16, height: 16 }}>
            <ContentCopyOutlinedIcon
              data-testid="copy-icon"
              sx={{ position: "absolute", inset: 0, fontSize: 16 }}
              style={swap(!copied)}
            />
            <CheckIcon
              data-testid="copy-check"
              data-shown={copied}
              // Neutral, not green: a saturated colour on this portal means a stratum
              // and nothing else.
              sx={{ position: "absolute", inset: 0, fontSize: 16, color: "text.primary" }}
              style={swap(copied)}
            />
          </Box>
        }
      >
        {t("cite.copy")}
      </Button>
      <Box role="status" sx={{ fontSize: "0.78rem", color: "text.secondary" }}>
        {outcome === "copied" ? t("cite.copied") : outcome === "failed" ? t("cite.copyFailed") : ""}
      </Box>
    </Box>
  );
}
