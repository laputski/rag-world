/**
 * Motion on the portal, and the reader's right to have none.
 *
 * Motion is admitted where it carries a change of the data: a point that moves
 * when the attention axis changes its placement shows the reader which point
 * went where, which two still pictures cannot. It is never admitted on the
 * first drawing, where it would only delay the picture.
 *
 * A reader who asked the system for reduced motion gets none at all. Some
 * readers are made ill by movement on the screen, and the request is theirs to
 * make, not the portal's to weigh against its looks.
 *
 * The choices above the map and the registry were spans with a click handler:
 * the keyboard could not reach them and a screen reader announced plain text.
 * They are buttons now, and the tests below pin that.
 */

import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { MaturityArtifact, MaturityPoint } from "../api/types";

let lastOption: Record<string, unknown> | null = null;
vi.mock("echarts-for-react", () => ({
  default: (props: { option: Record<string, unknown> }) => {
    lastOption = props.option;
    return <div data-testid="chart" />;
  },
}));

import "../i18n/index";
import { MaturityMap } from "../components/MaturityMap";
import { SlidingChoice } from "../components/SlidingChoice";
import { PageLoading, LOADING_DELAY_MS } from "../components/PageLoading";
import { Reveal } from "../components/Reveal";
import { RollingNumber } from "../components/RollingNumber";
import { Marker, splitAround } from "../components/Marker";
import { AppLayout } from "../layouts/AppLayout";
import { mountNavigable, nav } from "./readerHarness";

// ─── The system setting, as the browser reports it ───────────────────────────

type Listener = (event: { matches: boolean }) => void;

/** Installs a matchMedia whose answer to the reduced-motion query can be changed. */
function stubReducedMotion(initial: boolean) {
  let matches = initial;
  const listeners = new Set<Listener>();
  window.matchMedia = ((query: string) => ({
    get matches() {
      return query.includes("prefers-reduced-motion") ? matches : false;
    },
    media: query,
    addEventListener: (_: string, l: Listener) => listeners.add(l),
    removeEventListener: (_: string, l: Listener) => listeners.delete(l),
    addListener: (l: Listener) => listeners.add(l),
    removeListener: (l: Listener) => listeners.delete(l),
    onchange: null,
    dispatchEvent: () => true,
  })) as unknown as typeof window.matchMedia;
  return (next: boolean) => {
    matches = next;
    listeners.forEach((l) => l({ matches }));
  };
}

const originalMatchMedia = window.matchMedia;
afterEach(() => {
  window.matchMedia = originalMatchMedia;
});

// ─── The map ─────────────────────────────────────────────────────────────────

function point(id: string, kind: string, attention: number): MaturityPoint {
  return {
    id, name: id, kind, group: "A", groups: ["A"], level: "L2", confidence: 1,
    evidence_basis: "computed", attention, attention_raw: attention,
    attention_cohort: "2024", first_published: null, prose_id: id, history: [],
  } as MaturityPoint;
}

const artifact: MaturityArtifact = {
  built_at: "2026-09-01",
  rule_version: "1.0.0",
  levels: ["L0", "L1", "L2", "L3", "L4", "L5", "L6"],
  strata: [{ code: "A", name: "Knowledge representation" }],
  points: [
    point("alpha", "architecture", 5),
    point("beta", "technique", 0.4),
    point("gamma", "architecture", 12),
  ],
  count: 3,
  stale: false,
};

type Option = {
  animation: boolean;
  animationDuration?: number;
  animationDurationUpdate?: number;
  series: { id?: string; type: string; data?: { id?: string; point?: MaturityPoint }[] }[];
};

function optionFor(scale: "log" | "linear"): Option {
  lastOption = null;
  const { unmount } = render(<MaturityMap artifact={artifact} scale={scale} />);
  const option = lastOption;
  unmount();
  if (!option) throw new Error("the chart was given no option");
  return option as unknown as Option;
}

describe("the map moves only to show a change", () => {
  it("animates an update and draws the first picture at once", () => {
    stubReducedMotion(false);
    const option = optionFor("log");
    expect(option.animation).toBe(true);
    expect(option.animationDuration).toBe(0);
    expect(option.animationDurationUpdate).toBeGreaterThan(0);
  });

  it("does not move at all for a reader who asked for reduced motion", () => {
    stubReducedMotion(true);
    expect(optionFor("log").animation).toBe(false);
  });

  it("stops moving when the setting is turned on while the map is open", () => {
    const setReduced = stubReducedMotion(false);
    render(<MaturityMap artifact={artifact} />);
    expect((lastOption as unknown as Option).animation).toBe(true);
    act(() => setReduced(true));
    expect((lastOption as unknown as Option).animation).toBe(false);
  });

  /*
    The library pairs the old and the new picture by identifiers. Without them it
    pairs by position in the list, and a point that changed its series or its
    place would fly to somebody else's position: a motion that lies.
  */
  it("names every point and every series the same way in both placements", () => {
    stubReducedMotion(false);
    const ids = (option: Option) =>
      option.series
        .filter((s) => s.type === "scatter")
        .map((s) => ({ series: s.id, points: (s.data ?? []).map((d) => d.id) }));
    const log = ids(optionFor("log"));
    expect(log).toEqual(ids(optionFor("linear")));
    for (const series of log) {
      expect(series.series).toBeTruthy();
      expect(series.points.every(Boolean)).toBe(true);
    }
    const scatter = optionFor("log").series.filter((s) => s.type === "scatter");
    for (const s of scatter) {
      for (const d of s.data ?? []) expect(d.id).toBe(d.point?.id);
    }
  });
});

