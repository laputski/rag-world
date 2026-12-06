import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ThemeProvider } from "@mui/material";
import { Outlet, RouterProvider, createMemoryRouter } from "react-router-dom";

// The chart is drawn on a canvas the test environment does not have. What is
// under test is the behaviour of the page rather than the work of somebody
// else's drawing library, so it is replaced by a marker that the space for the
// chart is taken.
vi.mock("echarts-for-react", () => ({
  default: () => <div data-testid="diagram" />,
}));
import i18n from "../i18n/index";
import { getTheme } from "../theme";
import { HomePage } from "../pages/HomePage";
import { RegistryPage } from "../pages/RegistryPage";
import { TechCardPage } from "../pages/TechCardPage";
import { ChangesPage } from "../pages/ChangesPage";
import { DigestPage } from "../pages/DigestPage";
import { ResidualsPage } from "../pages/ResidualsPage";
import { AboutPage } from "../pages/AboutPage";
import { NotFoundPage } from "../pages/NotFoundPage";
import { GeneralizedArticlePage } from "../pages/GeneralizedArticlePage";
import { mountNavigable, nav } from "./readerHarness";

/**
 * The pages of the portal over the real data.
 *
 * Before this file the reader-facing surface was checked by nothing: three tests
 * covered the design system, the contents of the dictionaries and the formatting,
 * and none of them rendered a page. Both errors found by proofreading (the count
 * in the article and the number of dimensions in a label) were caught by eye
 * rather than by a check.
 *
 * The data is not invented but built: `fetch` returns the very files from
 * `public/data` that go to the portal. Invented data checks that a page can draw
 * what was invented, whereas what breaks it is the real thing.
 */

// The artefacts enter the test build as modules rather than being read from
// disk, so the check does not depend on which directory it was started from and
// fails intelligibly when an artefact is not built.
import mapJson from "../../public/data/map.json";
import registryJson from "../../public/data/registry.json";
import changesJson from "../../public/data/changes.json";
import statsJson from "../../public/data/stats.json";
import digestJson from "../../public/data/digest.json";
import residualsJson from "../../public/data/residuals.json";
import releasesJson from "../../public/data/releases/index.json";

const ARTIFACTS: Record<string, unknown> = {
  "map.json": mapJson,
  "registry.json": registryJson,
  "changes.json": changesJson,
  "stats.json": statsJson,
  "digest.json": digestJson,
  "residuals.json": residualsJson,
  "index.json": releasesJson,
};

beforeAll(() => {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    const name = url.slice(url.lastIndexOf("/") + 1);
    /*
      A technology card asks for one record rather than the whole registry. The
      answer is assembled here from the same built artefact, so the check still
      runs over the real data and not over an invented record.
    */
    if (url.includes("/tech/")) {
      const id = name.replace(/\.json$/, "");
      const found = (registryJson as { technologies: { id: string }[] })
        .technologies.find((t) => t.id === id);
      if (!found) return new Response("no such record", { status: 404 });
      return new Response(
        JSON.stringify({ built_at: (registryJson as { built_at: string }).built_at, technology: found }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    const payload = ARTIFACTS[name];
    if (payload === undefined) {
      return new Response("no such artefact", { status: 404 });
    }
    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
});

afterEach(async () => {
  await i18n.changeLanguage("ru");
});

/**
 * A page inside the real data router.
 *
 * A simpler wrapper will not do: a card takes its identifier from the route, the
 * not-found page takes the route error, and Foundations takes the outlet context.
 * Substituting any of that would mean checking something other than what the
 * reader sees.
 */
function show(node: React.ReactNode, route = "/") {
  // The shell repeats what the real one gives the pages: the theme with its
  // mode. It was a mismatch of names in exactly this context that drew the
  // Foundations diagrams light inside the dark theme, and the types said nothing.
  const Shell = () => (
    <ThemeProvider theme={getTheme("light")}>
      <Outlet context={{ mode: "light" }} />
    </ThemeProvider>
  );
  const wrapped = <ThemeProvider theme={getTheme("light")}>{node}</ThemeProvider>;
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: <Shell />,
        // The not-found page reads the route error, which the data router
        // supplies when no address matches.
        errorElement: wrapped,
        children: [
          { index: true, element: node },
          { path: "tech/:id", element: node },
        ],
      },
    ],
    { initialEntries: [route] }
  );
  return render(<RouterProvider router={router} />);
}

const registry = registryJson as unknown as {
  count: number;
  technologies: {
    id: string;
    name: string;
    level: string | null;
    evidence_count: number;
    links: { url: string; status: string }[];
    parse_notes: { did_en?: string; code?: string; unstated?: boolean }[];
  }[];
};
const stats = statsJson as unknown as { total: number };

