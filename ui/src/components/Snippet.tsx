import { useRef } from "react";
import { Box } from "@mui/material";
import { MONO } from "../theme";
import { CopyButton } from "./CopyButton";

/** A ready text to take away, a citation or an example, with a copy button. */
export function Snippet({ text }: { text: string }) {
  const block = useRef<HTMLPreElement>(null);
  return (
    <Box sx={{ mt: 1 }}>
      <Box component="pre" ref={block} sx={{
        fontFamily: MONO, fontSize: "0.78rem", lineHeight: 1.6, m: 0,
        p: 1.5, bgcolor: "action.hover", borderRadius: 1,
        overflowX: "auto", whiteSpace: "pre-wrap",
      }}>
        {text}
      </Box>
      <CopyButton text={text} target={() => block.current} />
    </Box>
  );
}
