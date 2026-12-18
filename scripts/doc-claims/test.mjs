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
 *     (`fail-unknown-package`);
 *   - a registry entry without a removal trigger is refused, and so is one that
 *     names a path outside the corpus — a record entry there would verify
 *     nothing (`fail-registry-invalid`, `fail-registry-record-out-of-scope`);
 *   - an entry that suppresses no claim warns without failing
 *     (`pass-record-unused`);
 *   - a tree with no CLI manifest fails closed rather than verifying nothing
 *     (`fail-no-manifest`);
 *   - a `canonicalSurfaces` entry that is not a live document is refused
 *     (`fail-canonical-surface-unknown`).
 *
 * Two invariants of the harness itself, copied from the gates above:
 * `tree_files` asserts the fixture tree is complete (a fixture file that is
 * gitignored never reaches a clean clone, and a partial fixture can pass in
 * void), and the LAST case runs the no-`--root` enumeration against this
 * repository — the git-index path and the production registry — so both
 * enumerations are exercised and the committed registry is proven to hold.
 *
 * Zero dependencies, `node scripts/doc-claims/test.mjs`.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { check } from "./check.mjs";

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
    [checkPath, "--root", treeDir, "--registry", registryPath],
    { encoding: "utf8" },
  );
  const output = `${result.stdout}${result.stderr}`;
  const problems = [];
  if (result.status !== expect.exit) {
    problems.push(`exit ${result.status} != expected ${expect.exit}`);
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
 * The production case: the no-`--root` run reads the git INDEX and the
 * committed `registry.json`. The fixtures carry their own registries, so a
 * registry edited to exempt the whole corpus (or an enumeration that silently
 * stopped reading the index) would leave every one of them green.
 */
const production = spawnSync(process.execPath, [checkPath], { encoding: "utf8" });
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
console.log(`doc-claims self-test: PASS (${cases.length} fixture(s) + production corpus)`);
