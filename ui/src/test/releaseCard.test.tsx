/**
 * A card opened at a release.
 *
 * A citation of a record carries an address of the form
 * `/tech/colbert?release=2026-08-14`. The card used to ignore the release and
 * show the live record, so a reader who followed a citation found a level the
 * cited release does not hold: ColBERT stood at L4 under a citation of a release
 * that put it at L2. The address now opens the record as the release holds it,
 * and says so.
 *
 * Releases are immutable and older ones were written under an older format,
 * with fields the card has since come to expect. Every record of every release
 * is opened here, because a release is exactly the data that can no longer be
 * corrected to suit the card.
 */

import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("echarts-for-react", () => ({ default: () => <div data-testid="chart" /> }));

import i18n from "../i18n/index";
import { TechCardPage } from "../pages/TechCardPage";
import { diskFetch, mountNavigable, nav, readData } from "./readerHarness";

type Record = { id: string; name: string; level: string | null; evidence_count: number };
type Release = { tag: string; doi?: string };

const releases = (readData("releases/index.json") as { releases: Release[] }).releases;
const oldest = releases[releases.length - 1];
const recordsOf = (tag: string): Record[] =>
  (readData(`releases/${tag}/registry.json`) as { technologies: Record[] }).technologies;
const live = (id: string): Record =>
  (readData(`tech/${id}.json`) as { technology: Record }).technology;
const currentIds = (readData("map.json") as { points: { id: string }[] }).points.map((p) => p.id);

/** A record whose level and evidence have both changed since the given release. */
const movedSince = (tag: string) => recordsOf(tag).find((r) => {
  const now = live(r.id);
  return r.level && now.level && r.level !== now.level && r.evidence_count !== now.evidence_count;
});
/** A record the given release does not hold. */
const freshSince = (tag: string) =>
  currentIds.find((id) => !recordsOf(tag).some((r) => r.id === id));

/**
 * The newest release that some record has moved since and some record is
 * absent from. A release cut today from today's data has neither, and these
 * tests first stood on the newest release and failed the day one was cut.
 */
const then = releases.find((r) => movedSince(r.tag) && freshSince(r.tag))!;
const moved = movedSince(then.tag)!;
const fresh = freshSince(then.tag)!;

const originalFetch = globalThis.fetch;
let requested: string[] = [];

beforeEach(async () => {
  await i18n.changeLanguage("en");
  const disk = diskFetch();
  requested = disk.requested;
  globalThis.fetch = disk.fn;
});

afterEach(async () => {
  globalThis.fetch = originalFetch;
  await i18n.changeLanguage("ru");
});

function open(address: string) {
  return mountNavigable([{ path: "/tech/:id", element: <TechCardPage /> }], address);
}

/** The level in the heading row of the card. */
async function levelShown(name: string) {
  const heading = await screen.findByRole("heading", { level: 3, name });
  return heading.parentElement!.textContent;
}

describe("the data the test stands on", () => {
  it("holds a release with a record that moved since it and one it lacks", () => {
    expect(then).toBeTruthy();
    expect(moved).toBeTruthy();
    expect(fresh).toBeTruthy();
  });
});

describe("a card at a release shows the record as the release holds it", () => {
  it("shows the level of the release, not today's", async () => {
    open(`/tech/${moved.id}?release=${then.tag}`);
    const row = await levelShown(moved.name);
    expect(row).toContain(moved.level!);
    expect(row).not.toContain(live(moved.id).level!);
  });

  it("shows the evidence of the release, not today's", async () => {
    open(`/tech/${moved.id}?release=${then.tag}`);
    await levelShown(moved.name);
    expect(screen.getByText(new RegExp(`\\(${moved.evidence_count}\\)`))).toBeInTheDocument();
  });

  it("says which release it shows and leads to the current record", async () => {
    open(`/tech/${moved.id}?release=${then.tag}`);
    const note = await screen.findByTestId("release-view");
    expect(note.textContent).toContain(then.tag);
    fireEvent.click(within(note).getByRole("link", { name: i18n.t("techCard.releaseCurrent") }));
    expect(nav.path).toBe(`/tech/${moved.id}`);
  });

  it("is cited as of the release it shows", async () => {
    open(`/tech/${moved.id}?release=${oldest.tag}`);
    await levelShown(moved.name);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: i18n.t("cite.recordShow") }));
    });
    const block = screen.getByTestId("cite-record");
    await waitFor(() => expect(block.textContent).toContain(`ragworld:${moved.id}:${oldest.tag}`));
    expect(within(block).queryByTestId("cite-level-differs")).toBeNull();
  });
});

describe("a card at a release it cannot show", () => {
  it("shows the current record and says no such release exists", async () => {
    open(`/tech/${moved.id}?release=1999-01-01`);
    const note = await screen.findByTestId("release-view");
    expect(note.textContent).toContain(i18n.t("techCard.releaseUnknown", { release: "1999-01-01" }));
    expect(await levelShown(moved.name)).toContain(live(moved.id).level!);
  });

  it("shows the current record and says the release does not hold it", async () => {
    open(`/tech/${fresh}?release=${then.tag}`);
    const note = await screen.findByTestId("release-view");
    expect(note.textContent).toContain(i18n.t("techCard.releaseLacks", { release: then.tag }));
  });

  it("does not put a name it does not know into an address", async () => {
    open(`/tech/${moved.id}?release=..%2F..%2Fregistry`);
    await screen.findByTestId("release-view");
    expect(requested.some((url) => url.includes(".."))).toBe(false);
  });
});

describe("every record of every release opens", () => {
  it.each(releases.map((r) => [r.tag]))("release %s", async (tag) => {
    for (const record of recordsOf(tag)) {
      const view = open(`/tech/${record.id}?release=${tag}`);
      await screen.findByRole("heading", { level: 3, name: record.name });
      expect(screen.getByTestId("release-view").textContent).toContain(tag);
      view.unmount();
    }
  }, 60_000);
});
