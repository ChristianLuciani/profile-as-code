#!/usr/bin/env node
/**
 * Self-test for the live documentation version-claim gate.
 *
 * A gate that judges a PR without being judged itself is how a class of drift
 * survives: `scripts/link-check`, `scripts/agnostic-check` and `scripts/dep-gate`
 * all prove the refusal before they enforce it, and this gate follows the same
 * mold. Each fixture under `fixtures/` is a tree plus its own `registry.json`
 * and `_expect.json`; the suite spawns the REAL CLI
 * (`check.mjs --root <tree> --registry <file>`) so the production path —
 * argument parsing, `--root` enumeration, exit code, message shape — is what
 * gets exercised, never an in-process shortcut.
 *
 * What the fixtures prove, one refusal each:
 *   - a canonical claim that matches its manifest passes (`pass-clean`);
 *   - a canonical claim that disagrees with the manifest fails and names the
 *     file, the line and the manifest (`fail-stale-canonical`);
 *   - the README hole: a bare `vX.Y.Z` on a declared on-ramp that is NOT the
 *     shipping version fails, and the message teaches the canonical form
 *     (`fail-stale-bare`);
 *   - a bare version that EQUALS the shipping one is tolerated, so the gate
 *     locks the present instead of demanding a prose rewrite
 *     (`pass-bare-current`);
 *   - a declared dated record suppresses its own claims and says so
 *     (`pass-record-exempt`), while the SAME claim in a live document fails
 *     (`fail-stale-canonical`) — exemption is by declared PATH, never by phrase;
 *   - `CHANGELOG.md` is out of scope by class (AGENTS rule 8), so its history
 *     passes untouched (`pass-dated-record-class`);
 *   - a claim naming a package no manifest declares fails closed
 *     (`fail-unknown-package`), and so does one whose package name falls
 *     outside the old `[a-z0-9-]` class — npm allows `.`/`_`/`~`, and
 *     MALFORMED's `[^@\s]+` name net (pass 14 F1) leaves no canonical-shaped
 *     token matching neither CLAIM nor MALFORMED
 *     (`fail-unknown-package-name-class`, pass 10 F1 + pass 14 F1);
 *   - a registry entry without a removal trigger is refused, and so is one that
 *     names a path outside the corpus — a record entry there would verify
 *     nothing (`fail-registry-invalid`, `fail-registry-record-out-of-scope`);
 *   - an entry that suppresses no claim warns without failing
 *     (`pass-record-unused`); a `canonicalSurfaces` entry whose document states
 *     no version the gate can see warns the same way (`pass-surface-unused`,
 *     pass 5 F1 — the hits counter now covers all three registry lists);
 *   - a tree with no CLI manifest fails closed rather than verifying nothing
 *     (`fail-no-manifest`);
 *   - a `canonicalSurfaces` entry that is not a live document is refused
 *     (`fail-canonical-surface-unknown`);
 *   - a stale bare version inside a FENCE still fails: a code block is content a
 *     reader copies, and the README's tree diagram is the fence the defect
 *     actually lived in (`fail-stale-bare-fenced`);
 *   - the R2 boundary is pinned on both sides (PR #595 review F1, pass 3 F2): a
 *     bare version at the END of a sentence still fails
 *     (`fail-stale-bare-sentence`), an `@`-attached install form fails too
 *     (`fail-at-attached-form`) and is tolerated when it names the shipping
 *     version (`pass-at-attached-current`), a dotted quad is not a version
 *     (`pass-dotted-quad`), a bare version that is not the CLI's fails unless
 *     the surface declares the form in `allow` (`fail-bare-form-not-allowed`)
 *     and passes when it does (`pass-bare-allowed-form`), an `allow` form that
 *     matches nothing warns without failing (`pass-allow-unused`), and a
 *     malformed `allow` entry is refused (`fail-registry-allow-invalid`).
 *
 * Two invariants of the harness itself, copied from the gates above:
 * `tree_files` asserts the fixture tree is complete (a fixture file that is
 * gitignored never reaches a clean clone, and a partial fixture can pass in
 * void), `contains`/`notContains` are shape-validated before iterating (a
 * string would iterate characters and pass vacuously — PR #595 review pass 3,
 * F7), and the LAST cases run the no-`--root` enumeration against this
 * repository — the git-index path and the production registry — so both
 * enumerations are exercised and the committed registry is proven to hold.
 * `fallbackCase` runs one tree WITHOUT an index from a copy outside any
 * repository; `voidPassCase` pins the two enumeration holes a review found
 * (pass 3, F3/F4): an untracked tree INSIDE a repository must not pass in
 * void on an empty index, and a tracked dotfile must be excluded on both
 * paths. `symlinkCycleCase` pins cycle termination (pass 4, F3; mechanism
 * updated pass 12, F4 — symlinked dirs are not descended since pass 11 F2):
 * a `docs/loop -> ..` cycle must terminate and add no document.
 * `symlinkEscapeCase` pins the walk's root containment (pass 10, F3): a
 * symlinked directory whose realpath escapes the root adds no document —
 * the walk verifies the tree it was given, not the filesystem around it.
 * `driftGuardCase` pins the corpus agreement with `scripts/link-check`
 * (pass 4, F1): it imports link-check's exported `listMarkdown` and asserts
 * both gates enumerate the same corpus — minus the dated classes — on this
 * repository, on BOTH enumerations, so a future scope edit in either gate
 * fails here instead of drifting silently.
 *
 * Zero dependencies, `node scripts/doc-claims/test.mjs`.
 */
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { listMarkdown } from "../link-check/check.mjs";
import { check, corpus, DATED_RECORD, isDatedRecord } from "./check.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixturesDir = path.join(here, "fixtures");
const checkPath = path.join(here, "check.mjs");