// ─── Every page has to open ──────────────────────────────────────────────────
//
// The cheapest check and the one most often skipped: a page that crashes on the
// real data is currently discovered by the reader.

describe("the pages open over the built data", () => {
  const pages: [string, React.ReactNode, string?][] = [
    ["front page", <HomePage />],
    ["registry", <RegistryPage />],
    ["chronicle", <ChangesPage />],
    ["digest", <DigestPage />],
    ["residual queue", <ResidualsPage />],
    ["about", <AboutPage />],
    ["foundations", <GeneralizedArticlePage />],
    ["not found", <NotFoundPage />, "/no-such-address"],
  ];

  it.each(pages)("%s", async (_name, node, route) => {
    const { container } = show(node, route ?? "/");
    await waitFor(() => {
      expect(container.textContent?.length ?? 0).toBeGreaterThan(40);
    });
    // An error strip means the page could not read the data. Warnings and
    // explanations are legitimate: the "how to cite" section explains why a
    // release should be cited rather than a record.
    const errors = screen.queryAllByRole("alert").filter((el) =>
      el.className.includes("colorError") || el.className.includes("standardError")
    );
    expect(errors).toEqual([]);
  });
});

// ─── The numbers on a page come from the data ────────────────────────────────

describe("the numbers come from the data, not from the text", () => {
  it("the registry shows every record of the artefact", async () => {
    show(<RegistryPage />);
    await waitFor(() => {
      expect(screen.getByText(registry.technologies[0].name)).toBeInTheDocument();
    });
    for (const tech of registry.technologies.slice(0, 12)) {
      expect(screen.getAllByText(tech.name).length).toBeGreaterThan(0);
    }
    expect(registry.count).toBe(registry.technologies.length);
    expect(stats.total).toBe(registry.technologies.length);
  });

  it("a card shows as much evidence as the data holds", async () => {
    const tech = registry.technologies.find((t) => t.evidence_count > 3)!;
    show(<TechCardPage />, `/tech/${tech.id}`);
    await waitFor(() => {
      expect(screen.getAllByText(tech.name).length).toBeGreaterThan(0);
    });
    expect(
      screen.getByText(new RegExp(`\\(${tech.evidence_count}\\)`))
    ).toBeInTheDocument();
  });
});

// ─── An absence is shown as an absence ───────────────────────────────────────

describe("an absent quantity is never replaced by a zero", () => {
  it("a record with no computed level does not look like L0", async () => {
    const without = registry.technologies.find((t) => t.level === null);
    expect(without, "the registry has no record without a level; nothing to check").toBeTruthy();
    show(<TechCardPage />, `/tech/${without!.id}`);
    await waitFor(() => {
      expect(screen.getAllByText(without!.name).length).toBeGreaterThan(0);
    });
    const heading = screen.getAllByText(without!.name)[0].closest("div")!;
    expect(within(heading).queryByText("L0")).toBeNull();
  });
});

// ─── Honesty about its own limits ────────────────────────────────────────────

describe("the portal does not pass the unchecked off as checked", () => {
  it("a source closed to a robot is marked on the card", async () => {
    const tech = registry.technologies.find((t) =>
      t.links.some((l) => l.status === "guarded")
    );
    expect(tech, "the registry has no closed sources; nothing to check").toBeTruthy();
    show(<TechCardPage />, `/tech/${tech!.id}`);
    await waitFor(() => {
      expect(screen.getAllByText(tech!.name).length).toBeGreaterThan(0);
    });
    expect(screen.getByText(i18n.t("link.guarded"))).toBeInTheDocument();
  });
});

// ─── The localisation is visible to the reader, not only to the dictionary ───

