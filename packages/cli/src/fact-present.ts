/**
 * `fact-present` — the surface's facts must be the SSOT's facts (SPEC §7, #283).
 *
 * The rule the ledger recorded as missing (`PROP-017 §Risks F2`): without it the
 * consistency class of `pasco audit` cannot fail and the differentiator is a style
 * guide. It is offline and deterministic — no network, no clock, no AI.
 *
 * WHAT it compares: the artifact `pasco build` last wrote against the render the
 * SSOT produces TODAY, through `createArtifactResolver` — the same resolver §20.1's
 * artifact axis uses, so there is one render path, not two. The comparison is
 * **symmetric** (a fact the surface adds and a fact it omits are both findings) and
 * it ends with the same question §20.1 asks at file granularity: when the two
 * projected texts differ beyond the fact tokens, that is a finding too. Without the
 * symmetric leg, `pasco status` could report `diverges` while `pasco audit` read
 * clean over the same bytes — two commands disagreeing about one artifact.
 *
 * FACT TOKENS and their classes (SPEC §7.1):
 *   URL     in the surface, not in the render  → `dangling-ref`  (does not resolve)
 *           in the render, not in the surface  → `contradiction` (surface omits it)
 *   DATE    either direction                    → `contradiction`
 *   NUMBER  either direction                    → `contradiction`
 *   TEXT    differs with no token to attribute  → `contradiction`
 *
 * `unsourced-claim` is NOT produced here: "a claim with no evidence" is a question
 * about `evidence[]`/`source`, not about a numeric token. A surface that asserts a
 * different number asserts an incompatible fact — a contradiction.
 *
 * In `pasco check` every finding is WARN: facts warn, schema fails (D12). The class
 * is carried for the consumer that grades it (the audit), never graded here.
 *
 * Declared v1 limits (stated, never silently absent):
 *   - the scope is the surfaces the profile TARGETS (bios · headlines · active ·
 *     keywords.seo · socialHandles · newsletter, #483) **that also DECLARE the
 *     premise** in their catalog (workspace `facts/checks.yaml` ∪ the shipped
 *     `skills/<platform>/checks.yaml`) — the rule never runs a premise nobody
 *     declared (#283/F6). A declared surface with no artifact is reported in
 *     `notRun`; its `notBuildable` subset names the ones `renderArtifact` cannot
 *     produce at any contract lang (a curated row with no body, `github-org` on a
 *     person, a renderer that returns empty), so the "run pasco build" advice is
 *     not offered where it would be false (#490). A declared set that is empty is
 *     itself reported (`declared: []`), so "measured nothing" is never
 *     indistinguishable from "found nothing";
 *   - the engine-owned region only, via `projectArtifact` (§19.5) — chrome a user
 *     adds around it is outside the artifact and is not judged;
 *   - the artifact is compared at every contract lang (§11) and the render with the
 *     fewest findings wins, so a legitimately built `es`/`fr` artifact is not
 *     reported as drifted;
 *   - VIEW-BLIND: the render is the implicit per-platform view. An artifact written
 *     by `pasco build --view <name>` is legitimately different and is reported
 *     against the implicit view — the same declared consequence §20.1's artifact
 *     axis carries, because neither command may guess which view produced the bytes;
 *   - the ledger is not a fact source: no finding derives from
 *     `facts/deployments.yaml` (it is still loaded as part of the workspace).
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { projectArtifact } from "@profile-as-code/artifact";
import type { Lang, LoadedProfile, Platform } from "@profile-as-code/core";
import { factsDir } from "@profile-as-code/core";
import {
  artifactPath,
  candidateLangs,
  createArtifactResolver,
  factIdentity,
  targetedSurfaces,
} from "./publication.js";
import { type CatalogState, catalogState, declaredSurfaces } from "./skill-checks.js";
import { defaultsLang, type Pascorc } from "./workspace.js";

/** The audit's fixed failure classes (SPEC §7.1) — owned by the contract, not by
 *  this rule: `fact-present` only says which class a token difference belongs to. */
export type FactFindingClass = "dangling-ref" | "contradiction" | "unsourced-claim";

/** Stable machine-readable codes (one per difference kind and direction). */
export type FactPresentCode =
  | "fact-present/url-not-in-ssot"
  | "fact-present/url-missing-from-surface"
  | "fact-present/date-not-in-ssot"
  | "fact-present/date-missing-from-surface"
  | "fact-present/number-not-in-ssot"
  | "fact-present/number-missing-from-surface"
  | "fact-present/text-not-in-ssot";