// ─── The choices ─────────────────────────────────────────────────────────────

describe("a choice above a view", () => {
  const options = [
    { value: "log", label: "logarithmic" },
    { value: "linear", label: "linear" },
  ];

  it("is a group of buttons the keyboard can reach", () => {
    stubReducedMotion(false);
    render(<SlidingChoice label="Axis" options={options} value="log" onChange={() => {}} />);
    expect(screen.getByRole("group", { name: "Axis" })).toBeInTheDocument();
    // The name is matched whole: a label announced twice would not match.
    expect(screen.getAllByRole("button")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "logarithmic" }))
      .toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "linear" }))
      .toHaveAttribute("aria-pressed", "false");
  });

  it("reports the option chosen", () => {
    stubReducedMotion(false);
    const onChange = vi.fn();
    render(<SlidingChoice label="Axis" options={options} value="log" onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "linear" }));
    expect(onChange).toHaveBeenCalledWith("linear");
  });

  it("slides its mark only when the reader allows motion", async () => {
    const setReduced = stubReducedMotion(false);
    render(<SlidingChoice label="Axis" options={options} value="log" onChange={() => {}} />);
    const mark = screen.getByTestId("sliding-choice-mark");
    // The first placement is not animated, or the mark would fly in from the edge.
    expect(mark.style.transition).toBe("none");
    await act(() => new Promise<void>((done) => requestAnimationFrame(() => done())));
    expect(mark.style.transition).toContain("transform");
    act(() => setReduced(true));
    expect(mark.style.transition).toBe("none");
  });
});

// ─── A count the reader changes ──────────────────────────────────────────────
//
// The total of the registry under a filter and the tallies of the chronicle
// under another period roll to their new value. The digits of the roll are
// drawn by the style sheet; the number itself is text, once, so that what a
// screen reader reads and what a test finds is the number and not ten digits.

const nextFrame = () => act(() => new Promise<void>((done) => requestAnimationFrame(() => done())));
const strips = () =>
  screen.getByTestId("rolling-number").querySelectorAll<HTMLElement>("[data-digit]");

describe("a count the reader changes", () => {
  it("is the number once, as text, and its rolling digits are hidden from a screen reader", () => {
    stubReducedMotion(false);
    render(<p data-testid="count"><RollingNumber value={76} /></p>);
    expect(screen.getByTestId("count").textContent).toBe("76");
    expect(screen.getByTestId("rolling-number")).toHaveAttribute("aria-hidden", "true");
  });

  it("stands at its value at once when first drawn", () => {
    stubReducedMotion(false);
    render(<RollingNumber value={76} />);
    const [tens, units] = strips();
    expect(tens.style.transform).toBe("translateY(-70%)");
    expect(units.style.transform).toBe("translateY(-60%)");
    expect(units.style.transition).toBe("none");
  });

  it("rolls to a new value when motion is allowed", async () => {
    stubReducedMotion(false);
    const view = render(<RollingNumber value={76} />);
    await nextFrame();
    view.rerender(<RollingNumber value={48} />);
    const [tens, units] = strips();
    expect(tens.style.transform).toBe("translateY(-40%)");
    expect(units.style.transform).toBe("translateY(-80%)");
    expect(units.style.transition).toContain("transform");
  });

  it("keeps the units in place when the number loses a digit", async () => {
    stubReducedMotion(false);
    const view = render(<RollingNumber value={12} />);
    await nextFrame();
    const units = strips()[1];
    view.rerender(<RollingNumber value={9} />);
    // The same column now shows 9: it rolled, it was not replaced.
    expect(strips()).toHaveLength(1);
    expect(strips()[0]).toBe(units);
    expect(units.style.transform).toBe("translateY(-90%)");
  });

  it("does not roll for a reader who asked for reduced motion", async () => {
    stubReducedMotion(true);
    const view = render(<RollingNumber value={76} />);
    await nextFrame();
    view.rerender(<RollingNumber value={48} />);
    expect(strips()[1].style.transition).toBe("none");
  });
});

// ─── The sentence a reader must not miss ─────────────────────────────────────
//
// The mark is drawn across the sentence when it is scrolled into view, and is
// there at once when the sentence is in view as the page opens: a mark sweeping
// across on arrival would be a show and not a pointer.

