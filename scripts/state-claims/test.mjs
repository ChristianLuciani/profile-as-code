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
import { fileURLToPath } from "node:url";
import {
  census,
  collectSurfaces,
  GateError,
  loadAllowlist,
  scanSurface,
  verdict,
} from "./check.mjs";

/** The gate's own path, for the CLI-level cases that spawn the real entry point. */
const here = path.dirname(fileURLToPath(import.meta.url));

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

check("an allowlist entry on a CLEAN surface suppresses nothing and warns (F3)", () => {
  // PR #559 review F3: the old "path matches any surface" semantics let an entry
  // added for a clean file silence future claims there forever, silently.
  const surfaces = [{ file: "docs/CLEAN.md", source: "Just prose, no claims.\n" }];
  const entries = [
    {
      path: "docs/CLEAN.md",
      reason: "record",
      removalTrigger: "re-measure",
      matcher: /^docs\/CLEAN\.md$/,
    },
  ];
  const model = census(surfaces, entries);
  equal(model.findings.length, 0, "clean surface");
  equal(model.unused.length, 1, "a clean-surface entry suppresses nothing and must warn");
});

check("a claim before a --- divider is NOT silenced (F4)", () => {
  // PR #559 review F4: the old unanchored separator regex skipped any line
  // followed by a dash-led line. Only a real table header (row + full
  // separator row) may skip.
  equal(scanSurface("docs/ROADMAP.md", `${CLAIM}\n---\n`).findings.length, 1, "divider");
  equal(
    scanSurface("docs/ROADMAP.md", `${CLAIM}\n---texto\n`).findings.length,
    1,
    "dash-led prose",
  );
  equal(
    scanSurface("docs/ROADMAP.md", `Título de sección\n---\n${CLAIM}`).findings.length,
    1,
    "setext",
  );
});

check("an unclosed fence at EOF FAILS closed (F5)", () => {
  const { findings, unclosed } = scanSurface("docs/ROADMAP.md", ["```sh", CLAIM].join("\n"));
  equal(findings.length, 0, "fenced claim is an example");
  equal(unclosed.length, 1, "one unclosed fence");
  equal(unclosed[0].kind, "fence", "kind");
  let threw = false;
  try {
    verdict({ findings: [], unclosed }, { check: true });
  } catch (error) {
    threw = error instanceof GateError;
  }
  assert(threw, "verdict refuses an unclosed fence");
});

check("an inline backtick span opens no phantom fence (F5)", () => {
  // "```inline``` ejemplo" is an inline code span per CommonMark (a backtick
  // fence's info string cannot contain a backtick) — the old regex opened a
  // phantom fence here and skipped everything after it.
  const source = ["```inline``` ejemplo", CLAIM].join("\n");
  const { findings, unclosed } = scanSurface("docs/ROADMAP.md", source);
  equal(unclosed.length, 0, "no phantom fence");
  equal(findings.length, 1, "the claim after the span is seen");
});

check("a citation wrapped BELOW the claim word clears it (F7)", () => {
  // PR #559 review F7: the join was asymmetric — only a citation wrapped ABOVE
  // the claim word cleared it.
  const source = "See `docs/ROADMAP.md\n` for the cerrado state.";
  equal(scanSurface("docs/ROADMAP.md", source).findings.length, 0, "clean");
});

check("a body row before a bare --- divider is NOT silenced (pass 2 F1)", () => {
  // PR #559 review pass 2 F1: the pass-1 fix anchored the separator but left the
  // current-line condition as "any pipe" — a status table's last body row stayed
  // invisible whenever a divider followed the table. A bare --- is not a GFM
  // delimiter row (no pipes), so it must not skip anything.
  equal(
    scanSurface("docs/ROADMAP.md", "| M7 | cerrado |\n---\n").findings.length,
    1,
    "body row before divider",
  );
  const table = ["| Milestone | Estado |", "|---|---|", "| M7 | cerrado |", "---"].join("\n");
  equal(scanSurface("docs/ROADMAP.md", table).findings.length, 1, "last body row before divider");
});

check("provenance refuses non-repo slash tokens and accepts pasco (pass 2 F2/F3)", () => {
  // F2: `foo/bar` / `and/or` pointed nowhere a reader can check.
  equal(
    scanSurface("docs/ROADMAP.md", "The milestone is cerrado `foo/bar`.").findings.length,
    1,
    "foo/bar refused",
  );
  equal(
    scanSurface("docs/ROADMAP.md", "The milestone is cerrado `and/or`.").findings.length,
    1,
    "and/or refused",
  );
  equal(
    scanSurface("docs/ROADMAP.md", "The milestone is cerrado `docs/research/`.").findings.length,
    0,
    "real root accepted",
  );
  // F3: the repo's own CLI is a legal "command that produced the reading".
  equal(
    scanSurface("docs/ROADMAP.md", "Run `pasco doctor` — 3 checks pendientes.").findings.length,
    0,
    "pasco accepted",
  );
});

check("usage errors fail closed through the real CLI (F6)", () => {
  // PR #559 review F6: --root without a value resolved to cwd, --root --check
  // consumed the flag as the value, and a null allowlist crashed with a
  // TypeError instead of a GateError.
  const dir = mkdtempSync(path.join(tmpdir(), "state-claims-cli-"));
  const run = (args) =>
    spawnSync(process.execPath, [path.join(here, "check.mjs"), ...args], {
      cwd: dir,
      encoding: "utf8",
    });
  try {
    mkdirSync(path.join(dir, "scripts", "state-claims"), { recursive: true });
    writeFileSync(path.join(dir, "README.md"), "prose\n", "utf8");
    writeFileSync(
      path.join(dir, "scripts", "state-claims", "allowlist.json"),
      JSON.stringify({ entries: [] }),
      "utf8",
    );
    const git = (args) => {
      const result = spawnSync("git", args, { cwd: dir });
      if (result.status !== 0) throw new Error(`git ${args.join(" ")} failed`);
    };
    git(["init", "-q"]);
    git(["add", "-A"]);
    for (const args of [["--root"], ["--root", "--check"], ["--bogus"]]) {
      const result = run(args);
      equal(result.status, 1, `exit for ${JSON.stringify(args)}`);
      assert(
        `${result.stdout}${result.stderr}`.includes("E-GATE"),
        `E-GATE for ${JSON.stringify(args)}: ${result.stdout}${result.stderr}`,
      );
    }
    writeFileSync(path.join(dir, "scripts", "state-claims", "allowlist.json"), "null\n", "utf8");
    const nul = run(["--root", dir, "--check"]);
    equal(nul.status, 1, "null allowlist exit");
    assert(
      `${nul.stdout}${nul.stderr}`.includes("E-GATE") &&
        !`${nul.stdout}${nul.stderr}`.includes("TypeError"),
      "null allowlist is a GateError, not a TypeError",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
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
