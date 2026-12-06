/**
 * The reader's place on a page, kept across going back and forward.
 *
 * Going back from a card used to put the reader at the top of the registry:
 * the registry was read afresh and drawn empty for a moment, and a place three
 * thousand pixels down a page that short became the top. These tests stand on
 * the real pages over the published data, inside the same router the portal
 * uses, and record where the page is scrolled and what it holds at that moment:
 * a place given back to a page that has not yet grown to its length is lost
 * all the same.
 *
 * jsdom lays nothing out, so the place is a number the test sets and the
 * scrolling is a call the test records.
 */

import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@mui/material";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router-dom";

vi.mock("echarts-for-react", () => ({ default: () => <div data-testid="chart" /> }));

import i18n from "../i18n/index";
import { getRegistry } from "../api/client";
import { ScrollMemory } from "../components/ScrollMemory";
import { RegistryPage } from "../pages/RegistryPage";
import { ChangesPage } from "../pages/ChangesPage";
import { TechCardPage } from "../pages/TechCardPage";
import { getTheme } from "../theme";
import { diskFetch, readData } from "./readerHarness";

type Record = { id: string; name: string };
const records = (readData("registry.json") as { technologies: Record[] }).technologies;
/** The record the reader opens: any record of the registry does. */
const opened = records[0];
/** A record the registry draws, to tell a drawn list from an empty page. */
const listed = records[records.length - 1];

/*
  The data router builds a Request on each navigation and hands it jsdom's
  AbortSignal, which Node's Request refuses. The signal is of no use here, as
  nothing is aborted, so it is left out.
*/
const NativeRequest = globalThis.Request;
class RequestWithoutSignal extends NativeRequest {
  constructor(input: RequestInfo | URL, init: RequestInit = {}) {
    const { signal: _unused, ...rest } = init;
    super(input, rest);
  }
}

const originalFetch = globalThis.fetch;
const originalScrollTo = window.scrollTo;
let place = 0;
/** Every scroll the page made, with whether the registry was drawn at that moment. */
let scrolls: { y: number; drawn: boolean }[] = [];
let requested: string[] = [];

beforeEach(async () => {
  await i18n.changeLanguage("en");
  globalThis.Request = RequestWithoutSignal as typeof Request;
  const disk = diskFetch();
  requested = disk.requested;
  globalThis.fetch = disk.fn;
  place = 0;
  scrolls = [];
  Object.defineProperty(window, "scrollY", { configurable: true, get: () => place });
  window.scrollTo = ((x: number | ScrollToOptions, y?: number) => {
    const top = typeof x === "number" ? (y ?? 0) : (x.top ?? 0);
    scrolls.push({ y: top, drawn: document.body.textContent!.includes(listed.name) });
    place = top;
  }) as typeof window.scrollTo;
});

afterEach(async () => {
  globalThis.Request = NativeRequest;
  globalThis.fetch = originalFetch;
  window.scrollTo = originalScrollTo;
  await i18n.changeLanguage("ru");
});

function open(address: string) {
  const router = createMemoryRouter(
    [{
      element: (
        <ThemeProvider theme={getTheme("light")}>
          <Outlet context={{ mode: "light" }} />
          <ScrollMemory />
        </ThemeProvider>
      ),
      children: [
        { path: "/registry", element: <RegistryPage /> },
        { path: "/changes", element: <ChangesPage /> },
        { path: "/tech/:id", element: <TechCardPage /> },
      ],
    }],
    { initialEntries: [address] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

/** The reader scrolls down the registry and opens a record there. */
async function openRecordFromDeepInTheList() {
  const router = open("/registry");
  const link = await screen.findByRole("link", { name: opened.name });
  place = 3000;
  await act(async () => { fireEvent.click(link); });
  await screen.findByRole("heading", { level: 3, name: opened.name });
  return router;
}

describe("going back", () => {
  it("returns the reader to their place in the registry, on a registry already drawn", async () => {
    const router = await openRecordFromDeepInTheList();
    scrolls = [];
    await act(async () => { await router.navigate(-1); });
    expect(router.state.location.pathname).toBe("/registry");
    expect(scrolls.at(-1)).toEqual({ y: 3000, drawn: true });
  });

  /*
    A place given back is lost again if the list goes away for a moment after
    it: in a browser the page shrinks under it, and the place shrinks with the
    page. A list that is drawn, emptied and drawn again looks the same before
    and after, so what is watched is whether it was ever taken out.
  */
  it("keeps the registry drawn after giving the place back", async () => {
    const router = await openRecordFromDeepInTheList();
    let lost = false;
    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        for (const node of m.removedNodes) {
          if (node.textContent?.includes(listed.name)) lost = true;
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    await act(async () => { await router.navigate(-1); });
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    observer.disconnect();
    expect(lost).toBe(false);
    expect(document.body.textContent).toContain(listed.name);
  });

  it("does not read the registry again", async () => {
    const router = await openRecordFromDeepInTheList();
    const before = requested.filter((url) => url.endsWith("/registry.json")).length;
    await act(async () => { await router.navigate(-1); });
    expect(requested.filter((url) => url.endsWith("/registry.json")).length).toBe(before);
  });
});

describe("going forward", () => {
  it("opens a card at its top, even a card already read", async () => {
    const router = await openRecordFromDeepInTheList();
    await act(async () => { await router.navigate(-1); });
    place = 3000;
    scrolls = [];
    await act(async () => {
      fireEvent.click(screen.getByRole("link", { name: opened.name }));
    });
    expect(router.state.location.pathname).toBe(`/tech/${opened.id}`);
    expect(scrolls.at(-1)?.y).toBe(0);
  });
});

describe("a change made within a page", () => {
  it("keeps the place when the registry is sorted", async () => {
    open("/registry");
    await screen.findByRole("link", { name: opened.name });
    place = 1500;
    scrolls = [];
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: i18n.t("registry.sort.name") }));
    });
    expect(scrolls.filter((s) => s.y === 0)).toEqual([]);
    expect(place).toBe(1500);
  });
});

describe("another period of the chronicle", () => {
  it("keeps the place", async () => {
    open("/changes");
    const all = await screen.findByRole("button", { name: i18n.t("changes.window.all") });
    place = 1500;
    scrolls = [];
    await act(async () => { fireEvent.click(all); });
    expect(scrolls.filter((s) => s.y === 0)).toEqual([]);
    expect(place).toBe(1500);
  });

  it("is chosen, and its tallies roll to their new values", async () => {
    open("/changes");
    const all = await screen.findByRole("button", { name: i18n.t("changes.window.all") });
    await act(async () => { fireEvent.click(all); });
    expect(all).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: i18n.t("changes.window.month") }))
      .toHaveAttribute("aria-pressed", "false");
    // A tally for each kind of change over the whole chronicle, and the count of days.
    expect(screen.getAllByTestId("rolling-number").length).toBeGreaterThan(1);
  });
});

describe("a read that failed", () => {
  it("is tried again rather than kept for the visit", async () => {
    const disk = diskFetch();
    let failing = true;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      if (failing) return new Response("", { status: 503 });
      return disk.fn(input);
    }) as typeof fetch;
    await expect(getRegistry()).rejects.toThrow("503");
    failing = false;
    await expect(getRegistry()).resolves.toHaveProperty("technologies");
  });
});