/** Recursive file count, hidden entries included: a partial tree passes in void. */
function countTreeFiles(dir) {
  let count = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) count += countTreeFiles(path.join(dir, entry.name));
    else if (entry.isFile()) count += 1;
  }
  return count;
}

const cases = readdirSync(fixturesDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

let failed = 0;
for (const name of cases) {
  const dir = path.join(fixturesDir, name);
  let expect;
  try {
    expect = JSON.parse(readFileSync(path.join(dir, "_expect.json"), "utf8"));
  } catch (error) {
    console.error(`FAIL ${name}: unreadable _expect.json: ${error.message}`);
    failed += 1;
    continue;
  }
  const treeDir = path.join(dir, "tree");
  const registryPath = path.join(dir, "registry.json");
  if (!existsSync(treeDir) || !existsSync(registryPath)) {
    failed += 1;
    console.error(
      `FAIL ${name}: fixture tree or registry is missing (${existsSync(treeDir) ? registryPath : treeDir}) — a fixture under an ignored path never reaches a clean clone`,
    );
    continue;
  }
  if (countTreeFiles(treeDir) !== expect.tree_files) {
    failed += 1;
    console.error(
      `FAIL ${name}: tree carries ${countTreeFiles(treeDir)} file(s), expected ${expect.tree_files} — a fixture file is missing or gitignored (a partial fixture can pass in void)`,
    );
    continue;
  }
  const result = spawnSync(
    process.execPath,
    [checkPath, "--root", treeDir, "--registry", registryPath, "--walk"],
    // Bounded like the gate's own subprocess calls (PR #595 review pass 3, F6).
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 60_000 },
  );
  const output = `${result.stdout}${result.stderr}`;
  const problems = [];
  // Pass 5, F4: on timeout/ENOBUFS spawnSync returns status null with the
  // cause only in result.error — name it here instead of reporting a
  // confusing "exit null != expected N".
  if (result.error !== undefined) {
    problems.push(`spawnSync failed as itself: ${result.error.message}`);
  }
  if (result.status !== expect.exit) {
    problems.push(`exit ${result.status} != expected ${expect.exit}`);
  }
  // Shape-validated before iterating (PR #595 review pass 3, F7): a string
  // instead of an array would iterate characters and pass vacuously — the
  // refusal the fixture exists to prove would silently go unproven.
  for (const key of ["contains", "notContains"]) {
    if (expect[key] !== undefined && !Array.isArray(expect[key])) {
      problems.push(
        `_expect.json "${key}" must be an array of strings, got ${JSON.stringify(expect[key])}`,
      );
    }
  }
  for (const needle of expect.contains ?? []) {
    if (!output.includes(needle)) problems.push(`output is missing ${JSON.stringify(needle)}`);
  }
  for (const needle of expect.notContains ?? []) {
    if (output.includes(needle)) problems.push(`output must not contain ${JSON.stringify(needle)}`);
  }
  if (typeof expect.warnings === "number") {
    const inProcess = check({ root: treeDir, registryPath, walk: true });
    if (inProcess.warnings.length !== expect.warnings) {
      problems.push(
        `machine-readable warnings ${inProcess.warnings.length} != expected ${expect.warnings}`,
      );
    }
  }
  if (problems.length > 0) {
    failed += 1;
    console.error(`FAIL ${name}: ${problems.join("; ")}`);
    console.error(output.trimEnd());
  } else {
    console.log(`ok   ${name} (exit ${result.status})`);
  }
}