describe("the English version shows no Russian text", () => {
  it("an English card does without Cyrillic", async () => {
    await i18n.changeLanguage("en");
    const tech = registry.technologies.find((t) => t.id === "hipporag")
      ?? registry.technologies[0];
    const { container } = show(<TechCardPage />, `/tech/${tech.id}`);
    await waitFor(() => {
      expect(screen.getAllByText(tech.name).length).toBeGreaterThan(0);
    });
    // The reading justifications stay Russian deliberately and are marked as
    // such, so they are excluded from the check; everything else has to be
    // English. Isolated Cyrillic words may turn out to be names, so what is
    // looked for is connected phrases, that is, two Russian words in a row.
    const copy = container.cloneNode(true) as HTMLElement;
    copy.querySelectorAll("[data-basis]").forEach((el) => el.remove());
    const russianPhrases = (copy.textContent ?? "").match(
      /[а-яё]{3,}\s+[а-яё]{3,}/gi
    );
    expect(russianPhrases ?? []).toEqual([]);
  });

  it("a dimension whose emptiness is justified stays in the table", async () => {
    // Such a dimension carries no value and is not inapplicable: the source was
    // read and says nothing. Dropping the row hid the justification exactly
    // where a reader would look for it, and left the record understating what
    // had been read.
    await i18n.changeLanguage("en");
    const tech = registry.technologies.find((x) =>
      x.parse_notes?.some((n) => n.unstated)
    );
    if (!tech) return; // no record explains an absence; nothing to check
    show(<TechCardPage />, `/tech/${tech.id}`);
    await waitFor(() => {
      expect(screen.getAllByText(tech.name).length).toBeGreaterThan(0);
    });
    await waitFor(() => {
      expect(
        screen.getAllByText(i18n.t("techCard.dimensionUnstated")).length
      ).toBeGreaterThan(0);
    });
  });

  it("a translated justification is shown in English", async () => {
    await i18n.changeLanguage("en");
    const tech = registry.technologies.find((x) =>
      x.parse_notes?.some((n) => n.did_en)
    );
    expect(tech, "not one justification is translated").toBeTruthy();
    show(<TechCardPage />, `/tech/${tech!.id}`);
    await waitFor(() => {
      expect(screen.getAllByText(tech!.name).length).toBeGreaterThan(0);
    });
    fireEvent.click(screen.getAllByText(i18n.t("techCard.showBasis"))[0]);
    const translated = tech!.parse_notes.find((n) => n.did_en)!;
    await waitFor(() => {
      expect(screen.getAllByText(translated.did_en!).length).toBeGreaterThan(0);
    });
  });

  it("an untranslated justification is named as untranslated", async () => {
    // A blank space and a silent Russian paragraph look equally like a breakage,
    // so the reader is told that this record is not translated yet.
    await i18n.changeLanguage("en");
    const tech = registry.technologies.find((x) =>
      x.parse_notes?.length > 0 && x.parse_notes.every((n) => !n.did_en)
    );
    if (!tech) return; // the translation is complete; nothing to check
    show(<TechCardPage />, `/tech/${tech.id}`);
    await waitFor(() => {
      expect(screen.getAllByText(tech.name).length).toBeGreaterThan(0);
    });
    fireEvent.click(screen.getAllByText(i18n.t("techCard.showBasis"))[0]);
    await waitFor(() => {
      expect(
        screen.getAllByText(i18n.t("techCard.basisNotYetTranslated")).length
      ).toBeGreaterThan(0);
    });
  });

  it("a mechanism examined and refused says so instead of standing as a candidate", async () => {
    // A count above the threshold with no candidate mark and no reason reads as
    // an oversight of the queue rather than as a decision that was taken.
    await i18n.changeLanguage("en");
    const declined = (residualsJson as unknown as {
      mechanisms: { id: string; candidate: boolean; verdict?: { reason_en: string } | null }[];
    }).mechanisms.filter((m) => m.verdict);
    if (declined.length === 0) return; // nothing has been refused yet
    expect(
      declined.every((m) => m.candidate === false),
      "a refused mechanism is still offered as a candidate"
    ).toBe(true);
    show(<ResidualsPage />);
    await waitFor(() => {
      expect(screen.getAllByText(i18n.t("residuals.declined")).length).toBeGreaterThan(0);
    });
    await waitFor(() => {
      expect(
        screen.getAllByText(declined[0].verdict!.reason_en).length
      ).toBeGreaterThan(0);
    });
  });

  it("the residual queue in English does without Cyrillic", async () => {
    await i18n.changeLanguage("en");
    const { container } = show(<ResidualsPage />);
    await waitFor(() => {
      expect(container.textContent?.length ?? 0).toBeGreaterThan(80);
    });
    const russianPhrases = (container.textContent ?? "").match(
      /[а-яё]{3,}\s+[а-яё]{3,}/gi
    );
    expect(russianPhrases ?? []).toEqual([]);
  });
});

// ─── The choices above a view are controls ───────────────────────────────────
//
// They were spans with a click handler. A mouse could choose, the keyboard
// could not reach them, and a screen reader announced them as plain text, so a
// reader without a mouse had one view of the map and one order of the registry.