/** The report's key set, in contract order (#489 review). The USER-GUIDE
 *  enumeration and the tests assert against this list, so a key cannot be dropped
 *  from the docs while the engine still emits it — and a key added to the payload
 *  without the guide fails the same test. The runtime object below is the other
 *  side of that assertion, not a reader of this constant. */
export const FACT_PRESENT_KEYS = [
  "catalog",
  "declared",
  "checked",
  "notRun",
  "notBuildable",
  "findings",
] as const;

export interface FactPresentFinding {
  code: FactPresentCode;
  /** Always `warn` (D12): the audit re-grades by class; `check` never fails on a fact. */
  severity: "warn";
  class: FactFindingClass;
  /** Workspace-relative path of the artifact the finding is about. */
  path: string;
  message: string;
}

export interface FactPresentReport {
  /** Whether this package ships a skills tree at all (#253): `not-shipped` means the
   *  catalog cannot declare anything — a bundle state, never "the premise is absent". */
  catalog: CatalogState;
  /** Surfaces whose catalog declares the `fact-present` premise (workspace rows ∪
   *  the shipped skill catalog). Empty = the premise is not declared anywhere, so
   *  the rule had nothing to run on BY CONTRACT — the distinction the payload must
   *  carry, so "not declared" is never read as "clean". */
  declared: string[];
  /** Declared surfaces actually compared (an artifact existed and the workspace
   *  renders it). */
  checked: string[];
  /** Declared surfaces the rule could not run on — no artifact on disk, or no
   *  renderer for this workspace flavor. Never folded into "OK". */
  notRun: string[];
  /** Subset of `notRun` with NO buildable body: no renderer output, no paste
   *  source, no variant body (#483/#490). The distinction matters because
   *  "not built yet" is actionable (run the build) while "not buildable" is not:
   *  the fix is adding a bio row, a renderer, or declaring the surface elsewhere. */
  notBuildable: string[];
  findings: FactPresentFinding[];
}

/**
 * Token scan — ONE pass so a URL's digits are never re-read as a number and a date
 * is never re-read as three numbers. Alternation order is the classification.
 */