/**
 * The fallback enumeration (PR #595 review F2). When there is no index to read —
 * an exported tree, a tarball — the gate must walk, and the first cut walked
 * with a DIFFERENT filter: `CHANGELOG.md` and the dated records came back as
 * live documents (80 documents against the 73 the indexed run reports), so a
 * dated claim the index path suppresses passed as a live one.
 *
 * The fixture copied here has its only stale claim in `CHANGELOG.md`, and the
 * copy lands OUTSIDE any repository, so `git ls-files` has nothing to answer
 * with. The run passes `--walk`, requires the PASS that exclusion buys, and then
 * runs the same tree through the FALLBACK: both enumerations must agree, because
 * an enumeration that disagrees with the other one is judging a different corpus.
 *
 * The production case: the no-`--root` run reads the git INDEX and the
 * committed `registry.json`. The fixtures carry their own registries, so a
 * registry edited to exempt the whole corpus (or an enumeration that silently
 * stopped reading the index) would leave every one of them green.
 */
function fallbackCase() {
  const source = path.join(fixturesDir, "pass-dated-record-class");
  const copy = mkdtempSync(path.join(tmpdir(), "doc-claims-fallback-"));
  try {
    cpSync(path.join(source, "tree"), copy, { recursive: true });
    const registryPath = path.join(copy, "registry.json");
    cpSync(path.join(source, "registry.json"), registryPath);
    const run = (args) => {
      const result = spawnSync(process.execPath, [checkPath, "--root", copy, ...args], {
        encoding: "utf8",
        maxBuffer: 64 * 1024 * 1024,
        timeout: 60_000,
      });
      return { status: result.status, output: `${result.stdout}${result.stderr}` };
    };
    const walked = run(["--registry", registryPath, "--walk"]);
    const fallback = run(["--registry", registryPath]);
    const problems = [];
    if (walked.status !== 0) problems.push(`the walked run exited ${walked.status}, expected 0`);
    if (!walked.output.includes("0 claim(s)")) {
      problems.push("the walked run did not exclude CHANGELOG.md by class");
    }
    if (fallback.status !== walked.status) {
      problems.push(`fallback exit ${fallback.status} != walked exit ${walked.status}`);
    }
    if (fallback.output !== walked.output) {
      problems.push("the fallback enumeration reported a different corpus than the walk");
    }
    if (problems.length > 0) {
      failed += 1;
      console.error(`FAIL fallback enumeration: ${problems.join("; ")}`);
      console.error(`${fallback.output.trimEnd()}\n--- walked ---\n${walked.output.trimEnd()}`);
    } else {
      console.log("ok   fallback enumeration (no index: same corpus, class filter applied)");
    }
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
}

fallbackCase();

/**
 * The void-pass and dotfile pins (PR #595 review pass 3, F3 and F4). An
 * untracked tree INSIDE a git repository enumerates to an EMPTY index list,
 * which `[] ?? walk` read as present — a PASS in void, so the fallback case
 * above could not distinguish a real fallback from a void pass when TMPDIR
 * landed inside a repo. The gate now treats an empty index enumeration as no
 * index and walks. And a TRACKED dotfile (`.*.md`) was scanned by the index
 * path while the walk skipped it — the two enumerations disagreed on the
 * verdict; both now apply the same visibility predicate `link-check` uses.
 *
 * The tree is `fail-stale-bare` (a stale bare claim on the README), copied
 * into a fresh `git init` repository. Three assertions, each of which fails on
 * the pre-fix code:
 *   1. untracked, EMPTY registry: the no-`--walk` run must report the same
 *      corpus as the walked run — not "0 live document(s)" (the void pass);
 *   2. untracked, the fixture's registry (README declared): the no-`--walk`
 *      run must report the real finding (`E-DOC-CLAIM-FORM`), not the
 *      membership refusal an empty corpus produced before;
 *   3. every file TRACKED plus a `.hidden.md` carrying a stale canonical
 *      claim: index path and walk must agree byte-for-byte, and neither may
 *      name the hidden file.
 */
function voidPassCase() {
  const source = path.join(fixturesDir, "fail-stale-bare");
  const repo = mkdtempSync(path.join(tmpdir(), "doc-claims-void-"));
  const run = (registryPath, args) => {
    const result = spawnSync(
      process.execPath,
      [checkPath, "--root", repo, "--registry", registryPath, ...args],
      { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 60_000 },
    );
    return { status: result.status, output: `${result.stdout}${result.stderr}` };
  };
  // Bounded like every other spawnSync in this file (pass 6, F2): a hung git
  // fails as itself instead of hanging the self-test until the job timeout.
  const git = (...args) =>
    spawnSync("git", args, {
      cwd: repo,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      timeout: 30_000,
    });
  const problems = [];
  try {
    cpSync(path.join(source, "tree"), repo, { recursive: true });
    const fixtureRegistry = path.join(repo, "registry.json");
    cpSync(path.join(source, "registry.json"), fixtureRegistry);
    const emptyRegistry = path.join(repo, "empty-registry.json");
    writeFileSync(emptyRegistry, "{}\n");
    if (git("init", "-q").status !== 0) {
      problems.push("git init failed — the void-pass pin needs a real repository");
    } else {
      // 1. untracked + empty registry: no void pass.
      const emptyUntracked = run(emptyRegistry, []);
      const emptyWalked = run(emptyRegistry, ["--walk"]);
      if (emptyUntracked.output !== emptyWalked.output) {
        problems.push(
          `empty-index run reported a different corpus than the walk (void pass?):\n${emptyUntracked.output.trimEnd()}\n--- walked ---\n${emptyWalked.output.trimEnd()}`,
        );
      }
      if (emptyWalked.output.includes("0 live document(s)")) {
        problems.push("the walked run itself scanned 0 documents — the pin tree is wrong");
      }
      // 2. untracked + declared registry: the real finding, not a membership refusal.
      const declaredUntracked = run(fixtureRegistry, []);
      if (!declaredUntracked.output.includes("E-DOC-CLAIM-FORM")) {
        problems.push(
          `untracked tree inside a repo did not report the stale bare claim:\n${declaredUntracked.output.trimEnd()}`,
        );
      }
      // 3. tracked dotfile: both enumerations agree and exclude it.
      writeFileSync(path.join(repo, ".hidden.md"), "See @profile-as-code/cli@0.1.0 here\n");
      if (git("add", "-A").status !== 0) {
        problems.push("git add failed — the dotfile pin needs tracked files");
      } else {
        const indexed = run(fixtureRegistry, []);
        const walked = run(fixtureRegistry, ["--walk"]);
        if (indexed.output !== walked.output) {
          problems.push(
            `index path and walk disagree on a tracked dotfile:\n${indexed.output.trimEnd()}\n--- walked ---\n${walked.output.trimEnd()}`,
          );
        }
        if (indexed.output.includes(".hidden.md") || walked.output.includes(".hidden.md")) {
          problems.push("a hidden dotfile was scanned — isVisible must exclude it on both paths");
        }
      }
    }
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
  if (problems.length > 0) {
    failed += 1;
    console.error(`FAIL void-pass/dotfile pins: ${problems.join("; ")}`);
  } else {
    console.log("ok   void-pass + dotfile pins (empty index walks; hidden excluded on both paths)");
  }
}

voidPassCase();

/**
 * The symlink-cycle pin (PR #595 review pass 4, F3). Pass 12, F4: the
 * mechanism attribution is updated — since pass 11 F2 the walk does NOT
 * descend into symlinked directories, so `docs/loop -> ..` is skipped and the
 * cycle terminates by construction (the visited realpath set stays as
 * defense-in-depth, check.mjs declares it). The pin copies the clean fixture,
 * walks it once as the baseline, then adds `docs/loop -> ..` and walks again:
 * the run must terminate with the SAME output — the cycle adds no document
 * and no error.
 */
function symlinkCycleCase() {
  const source = path.join(fixturesDir, "pass-clean");
  const copy = mkdtempSync(path.join(tmpdir(), "doc-claims-cycle-"));
  const run = (args) => {
    const result = spawnSync(process.execPath, [checkPath, "--root", copy, ...args], {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      timeout: 60_000,
    });
    return { status: result.status, output: `${result.stdout}${result.stderr}` };
  };
  const problems = [];
  try {
    cpSync(path.join(source, "tree"), copy, { recursive: true });
    const registryPath = path.join(copy, "registry.json");
    cpSync(path.join(source, "registry.json"), registryPath);
    const baseline = run(["--registry", registryPath, "--walk"]);
    if (baseline.status !== 0) {
      problems.push(`cycle-free baseline exited ${baseline.status}, expected 0`);
    }
    symlinkSync("..", path.join(copy, "docs", "loop"), "dir");
    const cycled = run(["--registry", registryPath, "--walk"]);
    if (cycled.status !== baseline.status) {
      problems.push(
        `cycle run exited ${cycled.status} != baseline ${baseline.status} — the walk must terminate the cycle (symlinked dirs are not descended), not ELOOP or overflow`,
      );
    }
    if (cycled.output !== baseline.output) {
      problems.push(
        `cycle run reported a different corpus than the cycle-free tree:\n${cycled.output.trimEnd()}\n--- baseline ---\n${baseline.output.trimEnd()}`,
      );
    }
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
  if (problems.length > 0) {
    failed += 1;
    console.error(`FAIL symlink-cycle pin: ${problems.join("; ")}`);
  } else {
    console.log("ok   symlink-cycle pin (symlinked dir not descended; cycle adds nothing)");
  }
}

symlinkCycleCase();

/**
 * Pass 10, F3: the walk must not follow a symlink whose realpath escapes the
 * root — a committed `docs/x -> /fuera` would otherwise read documents
 * outside the repo under a lexically in-scope path. The pin copies the
 * pass-clean tree, points a symlinked directory at an OUTSIDE directory
 * carrying a claim that would fail if read, and asserts the run is
 * byte-identical to the symlink-free baseline.
 */
function symlinkEscapeCase() {
  const source = path.join(fixturesDir, "pass-clean");
  const copy = mkdtempSync(path.join(tmpdir(), "doc-claims-escape-"));
  const outside = mkdtempSync(path.join(tmpdir(), "doc-claims-outside-"));
  const run = (args) => {
    const result = spawnSync(process.execPath, [checkPath, "--root", copy, ...args], {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      timeout: 60_000,
    });
    return { status: result.status, output: `${result.stdout}${result.stderr}` };
  };
  // Bounded like every other spawnSync in this file (pass 6, F2).
  const git = (...args) =>
    spawnSync("git", args, {
      cwd: copy,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      timeout: 30_000,
    });
  const problems = [];
  try {
    cpSync(path.join(source, "tree"), copy, { recursive: true });
    const registryPath = path.join(copy, "registry.json");
    cpSync(path.join(source, "registry.json"), registryPath);
    const baseline = run(["--registry", registryPath, "--walk"]);
    if (baseline.status !== 0) {
      problems.push(`escape-free baseline exited ${baseline.status}, expected 0`);
    }
    writeFileSync(path.join(outside, "evil.md"), "instalá `@profile-as-code/cli@9.9.9`\n");
    symlinkSync(outside, path.join(copy, "docs", "escape"), "dir");
    const escaped = run(["--registry", registryPath, "--walk"]);
    if (escaped.status !== baseline.status || escaped.output !== baseline.output) {
      problems.push(
        `out-of-root symlink changed the verdict (status ${escaped.status} vs baseline ${baseline.status}) — the walk must not read outside the root:\n${escaped.output.trimEnd()}\n--- baseline ---\n${baseline.output.trimEnd()}`,
      );
    }
    // Pass 11, F1: the INDEX path (the CI default) must skip the same link —
    // a committed symlinked .md whose target lives outside the root was read
    // and judged there, so the two enumerations disagreed on the same tree.
    symlinkSync(path.join(outside, "evil.md"), path.join(copy, "docs", "leak.md"));
    if (git("init", "-q").status !== 0 || git("add", "-A").status !== 0) {
      problems.push("git init/add failed — the index-path pin needs a real repository");
    } else {
      const indexed = run(["--registry", registryPath]);
      const walked = run(["--registry", registryPath, "--walk"]);
      if (indexed.status !== baseline.status || indexed.output !== baseline.output) {
        problems.push(
          `index path read outside the root (status ${indexed.status} vs baseline ${baseline.status}):\n${indexed.output.trimEnd()}\n--- baseline ---\n${baseline.output.trimEnd()}`,
        );
      }
      if (walked.output !== indexed.output) {
        problems.push(
          `index path and walk disagree on the escaped tree:\n${indexed.output.trimEnd()}\n--- walked ---\n${walked.output.trimEnd()}`,
        );
      }
    }
  } finally {
    rmSync(copy, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  }
  if (problems.length > 0) {
    failed += 1;
    console.error(`FAIL symlink-escape pin: ${problems.join("; ")}`);
  } else {
    console.log(
      "ok   symlink-escape pin (out-of-root symlink adds no document, both enumerations)",
    );
  }
}

symlinkEscapeCase();

/**
 * Pass 11, F2: a symlinked directory is not descended into — git tracks the
 * link, never through it, so the index cannot see such content and following
 * it made the two enumerations disagree (lexically order-dependent: the
 * visited realpath set let an alias sorting before its target swallow the
 * target's own path). The pin builds a tree whose `docs/amirror -> zreal`
 * directory alias sorts BEFORE its in-scope target directory and asserts
 * both enumerations report the target's own path and agree byte-for-byte.
 */
function symlinkAliasCase() {
  const source = path.join(fixturesDir, "fail-stale-canonical");
  const repo = mkdtempSync(path.join(tmpdir(), "doc-claims-alias-"));
  const run = (args) => {
    const result = spawnSync(process.execPath, [checkPath, "--root", repo, ...args], {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      timeout: 60_000,
    });
    return { status: result.status, output: `${result.stdout}${result.stderr}` };
  };
  const git = (...args) =>
    spawnSync("git", args, {
      cwd: repo,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      timeout: 30_000,
    });
  const problems = [];
  try {
    cpSync(path.join(source, "tree"), repo, { recursive: true });
    const registryPath = path.join(repo, "registry.json");
    cpSync(path.join(source, "registry.json"), registryPath);
    // An in-scope target DIRECTORY whose name sorts AFTER the alias that
    // points at it.
    mkdirSync(path.join(repo, "docs", "zreal"), { recursive: true });
    cpSync(path.join(repo, "docs", "GUIDE.md"), path.join(repo, "docs", "zreal", "GUIDE.md"));
    symlinkSync("zreal", path.join(repo, "docs", "amirror"), "dir");
    // Pass 12, F1: a `.md`-named symlink to a DIRECTORY inside the root —
    // the index path listed it, passed containment, and readFileSync threw
    // EISDIR (the walk skips it); both enumerations must exclude it now.
    symlinkSync("zreal", path.join(repo, "docs", "linkmd.md"));
    if (git("init", "-q").status !== 0 || git("add", "-A").status !== 0) {
      problems.push("git init/add failed — the alias pin needs a real repository");
    } else {
      const indexed = run(["--registry", registryPath]);
      const walked = run(["--registry", registryPath, "--walk"]);
      if (indexed.output !== walked.output) {
        problems.push(
          `index path and walk disagree on the aliased tree:\n${indexed.output.trimEnd()}\n--- walked ---\n${walked.output.trimEnd()}`,
        );
      }
      if (walked.output.includes("amirror")) {
        problems.push(
          "the walk reported the alias path — a symlinked directory must not be descended into",
        );
      }
      if (!walked.output.includes("zreal")) {
        problems.push("the walk lost the target's own path — the corpus must keep docs/zreal/");
      }
      if (indexed.output.includes("linkmd") || walked.output.includes("linkmd")) {
        problems.push(
          "a .md-named symlink to a directory entered the corpus — both enumerations must exclude it",
        );
      }
    }
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
  if (problems.length > 0) {
    failed += 1;
    console.error(`FAIL symlink-alias pin: ${problems.join("; ")}`);
  } else {
    console.log("ok   symlink-alias pin (symlinked dir not descended; enumerations agree)");
  }
}

symlinkAliasCase();

/**
 * The drift guard (PR #595 review pass 4, F1). This gate's corpus mirrors
 * `scripts/link-check`'s scope minus the dated-record classes, and a mirror
 * kept only by prose drifts silently — the two walkers already diverged once
 * on symlinked files. The guard imports link-check's REAL exported
 * `listMarkdown` and asserts the two gates enumerate the SAME corpus on this
 * repository, on BOTH enumerations (git index and filesystem walk), minus the
 * dated classes: any future edit to either gate's scope, visibility or walk
 * that makes them disagree fails here.
 */
function driftGuardCase() {
  const root = path.resolve(here, "..", "..");
  const rel = (file) => path.relative(root, file).split(path.sep).join("/");
  const problems = [];
  for (const [label, linkOptions, walk] of [
    ["git index", {}, false],
    ["filesystem walk", { source: "worktree" }, true],
  ]) {
    let linkCorpus;
    let ownCorpus;
    try {
      linkCorpus = listMarkdown(root, linkOptions)
        .map(rel)
        .filter((entry) => !isDatedRecord(entry))
        .sort();
      ownCorpus = corpus(root, walk);
    } catch (error) {
      problems.push(`${label}: enumeration threw: ${error.message}`);
      continue;
    }
    const onlyLink = linkCorpus.filter((entry) => !ownCorpus.includes(entry));
    const onlyOwn = ownCorpus.filter((entry) => !linkCorpus.includes(entry));
    if (onlyLink.length > 0 || onlyOwn.length > 0) {
      problems.push(
        `${label}: corpora disagree — only in link-check: ${JSON.stringify(onlyLink)} · only in doc-claims: ${JSON.stringify(onlyOwn)}`,
      );
    }
  }
  if (problems.length > 0) {
    failed += 1;
    console.error(`FAIL drift guard: ${problems.join("; ")}`);
  } else {
    console.log("ok   drift guard (corpus == link-check minus dated classes, both enumerations)");
  }
}

driftGuardCase();

/**
 * Pass 8, F3: the by-class exemption list is the gate's largest fail-open
 * surface, and the drift guard subtracts it from BOTH corpora — an edit to
 * DATED_RECORD moved both sides together and the guard stayed green. Pin the
 * list's CONTENT here, so any edit fails this suite until the pin is
 * deliberately updated (the header's promise — "any future edit to either
 * gate's scope … fails here" — becomes true for the class list too).
 */
{
  const problems = [];
  const expected = ["^CHANGELOG\\.md$", "^docs\\/research\\/"];
  const actual = DATED_RECORD.map((pattern) => pattern.source);
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    problems.push(`DATED_RECORD drifted: ${JSON.stringify(actual)} != ${JSON.stringify(expected)}`);
  }
  if (DATED_RECORD.length !== 2)
    problems.push(`DATED_RECORD has ${DATED_RECORD.length} patterns, expected 2`);
  // and the class filter actually excludes exactly those shapes from the corpus
  const root = path.resolve(here, "..", "..");
  const corpusFiles = corpus(root, true);
  for (const file of corpusFiles) {
    if (isDatedRecord(file)) problems.push(`corpus() carries a dated record: ${file}`);
  }
  if (!corpusFiles.includes("README.md")) problems.push("corpus() lost README.md");
  if (problems.length > 0) {
    failed += 1;
    console.error(`FAIL dated-class pin: ${problems.join("; ")}`);
  } else {
    console.log("ok   dated-class pin (DATED_RECORD content + corpus exclusion)");
  }
}

/**
 * Pass 8, F5: `--root` without `--registry` is refused — it would scan the
 * foreign tree against THIS repo's registry (anchored next to the script).
 */
{
  const dir = mkdtempSync(path.join(tmpdir(), "doc-claims-rootonly-"));
  try {
    const result = spawnSync(process.execPath, [checkPath, "--root", dir], {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      timeout: 60_000,
    });
    const output = `${result.stdout}${result.stderr}`;
    if (result.status !== 1 || !output.includes("E-GATE") || !output.includes("--registry")) {
      failed += 1;
      console.error(`FAIL --root without --registry: exit ${result.status}, output: ${output}`);
    } else {
      console.log("ok   --root without --registry is refused (E-GATE)");
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * The production case: the no-`--root` run reads the git INDEX and the
 * committed `registry.json`.
 */
const production = spawnSync(process.execPath, [checkPath], {
  encoding: "utf8",
  maxBuffer: 64 * 1024 * 1024,
  timeout: 60_000,
});
const productionOutput = `${production.stdout}${production.stderr}`;
const productionProblems = [];
if (production.status !== 0) productionProblems.push(`exit ${production.status} != 0`);
for (const needle of [
  "doc-claims: PASS",
  "claim(s) match their manifests",
  "canonical surface(s)",
]) {
  if (!productionOutput.includes(needle)) {
    productionProblems.push(`output is missing ${JSON.stringify(needle)}`);
  }
}
if (productionProblems.length > 0) {
  failed += 1;
  console.error(`FAIL production corpus: ${productionProblems.join("; ")}`);
  console.error(productionOutput.trimEnd());
} else {
  console.log("ok   production corpus (git index + committed registry)");
}

if (failed > 0) {
  console.error(`doc-claims self-test: FAIL — ${failed} case(s)`);
  process.exit(1);
}
console.log(
  `doc-claims self-test: PASS (${cases.length} fixture(s) + fallback/void-pass/symlink-cycle/drift-guard pins + production corpus)`,
);
