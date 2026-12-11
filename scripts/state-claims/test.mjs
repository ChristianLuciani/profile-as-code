#!/usr/bin/env node
/**
 * state-claims self-test (#534). Each case seeds the defect the gate claims to
 * refuse: a gate that cannot fail on a planted claim is folklore.
 *
 * Offline, zero deps, no install (the house pattern: `test.mjs` runs before
 * `pnpm install` in CI).
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";
import {
  census,
  collectSurfaces,
  GateError,
  loadAllowlist,
  scanSurface,
  verdict,
} from "./check.mjs";

let failures = 0;
function check(name, run) {
  try {
    run();
    console.log(`  ok    ${name}`);
  } catch (error) {
    failures += 1;
    console.log(`  FAIL  ${name}`);
    console.log(`        ${error.message}`);
  }
}
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
function equal(actual, expected, message) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${message}: expected ${e}, got ${a}`);
}

const CLAIM = "The roadmap says the milestone is cerrado.";
const CITED = `The roadmap says the milestone is cerrado \`docs/ROADMAP.md\`.`;
const ANCHORED = `${CLAIM} <!-- evidence: run as_of=abc1234 kind=current -->`;

console.log("state-claims self-test");

check("a bare claim is a finding", () => {
  const { findings } = scanSurface("docs/ROADMAP.md", CLAIM);
  equal(findings.length, 1, "one finding");
  equal(findings[0].line, 1, "line number");
});

check("provenance on the line clears it (a repository path)", () => {
  equal(scanSurface("docs/ROADMAP.md", CITED).findings.length, 0, "clean");
});

check("provenance on the line clears it (an issue reference, with markdown)", () => {
  equal(
    scanSurface("docs/ROADMAP.md", "The row is cerrado (**#535**).").findings.length,
    0,
    "clean",
  );
});

check("provenance on the line clears it (the command that produced it)", () => {
  equal(
    scanSurface("docs/ROADMAP.md", "24 files `ls packages/core/tests/*.test.ts | wc -l` cerrado")
      .findings.length,
    0,
    "clean",
  );
});

check("an evidence anchor on the line clears it", () => {
  equal(scanSurface("docs/ROADMAP.md", ANCHORED).findings.length, 0, "clean");
});

check("an evidence anchor on the line ABOVE clears it", () => {
  const source = `<!-- evidence: run as_of=abc1234 kind=record -->\n${CLAIM}`;
  equal(scanSurface("docs/ROADMAP.md", source).findings.length, 0, "clean");
});

check("a claim inside a gen: block is generated, not typed", () => {
  const source = `<!-- gen:state -->\n${CLAIM}\n<!-- /gen -->`;
  equal(scanSurface("docs/ROADMAP.md", source).findings.length, 0, "clean");
});

check("an unclosed gen: block FAILS closed (it would silence the rest of the file)", () => {
  const { unclosed } = scanSurface("docs/ROADMAP.md", `<!-- gen:state -->\n${CLAIM}\n`);
  equal(unclosed.length, 1, "one unclosed block");
  let threw = false;
  try {
    verdict({ findings: [], unclosed }, { check: true });
  } catch (error) {
    threw = error instanceof GateError;
  }
  assert(threw, "verdict refuses an unclosed block");
});

check("a fenced code block is an example, not a claim", () => {
  const source = ["```md", CLAIM, "```"].join("\n");
  equal(scanSurface("docs/ROADMAP.md", source).findings.length, 0, "clean");
});

check("a table HEADER is not a claim", () => {
  const source = "| Issue | Qué queda abierto |\n|---|---|\n";
  equal(scanSurface("docs/ROADMAP.md", source).findings.length, 0, "clean");
});

check("a status emoji in a table ROW is a claim", () => {
  const source = "| M7 | ✅ | cerrado |\n|---|---|---|\n| M7 | ✅ | cerrado |";
  equal(scanSurface("docs/ROADMAP.md", source).findings.length, 1, "one finding");
});

check("a status emoji in a feature bullet is NOT a claim", () => {
  const source = "- ✅ **`pasco validate [--json]`** — validates the data";
  equal(scanSurface("README.md", source).findings.length, 0, "clean");
});

check("a `>` paragraph cites its own lines", () => {
  const source = `> ${CLAIM}\n> checked 2026-11-18; \`npm view @profile-as-code/cli version\`\n> → 0.6.0`;
  equal(scanSurface("docs/USER-GUIDE.md", source).findings.length, 0, "clean");
});

check("the corpus is tracked Markdown only, with records excluded by class", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "state-claims-"));
  try {
    mkdirSync(path.join(dir, "docs", "research"), { recursive: true });
    for (const file of ["README.md", "docs/ROADMAP.md", "CHANGELOG.md", "docs/research/01.md"]) {
      writeFileSync(path.join(dir, file), CLAIM, "utf8");
    }
    const git = (args) => {
      const result = spawnSync("git", args, { cwd: dir });
      if (result.status !== 0) throw new Error(`git ${args.join(" ")} failed`);
    };
    git(["init", "-q"]);
    git(["add", "-A"]);
    const files = collectSurfaces(dir).map((surface) => surface.file);
    equal(files, ["README.md", "docs/ROADMAP.md"], "scope");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

check("an allowlist entry suppresses its path, and an unused one is reported", () => {
  const surfaces = [{ file: "docs/TUTORIAL.md", source: CLAIM }];
  const entries = [
    {
      path: "docs/TUTORIAL.md",
      reason: "record",
      removalTrigger: "re-measure",
      matcher: /^docs\/TUTORIAL\.md$/,
    },
    {
      path: "docs/GONE.md",
      reason: "record",
      removalTrigger: "re-measure",
      matcher: /^docs\/GONE\.md$/,
    },
  ];
  const model = census(surfaces, entries);
  equal(model.findings.length, 0, "suppressed");
  equal(model.unused.length, 1, "unused entry");
});

check("a malformed allowlist is a gate error (missing removalTrigger)", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "state-claims-allow-"));
  try {
    mkdirSync(path.join(dir, "scripts", "state-claims"), { recursive: true });
    writeFileSync(
      path.join(dir, "scripts", "state-claims", "allowlist.json"),
      JSON.stringify({ entries: [{ path: "docs/X.md", reason: "record" }] }),
      "utf8",
    );
    let threw = false;
    try {
      loadAllowlist(dir);
    } catch (error) {
      threw = error instanceof GateError;
    }
    assert(threw, "entry without removalTrigger is refused");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

check("--check fails on a gated surface; --report does not", () => {
  const model = {
    findings: [{ file: "README.md", line: 1, text: CLAIM }],
    unclosed: [],
    unused: [],
  };
  let failed = false;
  try {
    verdict(model, { check: true });
  } catch {
    failed = true;
  }
  assert(failed, "--check refuses a gated finding");
  verdict(model, { check: false });
  const other = {
    findings: [{ file: "docs/ci-cd.md", line: 1, text: CLAIM }],
    unclosed: [],
    unused: [],
  };
  verdict(other, { check: true });
});

if (failures > 0) {
  console.log(`state-claims self-test: FAIL (${failures})`);
  process.exit(1);
}
console.log("state-claims self-test: PASS");