const TOKEN = /(https?:\/\/[^\s)<>"'`\]]+)|(\b\d{4}-\d{2}-\d{2}\b)|(\b\d[\d,]*(?:\.\d+)?\b)/g;

/** Trailing prose punctuation is not part of a URL token. */
const TRAILING_PUNCTUATION = /[.,;:!?]+$/;

interface FactTokens {
  urls: Set<string>;
  dates: Set<string>;
  numbers: Set<string>;
}

function tokensOf(text: string): FactTokens {
  const urls = new Set<string>();
  const dates = new Set<string>();
  const numbers = new Set<string>();
  for (const match of factIdentity(text).matchAll(TOKEN)) {
    const url = match[1];
    const date = match[2];
    const number = match[3];
    if (url !== undefined) {
      urls.add(url.replace(TRAILING_PUNCTUATION, "").replace(/\/+$/, ""));
    } else if (date !== undefined) {
      dates.add(date);
    } else if (number !== undefined) {
      numbers.add(number);
    }
  }
  return { urls, dates, numbers };
}

function relativePath(workspace: string, surface: string): string {
  return relative(workspace, artifactPath(workspace, surface)).split("\\").join("/");
}

function urlFinding(
  code: "fact-present/url-not-in-ssot" | "fact-present/url-missing-from-surface",
  path: string,
  message: string,
): FactPresentFinding {
  return {
    code,
    severity: "warn",
    class: code === "fact-present/url-not-in-ssot" ? "dangling-ref" : "contradiction",
    path,
    message,
  };
}

function factFinding(
  code: Exclude<
    FactPresentCode,
    "fact-present/url-not-in-ssot" | "fact-present/url-missing-from-surface"
  >,
  path: string,
  message: string,
): FactPresentFinding {
  return { code, severity: "warn", class: "contradiction", path, message };
}

/** Every fact difference between the surface and one render — both directions. */
function compareTokens(
  built: FactTokens,
  expected: FactTokens,
  path: string,
  surface: string,
): FactPresentFinding[] {
  const findings: FactPresentFinding[] = [];

  for (const url of built.urls) {
    if (expected.urls.has(url)) continue;
    findings.push(
      urlFinding(
        "fact-present/url-not-in-ssot",
        path,
        `${surface}: the surface links to ${url}, which the SSOT render does not carry — a pointer that does not resolve in the current view`,
      ),
    );
  }
  for (const url of expected.urls) {
    if (built.urls.has(url)) continue;
    findings.push(
      urlFinding(
        "fact-present/url-missing-from-surface",
        path,
        `${surface}: the surface omits ${url}, which the SSOT render carries — the surface's facts disagree with the SSOT`,
      ),
    );
  }

  for (const date of built.dates) {
    if (expected.dates.has(date)) continue;
    findings.push(
      factFinding(
        "fact-present/date-not-in-ssot",
        path,
        `${surface}: the surface asserts ${date}, which the SSOT render does not carry — two surfaces disagree on one fact`,
      ),
    );
  }
  for (const date of expected.dates) {
    if (built.dates.has(date)) continue;
    findings.push(
      factFinding(
        "fact-present/date-missing-from-surface",
        path,
        `${surface}: the surface omits ${date}, which the SSOT render carries — the surface's facts disagree with the SSOT`,
      ),
    );
  }

  // A date's digits are already reported above: skip a number that is the year of
  // a date on EITHER side, so one stale date is one finding per direction, not three.
  const dateYears = new Set([...built.dates, ...expected.dates].map((date) => date.slice(0, 4)));
  for (const number of built.numbers) {
    if (expected.numbers.has(number) || dateYears.has(number)) continue;
    findings.push(
      factFinding(
        "fact-present/number-not-in-ssot",
        path,
        `${surface}: the surface asserts the number ${number}, which the SSOT render does not carry — the surfaces disagree on a quantitative fact`,
      ),
    );
  }
  for (const number of expected.numbers) {
    if (built.numbers.has(number) || dateYears.has(number)) continue;
    findings.push(
      factFinding(
        "fact-present/number-missing-from-surface",
        path,
        `${surface}: the surface omits the number ${number}, which the SSOT render carries — the surfaces disagree on a quantitative fact`,
      ),
    );
  }

  return findings;
}

/**
 * The whole-file question §20.1 asks, at this rule's granularity: the projected
 * texts differ beyond every token above, so the difference is prose the fact scan
 * cannot attribute — still the surface disagreeing with the SSOT.
 *
 * #578: the finding distinguishes the cause. When the artifact predates the
 * newest facts/ file, the reader has not built since the last edit — say "run
 * pasco build first" BEFORE suggesting hand-editing. When no facts file is
 * newer, the difference is hand-editing. The comparison reads filesystem
 * mtimes, never a clock.
 */
function textFinding(
  path: string,
  surface: string,
  artifactPredatesFacts: boolean,
): FactPresentFinding {
  return factFinding(
    "fact-present/text-not-in-ssot",
    path,
    artifactPredatesFacts
      ? `${surface}: the surface differs from the SSOT render in text no fact token explains — the artifact predates the current facts/; run pasco build first (a difference that survives a build means the artifact was hand-edited)`
      : `${surface}: the surface differs from the SSOT render in text no fact token explains — no facts/ file is newer than the artifact, so the difference is hand-editing (run pasco build to restore the SSOT render)`,
  );
}

/** The facts/ roots whose edit can change some artifact's bytes — they reach
 *  compile()'s slice or the structuredData assembly. VERIFIED against
 *  compile.ts, structured-data.ts, every renderer and the paste core:
 *  `credentials`/`artifacts`/`skills` ARE read by the github-readme renderer
 *  (index.ts:286,323,343-356), so they stay counted — excluding them would
 *  let a stale github-readme artifact read as hand-editing. In-workspace
 *  media lives at `<workspace>/media/`, outside facts/, so it never entered
 *  this scan. */
export const RENDER_FEEDING_ROOTS: readonly string[] = [
  "identity",
  "experience",
  "projects",
  "publications",
  "skills",
  "bios",
  "headlines",
  "positioning",
  "audiences",
  "keywords",
  "socialHandles",
  "newsletter",
  "podcast",
  "press",
  "flavor",
  "active",
  "credentials",
  "artifacts",
  "faq",
];

/** The facts/ roots verified to reach NO render path — editing one cannot
 *  make an artifact stale, so it must not flip the text-difference branch to
 *  "predates the SSOT": the deploy ledger (`deployments`), the release events
 *  (`releases`), the check catalog (`checks` — it reaches the slice but no
 *  renderer, the paste core or structuredData reads it), the spoken-languages
 *  list (`languages`), `education` and `achievements` (read by completeness
 *  and the log commands, not by compile). The classification is pinned
 *  mechanically: the fact-present stale test asserts every schema root sits
 *  in exactly one of the two sets, so a new root fails CI until classified. */
export const NON_RENDER_ROOTS: readonly string[] = [
  "deployments",
  "releases",
  "checks",
  "languages",
  "education",
  "achievements",
];

const RENDER_FEEDING = new Set(RENDER_FEEDING_ROOTS);

/** The newest mtime among the SSOT files that feed the render (facts/ or the
 *  legacy content/ alias — `factsDir` returns the directory NAME, so join it
 *  to the workspace). Filesystem metadata, not a clock read — deterministic
 *  for a given tree (#578). Only RENDER_FEEDING_ROOTS count: a newer ledger
 *  row, catalog edit or log entry must not flip the branch. */
function newestFactsMtime(workspace: string): number {
  const dir = join(workspace, factsDir(workspace));
  if (!existsSync(dir)) return 0;
  let newest = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    if (!RENDER_FEEDING.has(entry.name.replace(/\.(yaml|yml|toml)$/i, ""))) continue;
    const mtime = statSync(join(dir, entry.name)).mtimeMs;
    if (mtime > newest) newest = mtime;
  }
  return newest;
}