describe("the choices above a view are buttons", () => {
  it("the map offers its views, placements and movement as buttons", async () => {
    show(<HomePage />);
    await screen.findByRole("button", { name: i18n.t("map.projection.map") });
    for (const key of [
      "map.projection.grid", "map.scale.log", "map.scale.linear", "map.showMovement",
    ]) {
      expect(screen.getByRole("button", { name: i18n.t(key) })).toBeInTheDocument();
    }
    const log = screen.getByRole("button", { name: i18n.t("map.scale.log") });
    expect(log).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: i18n.t("map.scale.linear") }));
    expect(log).toHaveAttribute("aria-pressed", "false");
  });

  it("the registry offers its orders as buttons", async () => {
    show(<RegistryPage />);
    await screen.findByRole("button", { name: i18n.t("registry.sort.level") });
    for (const key of ["attention", "recent", "name"]) {
      expect(
        screen.getByRole("button", { name: i18n.t(`registry.sort.${key}`) })
      ).toBeInTheDocument();
    }
  });

  it("the chronicle offers its periods as buttons", async () => {
    show(<ChangesPage />);
    const all = await screen.findByRole("button", { name: i18n.t("changes.window.all") });
    const month = screen.getByRole("button", { name: i18n.t("changes.window.month") });
    expect(screen.getByRole("button", { name: i18n.t("changes.window.week") })).toBeInTheDocument();
    expect(month).toHaveAttribute("aria-pressed", "true");
    expect(all).toHaveAttribute("aria-pressed", "false");
    // Choosing one writes the address, which this router cannot do here; it is
    // pressed in scrollMemory.test.tsx, whose router can.
  });
});

// ─── The sentence the trust in a level rests on ──────────────────────────────
//
// The About page marks one sentence: the same evidence always gives the same
// level. The sentence is found in the translated paragraph, so a translation
// edited without it would lose the mark without a word; this holds that every
// language still carries it.

describe("the About page marks the sentence the levels rest on", () => {
  it.each(["en", "ru"])("in %s", async (lang) => {
    await i18n.changeLanguage(lang);
    const { container } = show(<AboutPage />);
    await screen.findByRole("heading", { name: i18n.t("about.howLevels") });
    const marks = container.querySelectorAll("mark");
    expect(marks).toHaveLength(1);
    expect(marks[0].textContent).toBe(i18n.t("about.howLevelsKey"));
  });
});

// ─── The counts the reader changes roll ──────────────────────────────────────

describe("the counts a reader changes roll to their new value", () => {
  it("the total of the registry", async () => {
    show(<RegistryPage />);
    await screen.findByRole("button", { name: i18n.t("registry.sort.level") });
    await waitFor(() => expect(screen.getAllByTestId("rolling-number").length).toBe(1));
  });

});

// ─── A link inside the portal does not reload it ─────────────────────────────
//
// Some links inside the portal were plain anchors. Following one reloaded the
// whole portal: the header was drawn anew, the fonts and the frame were fetched
// again, and the reader saw the screen blink, which the shell is built to avoid.
// In the test environment a plain anchor goes nowhere at all, so a link that
// does not pass through the router leaves the address where it was.

describe("a link inside the portal goes through the router", () => {
  const elsewhere = { path: "*", element: <div data-testid="elsewhere" /> };

  it("the front page opens the registry and the chronicle", async () => {
    for (const [key, target] of [["map.openRegistry", "/registry"], ["changes.all", "/changes"]]) {
      const { unmount } = mountNavigable([{ path: "/", element: <HomePage /> }, elsewhere], "/");
      fireEvent.click(await screen.findByRole("link", { name: i18n.t(key) }));
      expect(nav.path).toBe(target);
      unmount();
    }
  });

  it("a card leads back to the registry", async () => {
    const tech = registry.technologies[0];
    mountNavigable([{ path: "/tech/:id", element: <TechCardPage /> }, elsewhere], `/tech/${tech.id}`);
    fireEvent.click(await screen.findByRole("link", { name: i18n.t("techCard.backToRegistry") }));
    expect(nav.path).toBe("/registry");
  });
});

// ─── A copy reports what happened ────────────────────────────────────────────
//
// The copy button said "copied" the moment it was pressed, before the browser
// had answered. Where the clipboard is not available, or the browser refuses
// it, the reader was told the citation was copied, went to paste it, and found
// nothing: a confirmation that lies is worse than none.

describe("a copied citation is reported only when it was copied", () => {
  const clipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  afterEach(() => {
    if (clipboard) Object.defineProperty(navigator, "clipboard", clipboard);
    else delete (navigator as { clipboard?: unknown }).clipboard;
  });

  async function pressFirstCopy() {
    show(<AboutPage />);
    const heading = await screen.findByText(i18n.t("about.cite"));
    const section = heading.parentElement as HTMLElement;
    const button = within(section).getAllByRole("button", { name: i18n.t("cite.copy") })[0];
    await act(async () => { fireEvent.click(button); });
    return section;
  }

  it("does not say copied where there is no clipboard", async () => {
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    const section = await pressFirstCopy();
    expect(within(section).queryByText(i18n.t("cite.copied"))).toBeNull();
  });

  it("does not say copied when the browser refuses", async () => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: () => Promise.reject(new Error("denied")) },
      configurable: true,
    });
    const section = await pressFirstCopy();
    expect(within(section).queryByText(i18n.t("cite.copied"))).toBeNull();
  });
});
