/**
 * The copy button under a citation or an example.
 *
 * It confirms a copy only once the browser has confirmed it, keeps the
 * confirmation for a while after the last press rather than the first, and says
 * the outcome to a screen reader as well as to the eye. Where the copy cannot be
 * made it selects the text, so the reader can copy it by hand, and says so.
 */

import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import i18n from "../i18n/index";
import { CopyButton, COPIED_MS } from "../components/CopyButton";

const TEXT = "RAG World: a registry of Retrieval-Augmented Generation technologies";

const clipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
const originalMatchMedia = window.matchMedia;

function setClipboard(value: unknown) {
  Object.defineProperty(navigator, "clipboard", { value, configurable: true });
}

function setReducedMotion(reduced: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: query.includes("prefers-reduced-motion") ? reduced : false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    onchange: null,
    dispatchEvent: () => true,
  })) as unknown as typeof window.matchMedia;
}

afterEach(() => {
  vi.useRealTimers();
  window.matchMedia = originalMatchMedia;
  if (clipboard) Object.defineProperty(navigator, "clipboard", clipboard);
  else delete (navigator as { clipboard?: unknown }).clipboard;
});

/** The text with the button under it, as a snippet lays them out. */
function Snippet() {
  return (
    <div>
      <pre data-testid="text">{TEXT}</pre>
      <CopyButton
        text={TEXT}
        target={() => screen.getByTestId("text")}
      />
    </div>
  );
}

async function press() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: i18n.t("cite.copy") }));
  });
}

describe("a copy", () => {
  it("puts the text on the clipboard and confirms it", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    setClipboard({ writeText });
    render(<Snippet />);
    await press();
    expect(writeText).toHaveBeenCalledWith(TEXT);
    expect(screen.getByText(i18n.t("cite.copied"))).toBeInTheDocument();
    expect(screen.getByTestId("copy-check")).toHaveAttribute("data-shown", "true");
    expect(screen.getByRole("status")).toHaveTextContent(i18n.t("cite.copied"));
  });

  it("says nothing until the browser has answered", async () => {
    setClipboard({ writeText: () => new Promise(() => {}) });
    render(<Snippet />);
    await press();
    expect(screen.queryByText(i18n.t("cite.copied"))).toBeNull();
    expect(screen.getByTestId("copy-check")).toHaveAttribute("data-shown", "false");
  });

  /*
    The name of the button stays the same while the label beside the mark
    changes: a button whose name changed under the reader's finger would be
    announced as another button.
  */
  it("keeps its name while it confirms", async () => {
    setClipboard({ writeText: () => Promise.resolve() });
    render(<Snippet />);
    await press();
    expect(screen.getByRole("button", { name: i18n.t("cite.copy") })).toBeInTheDocument();
  });

  it("takes the confirmation back after a while", async () => {
    vi.useFakeTimers();
    setClipboard({ writeText: () => Promise.resolve() });
    render(<Snippet />);
    await press();
    act(() => { vi.advanceTimersByTime(COPIED_MS + 10); });
    expect(screen.queryByText(i18n.t("cite.copied"))).toBeNull();
    expect(screen.getByTestId("copy-check")).toHaveAttribute("data-shown", "false");
  });

  it("counts the while from the last press, not the first", async () => {
    vi.useFakeTimers();
    setClipboard({ writeText: () => Promise.resolve() });
    render(<Snippet />);
    await press();
    act(() => { vi.advanceTimersByTime(COPIED_MS - 300); });
    await press();
    act(() => { vi.advanceTimersByTime(600); });
    expect(screen.getByText(i18n.t("cite.copied"))).toBeInTheDocument();
  });
});

describe("a copy that cannot be made", () => {
  it.each([
    ["there is no clipboard", undefined],
    ["the browser refuses", { writeText: () => Promise.reject(new Error("denied")) }],
  ])("selects the text for the reader when %s", async (_case, value) => {
    setClipboard(value);
    render(<Snippet />);
    await press();
    expect(screen.queryByText(i18n.t("cite.copied"))).toBeNull();
    expect(screen.getByTestId("copy-check")).toHaveAttribute("data-shown", "false");
    expect(window.getSelection()?.toString()).toBe(TEXT);
    expect(screen.getByRole("status")).toHaveTextContent(i18n.t("cite.copyFailed"));
  });
});

describe("the mark", () => {
  it("turns into a tick with a motion when motion is allowed", async () => {
    setReducedMotion(false);
    setClipboard({ writeText: () => Promise.resolve() });
    render(<Snippet />);
    expect(screen.getByTestId("copy-check").style.transition).toContain("transform");
  });

  it("turns into a tick at once for a reader who asked for reduced motion", async () => {
    setReducedMotion(true);
    setClipboard({ writeText: () => Promise.resolve() });
    render(<Snippet />);
    expect(screen.getByTestId("copy-check").style.transition).toBe("none");
    expect(screen.getByTestId("copy-icon").style.transition).toBe("none");
  });
});
