/**
 * Citing a record from its own card.
 *
 * A citation points at a release, and a release is fixed. Two things follow,
 * and both are pinned here over the published data.
 *
 * A record that entered the registry after the latest release is in no release
 * at all. A citation of it would send a reader to a release that does not hold
 * it, so the card says the record is not yet citable instead of giving one.
 *
 * A record that has changed since its release is cited as the release holds it,
 * and the card says so when its level then differs from the one it shows: a
 * reader citing "ColBERT, L4" from the card would otherwise put a level into
 * their work that the cited release does not support.
 *
 * The releases are read when the reader opens the block and not before. A card
 * is the page most often reached from outside, and it was made light on purpose.
 */

import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("echarts-for-react", () => ({ default: () => <div data-testid="chart" /> }));

import i18n from "../i18n/index";
import { TechCardPage } from "../pages/TechCardPage";
import { diskFetch, mountNavigable, readData } from "./readerHarness";

type Point = { id: string; name: string; level: string | null };
type Release = { tag: string; doi?: string };

const published = (readData("releases/index.json") as { releases: Release[] }).releases;
const releasePoints = (tag: string): Point[] =>
  (readData(`releases/${tag}/map.json`) as { points: Point[] }).points;
const current = (readData("map.json") as { points: Point[] }).points;

/**
 * The releases as they stood when the newest of them was one that some record
 * has moved since and some record is absent from.
 *
 * The block has to be seen in both of those cases, and a release cut today
 * from today's data has neither: every record is in it, at the level it has.
 * The tests first stood on the latest release and failed the day a fresh one
 * was cut. So the portal is served the list of releases as it was before the
 * newer ones, which is a state it really was in.
 */
const releases = published.slice(published.findIndex((release, at) => {
  const held = new Map(releasePoints(release.tag).map((p) => [p.id, p]));
  const inAny = new Set(published.slice(at).flatMap((r) => releasePoints(r.tag).map((p) => p.id)));
  const moved = current.some((p) => {
    const then = held.get(p.id);
    return then?.level && p.level && then.level !== p.level;
  });
  return moved && current.some((p) => !inAny.has(p.id));
}));
const latest = releases[0];
const inRelease = new Map(releasePoints(latest.tag).map((p) => [p.id, p]));
const inAnyRelease = new Set(releases.flatMap((r) => releasePoints(r.tag).map((p) => p.id)));

/**
 * A record the latest release holds at the level the card shows now. The level
 * has to be a real one: with none on either side there is nothing to compare,
 * and a check of the note would pass whatever the note did.
 */
const steady = current.find((p) => p.level && inRelease.get(p.id)?.level === p.level)!;
/** A record whose level has changed since the latest release. */
const moved = current.find((p) => {
  const then = inRelease.get(p.id);
  return then && then.level && p.level && then.level !== p.level;
})!;
/** A record no release holds. */
const fresh = current.find((p) => !inAnyRelease.has(p.id))!;

const originalFetch = globalThis.fetch;
let requested: string[] = [];

beforeEach(async () => {
  await i18n.changeLanguage("en");
  const disk = diskFetch({ "releases/index.json": { releases } });
  requested = disk.requested;
  globalThis.fetch = disk.fn;
});

afterEach(async () => {
  globalThis.fetch = originalFetch;
  await i18n.changeLanguage("ru");
});

async function openCard(id: string) {
  mountNavigable([{ path: "/tech/:id", element: <TechCardPage /> }], `/tech/${id}`);
  return screen.findByRole("button", { name: i18n.t("cite.recordShow") });
}

async function openCitation(id: string) {
  const toggle = await openCard(id);
  await act(async () => { fireEvent.click(toggle); });
  return screen.getByTestId("cite-record");
}

describe("the data the test stands on", () => {
  it("holds a steady record, a moved record and a record in no release", () => {
    expect(latest).toBeTruthy();
    expect(steady).toBeTruthy();
    expect(moved).toBeTruthy();
    expect(fresh).toBeTruthy();
  });
});

describe("a card reads the releases only when asked", () => {
  it("fetches nothing about releases until the block is opened", async () => {
    await openCard(steady.id);
    expect(requested.some((url) => url.includes("/releases/"))).toBe(false);
  });
});

describe("a record held by a release", () => {
  it("is cited as of that release, in the reader's style and in BibTeX", async () => {
    const block = await openCitation(steady.id);
    await waitFor(() => {
      // Both forms name the release: the plain one in its text, BibTeX in its note.
      expect(within(block).getAllByText(new RegExp(`Release ${latest.tag}`))).toHaveLength(2);
    });
    expect(block.textContent).toContain(steady.name);
    expect(block.textContent).toContain(`ragworld:${steady.id}:${latest.tag}`);
    if (latest.doi) expect(block.textContent).toContain(latest.doi);
    expect(within(block).getAllByRole("button", { name: i18n.t("cite.copy") })).toHaveLength(2);
  });

  it("says nothing about the level when the release holds the level shown", async () => {
    const block = await openCitation(steady.id);
    await waitFor(() => expect(block.textContent).toContain(`ragworld:${steady.id}`));
    expect(within(block).queryByTestId("cite-level-differs")).toBeNull();
  });

  it("says so when the release holds another level than the card shows", async () => {
    const block = await openCitation(moved.id);
    const note = await within(block).findByTestId("cite-level-differs");
    expect(note.textContent).toContain(inRelease.get(moved.id)!.level!);
    expect(note.textContent).toContain(moved.level!);
    expect(note.textContent).toContain(latest.tag);
  });
});

describe("a record held by no release", () => {
  it("is not given a citation of a release that does not hold it", async () => {
    const block = await openCitation(fresh.id);
    await waitFor(() => {
      expect(block.textContent).toContain(i18n.t("cite.notReleased", { release: latest.tag }));
    });
    expect(block.textContent).not.toMatch(/Release \d{4}-\d{2}-\d{2}/);
    expect(within(block).queryByRole("button", { name: i18n.t("cite.copy") })).toBeNull();
  });
});

describe("releases that cannot be read", () => {
  it("says so rather than leaving the block empty", async () => {
    const disk = diskFetch();
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      if (String(input).includes("/releases/")) return new Response("", { status: 503 });
      return disk.fn(input);
    }) as typeof fetch;
    const block = await openCitation(steady.id);
    await waitFor(() => {
      expect(block.textContent).toContain(i18n.t("cite.releasesUnavailable"));
    });
  });
});