/** An IntersectionObserver whose reports the test makes. */
function stubViewport() {
  let report: (seen: boolean) => void = () => {};
  class Observer {
    constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
      report = (seen) => callback([{ isIntersecting: seen }]);
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = Observer;
  return (seen: boolean) => act(() => report(seen));
}

describe("the sentence a reader must not miss", () => {
  afterEach(() => {
    delete (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver;
  });

  const mark = () => screen.getByText("the same level");

  it("is found in its paragraph, or the paragraph is left as it is", () => {
    expect(splitAround("a b c", "b")).toEqual(["a ", "b", " c"]);
    expect(splitAround("a b c", "d")).toBeNull();
    expect(splitAround("a b c", "")).toBeNull();
  });

  it("is marked with a sweep when the reader scrolls it into view", () => {
    stubReducedMotion(false);
    const report = stubViewport();
    render(<Marker>the same level</Marker>);
    report(false);
    expect(mark()).toHaveAttribute("data-drawn", "false");
    expect(mark().style.backgroundSize).toBe("0% 100%");
    report(true);
    expect(mark()).toHaveAttribute("data-drawn", "true");
    expect(mark().style.backgroundSize).toBe("100% 100%");
    expect(mark().style.transition).toContain("background-size");
  });

  it("is marked at once when it is in view as the page opens", () => {
    stubReducedMotion(false);
    const report = stubViewport();
    render(<Marker>the same level</Marker>);
    report(true);
    expect(mark().style.backgroundSize).toBe("100% 100%");
    expect(mark().style.transition).toBe("none");
  });

  it("is marked at once, without a sweep, for a reader who asked for reduced motion", () => {
    stubReducedMotion(true);
    const report = stubViewport();
    render(<Marker>the same level</Marker>);
    expect(mark().style.backgroundSize).toBe("100% 100%");
    report(false);
    report(true);
    expect(mark().style.transition).toBe("none");
  });

  it("is marked at once where the browser cannot tell what is in view", () => {
    stubReducedMotion(false);
    render(<Marker>the same level</Marker>);
    expect(mark()).toHaveAttribute("data-drawn", "true");
  });
});

// ─── Waiting for a page ──────────────────────────────────────────────────────
//
// A page loads its code and its data on demand, and the wait is usually a few
// tens of milliseconds. A spinner shown for that long is a blink and nothing
// more, and every page drew a spinner of its own size in a place of its own, so
// a transition blinked twice in two different spots. Now nothing is shown while
// the wait is short, and a quiet notice appears only when it is not.

describe("the wait for a page", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows nothing while the wait is short", () => {
    stubReducedMotion(false);
    vi.useFakeTimers();
    render(<PageLoading />);
    act(() => { vi.advanceTimersByTime(LOADING_DELAY_MS - 50); });
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("says that the page is loading once the wait is long", () => {
    stubReducedMotion(false);
    vi.useFakeTimers();
    render(<PageLoading />);
    act(() => { vi.advanceTimersByTime(LOADING_DELAY_MS + 10); });
    expect(screen.getByRole("status")).toHaveTextContent(/\S/);
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
  });

  it("says it without a moving bar for a reader who asked for reduced motion", () => {
    stubReducedMotion(true);
    vi.useFakeTimers();
    render(<PageLoading />);
    act(() => { vi.advanceTimersByTime(LOADING_DELAY_MS + 10); });
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("keeps the room it was given, so what is below does not jump", () => {
    stubReducedMotion(false);
    const { container } = render(<PageLoading minHeight={520} />);
    expect((container.firstChild as HTMLElement).style.minHeight).toBe("520px");
  });
});

// ─── A page appearing ────────────────────────────────────────────────────────

describe("a page appears rather than jumps in", () => {
  it("fades in when motion is allowed and appears at once when it is not", () => {
    const setReduced = stubReducedMotion(false);
    render(<Reveal><p>text</p></Reveal>);
    const box = screen.getByTestId("reveal");
    expect(box.style.animation).toMatch(/\d+ms/);
    act(() => setReduced(true));
    expect(box.style.animation).toBe("none");
  });

  /*
    A page appears anew when the reader goes to another page, and only then. A
    change of the order of the registry or of an anchor in the article is the
    same page: fading it would make the reader wait for what is already there.
  */
  it("appears anew on another page and not on another query of the same page", async () => {
    stubReducedMotion(false);
    mountNavigable(
      [{ path: "/", element: <p>front</p> }, { path: "/registry", element: <p>registry</p> }],
      "/",
      <AppLayout
        mode="light" onToggleMode={() => {}} lang="en" onSetLang={() => {}}
        onOpenSearch={() => {}} failed={false}
      />,
    );
    const first = await screen.findByTestId("reveal");
    act(() => { nav.go!("/?sort=name"); });
    expect(screen.getByTestId("reveal")).toBe(first);
    act(() => { nav.go!("/registry"); });
    expect(await screen.findByText("registry")).toBeInTheDocument();
    expect(screen.getByTestId("reveal")).not.toBe(first);
  });
});
