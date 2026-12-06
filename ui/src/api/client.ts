/** Loading the portal's data.
 *
 * The portal is static: the data is read from artefacts built in advance and
 * sitting beside the build. There is no live server, so a source failing does
 * not make the portal fail — it only makes the data age, which the artefact
 * reports through its build date and its staleness mark.
 */

import type {
  Candidate,
  DigestIssue,
  ResidualMechanism,
  MaturityArtifact,
  RegistryChange,
  RegistryStats,
  RegistryTechnology,
} from "./types";

const DATA = "/data";

/*
  Every artefact is read once per visit and kept.

  A page used to read its data afresh each time it was opened. Going back from
  a card to the registry then drew the registry empty for a moment while its
  eight hundred kilobytes came again, and the browser, restoring the reader's
  place on a page that short, put them at the top: whoever had scrolled to the
  fortieth record and opened it came back to the first. With the data kept, a
  page the reader returns to is drawn whole at once, and their place can be
  given back.

  The artefacts change once a week and a visit lasts minutes, so the price is
  that a tab left open across a weekly update shows the earlier data until it
  is reloaded. A failed read is not kept: it would otherwise stand for the
  whole visit in place of a source that may have come back.
*/
const read = new Map<string, unknown>();
const reading = new Map<string, Promise<unknown>>();

async function fetchJson<T>(name: string): Promise<T> {
  const resp = await fetch(`${DATA}/${name}`);
  if (!resp.ok) {
    throw new Error(`${resp.status}: could not load ${name}`);
  }
  return (await resp.json()) as T;
}

function loadJson<T>(name: string): Promise<T> {
  let pending = reading.get(name) as Promise<T> | undefined;
  if (!pending) {
    pending = fetchJson<T>(name);
    reading.set(name, pending);
    pending.then(
      (value) => { read.set(name, value); },
      () => { reading.delete(name); },
    );
  }
  return pending;
}

/** An artefact already read in this visit, so that a page can be drawn whole at once. */
function alreadyRead<T>(name: string): T | undefined {
  return read.get(name) as T | undefined;
}

/** Forgets what was read. For the tests, each of which serves its own data. */
export function forgetReadData() {
  read.clear();
  reading.clear();
}

/** The maturity map: technologies as points with level, attention and history. */
export async function getMaturityMap(): Promise<MaturityArtifact> {
  return loadJson<MaturityArtifact>("map.json");
}
getMaturityMap.read = () => alreadyRead<MaturityArtifact>("map.json");

/** The whole technology registry; filtering happens in the browser. */
export async function getRegistry(): Promise<{
  count: number;
  built_at: string;
  technologies: RegistryTechnology[];
}> {
  return loadJson("registry.json");
}
getRegistry.read = () => alreadyRead<Awaited<ReturnType<typeof getRegistry>>>("registry.json");

/** The chronicle of registry changes. */
/**
 * One registry record as a file of its own.
 *
 * A card used to read the whole registry for a single record, that is, eight
 * hundred kilobytes for the page people most often arrive at from an outside
 * link. A separate file costs about ten kilobytes and carries exactly the same
 * record.
 */
export async function getTechnology(id: string): Promise<RegistryTechnology> {
  const payload = await loadJson<{ technology: RegistryTechnology }>(`tech/${id}.json`);
  return payload.technology;
}

export async function getChanges(): Promise<{
  built_at: string;
  changes: RegistryChange[];
}> {
  return loadJson("changes.json");
}
getChanges.read = () => alreadyRead<Awaited<ReturnType<typeof getChanges>>>("changes.json");

/** The summary: distribution by level, coverage, freshness. */
export async function getStats(): Promise<RegistryStats> {
  return loadJson<RegistryStats>("stats.json");
}
getStats.read = () => alreadyRead<RegistryStats>("stats.json");

/** The digest issues, newest first. */
export async function getDigest(): Promise<{
  built_at: string;
  issues: DigestIssue[];
}> {
  return loadJson("digest.json");
}
getDigest.read = () => alreadyRead<Awaited<ReturnType<typeof getDigest>>>("digest.json");

/** The residual queue: mechanisms the schema does not express. */
/** Candidates for the registry: work found by the catalogue, awaiting a verdict. */
export async function getCandidates(): Promise<{
  built_at: string;
  candidates: Candidate[];
}> {
  return loadJson("candidates.json");
}

export async function getResiduals(): Promise<{
  built_at: string;
  candidate_threshold: number;
  mechanisms: ResidualMechanism[];
}> {
  return loadJson("residuals.json");
}
getResiduals.read = () => alreadyRead<Awaited<ReturnType<typeof getResiduals>>>("residuals.json");

/** A published release: a fixed state of the registry, the thing to cite. */
export interface Release {
  tag: string;
  /** The persistent identifier, once the release has been deposited. */
  doi?: string;
  released_at?: string;
}

/** The releases, newest first. */
export async function getReleases(): Promise<Release[]> {
  const index = await loadJson<{ releases?: Release[] }>("releases/index.json");
  return index.releases ?? [];
}

/**
 * The map of one release: which records it holds and at what level.
 *
 * The map rather than the registry of the release: it carries the identifier
 * and the level of every record in forty kilobytes, where the registry takes
 * eight hundred to say the same for the purpose of a citation.
 */
export async function getReleaseMap(tag: string): Promise<MaturityArtifact> {
  return loadJson<MaturityArtifact>(`releases/${tag}/map.json`);
}

/**
 * Why a record could not be shown as of a release. The card then shows the
 * current record and says which of the two it was: a release nobody published,
 * or a release that does not hold this record.
 */
export class ReleaseUnavailable extends Error {
  constructor(readonly reason: "unknown" | "lacks", readonly release: string) {
    super(`${reason}: ${release}`);
  }
}

/**
 * One record as a release holds it.
 *
 * The name of the release is checked against the published list before any
 * address is built from it. The name comes from the address bar, and a name
 * nobody published must neither reach the host as a path nor be mistaken for a
 * release.
 */
export async function getReleaseTechnology(
  tag: string, id: string,
): Promise<{ release: Release; technology: RegistryTechnology }> {
  const release = (await getReleases()).find((r) => r.tag === tag);
  if (!release) throw new ReleaseUnavailable("unknown", tag);
  // Read once per visit like every artefact: a second card of the same release
  // does not pay for its eight hundred kilobytes again.
  const registry = loadJson<{ technologies: RegistryTechnology[] }>(`releases/${tag}/registry.json`);
  const technology = (await registry).technologies.find((t) => t.id === id);
  if (!technology) throw new ReleaseUnavailable("lacks", tag);
  return { release, technology };
}