/**
 * Run `fact-present` for one platform (or every surface the profile targets).
 * Pure over the workspace bytes: no write, no network, no clock.
 */
export function factPresentFindings(args: {
  workspace: string;
  profile: LoadedProfile;
  platform?: Platform;
  pascorc: Pascorc;
  /** The workspace's schema-validated check rows — the user half of the catalog. */
  checks: LoadedProfile["checks"];
}): FactPresentReport {
  const resolver = createArtifactResolver({
    workspace: args.workspace,
    profile: args.profile,
    ...(args.pascorc.completeness === undefined
      ? {}
      : { completenessPolicy: args.pascorc.completeness }),
    ...(args.pascorc.selection === undefined ? {} : { selectionPolicy: args.pascorc.selection }),
  });
  const langs = candidateLangs(defaultsLang(args.pascorc) as Lang);
  const candidates: string[] =
    args.platform !== undefined ? [args.platform] : targetedSurfaces(args.profile);
  // The catalog decides WHICH surfaces this premise runs on (#283/F6): a surface
  // that never declared `fact-present` is not measured, and neither is one the
  // user's `facts/checks.yaml` does not name when the skill ships no catalog.
  const declared = declaredSurfaces("fact-present", candidates, args.checks);

  const checked: string[] = [];
  const notRun: string[] = [];
  const notBuildable: string[] = [];
  const findings: FactPresentFinding[] = [];
  // #578: one reading of the SSOT's newest mtime for the whole run, so every
  // surface's stale-vs-hand-edited branch compares against the same facts.
  const factsMtime = newestFactsMtime(args.workspace);

  for (const surface of declared) {
    const artifact = artifactPath(args.workspace, surface);
    const built = existsSync(artifact) ? readFileSync(artifact, "utf8") : undefined;
    // A surface with no artifact — or one this workspace/flavor would never render
    // (`github-org` on a person) — did not run. Absence is not a pass. The render
    // comes from `renderArtifact` — the SAME decision tree `build` executes (the
    // resolver delegates to it), so "buildable" is not a parallel predicate. The
    // emptiness rule is build's own (`text === ""` unbuilds): a schema-legal
    // whitespace bio writes bytes, so it is buildable (#490).
    const renders = langs
      .map((lang) => resolver.render(surface, lang))
      .filter((text): text is string => text !== undefined);
    const buildable = renders.some((text) => text !== "");
    if (built === undefined || !buildable) {
      notRun.push(surface);
      if (!buildable) notBuildable.push(surface);
      continue;
    }
    checked.push(surface);
    const path = relativePath(args.workspace, surface);
    // #578: the artifact predates the current facts → "run pasco build first";
    // otherwise the difference is hand-editing.
    const predates = statSync(artifact).mtimeMs < factsMtime;
    const builtText = projectArtifact(built, surface);
    const builtTokens = tokensOf(builtText);
    const builtIdentity = factIdentity(builtText);

    // Every declared lang is a legitimate build target (§11): grade the artifact
    // against the render that disagrees with it least, not against an assumed one.
    let best: FactPresentFinding[] | undefined;
    let matched = false;
    for (const render of renders) {
      const renderText = projectArtifact(render, surface);
      const candidate = compareTokens(builtTokens, tokensOf(renderText), path, surface);
      const identical = builtIdentity === factIdentity(renderText);
      if (candidate.length === 0 && identical) {
        matched = true;
        best = [];
        break;
      }
      // A text difference with no token to name is ONE finding, counted like one so
      // the per-lang comparison stays fair.
      const graded = candidate.length > 0 ? candidate : [textFinding(path, surface, predates)];
      if (best === undefined || graded.length < best.length) best = graded;
    }
    if (!matched) findings.push(...(best ?? [textFinding(path, surface, predates)]));
  }

  return { catalog: catalogState(), declared, checked, notRun, notBuildable, findings };
}
