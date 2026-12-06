import { useEffect, useState } from "react";
import { Box, Collapse, Link as MuiLink, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { getReleaseMap, getReleases, type Release } from "../api/client";
import { toBibTeX, toGost, toPlain } from "../citation";
import { Snippet } from "./Snippet";

/**
 * How to cite this record, on its own card.
 *
 * A citation points at a release, never at the live card: the card changes
 * weekly, and a citation of it would in time support something other than what
 * it supported. Two consequences are drawn here rather than left to the reader.
 *
 * A record is cited as of the newest release that holds it. A record that came
 * into the registry after the latest release is in none, and a citation of it
 * would send a reader to a release where it is absent; the block says when it
 * becomes citable instead of giving a citation that does not hold.
 *
 * When the release holds the record at another level than the card shows, the
 * block says so. Releases are rarer than updates, and a reader who copied the
 * citation from a card showing L4 would otherwise write L4 next to a release
 * that says L2.
 *
 * The releases are read when the block is opened and not before: a card is the
 * page most often reached from outside, and it was made light on purpose.
 */

type Found =
  | { state: "cited"; release: Release; levelThen: string | null }
  | { state: "unreleased"; latest: string | null }
  | { state: "unavailable" };

/** The newest release that holds the record, read newest first, stopping there. */
async function findRelease(id: string): Promise<Found> {
  const releases = await getReleases();
  for (const release of releases) {
    const map = await getReleaseMap(release.tag);
    const point = map.points.find((p) => p.id === id);
    if (point) return { state: "cited", release, levelThen: point.level ?? null };
  }
  return { state: "unreleased", latest: releases[0]?.tag ?? null };
}

interface Props {
  technology: { id: string; name: string };
  /** The level the card shows now, to compare with the release. */
  level: string | null;
  /** The release the card shows, when it shows one: that release is cited. */
  release?: Release;
}

export function CiteRecord({ technology, level, release }: Props) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<Found | null>(null);

  useEffect(() => {
    if (!open || found) return;
    let current = true;
    const pinned: Promise<Found> | null = release
      ? Promise.resolve({ state: "cited", release, levelThen: level })
      : null;
    (pinned ?? findRelease(technology.id))
      .then((result) => { if (current) setFound(result); })
      .catch(() => { if (current) setFound({ state: "unavailable" }); });
    return () => { current = false; };
  }, [open, found, technology.id, release, level]);

  // A record of another card is another question: the answer is not carried over.
  useEffect(() => { setFound(null); }, [technology.id, release]);

  // GOST is of no use to an English-speaking reader: it is a Russian standard.
  const style = i18n.language === "ru" ? toGost : toPlain;

  return (
    <Box sx={{ mt: 2 }}>
      <MuiLink
        component="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        sx={{ fontSize: "0.85rem", fontFamily: "inherit" }}
      >
        {open ? t("cite.recordHide") : t("cite.recordShow")}
      </MuiLink>
      <Collapse in={open}>
        <Box data-testid="cite-record" sx={{ mt: 1, maxWidth: 760 }}>
          {open && !found && (
            <Typography variant="caption" role="status">{t("common.loading")}</Typography>
          )}
          {found?.state === "unavailable" && (
            <Typography variant="body2" color="text.secondary">
              {t("cite.releasesUnavailable")}
            </Typography>
          )}
          {found?.state === "unreleased" && (
            <Typography variant="body2" color="text.secondary">
              {found.latest
                ? t("cite.notReleased", { release: found.latest })
                : t("cite.noReleases")}
            </Typography>
          )}
          {found?.state === "cited" && (
            <>
              {found.levelThen && level && found.levelThen !== level && (
                <Typography
                  variant="body2"
                  color="text.secondary"
                  data-testid="cite-level-differs"
                  sx={{ mb: 1 }}
                >
                  {t("cite.levelDiffers", {
                    release: found.release.tag, then: found.levelThen, now: level,
                  })}
                </Typography>
              )}
              <Typography variant="subtitle2" sx={{ mt: 1 }}>{t("cite.gost")}</Typography>
              <Snippet text={style({
                release: found.release.tag, doi: found.release.doi, technology,
              })} />
              <Typography variant="subtitle2" sx={{ mt: 2 }}>{t("cite.bibtex")}</Typography>
              <Snippet text={toBibTeX({
                release: found.release.tag, doi: found.release.doi, technology,
              })} />
            </>
          )}
        </Box>
      </Collapse>
    </Box>
  );
}
