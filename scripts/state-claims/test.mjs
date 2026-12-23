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

/** The tracked set the unit cases cite against (pass 3 F1): a path citation
 *  counts only when it names a tracked file or a directory holding tracked
 *  files — the mechanical form of "a reader can check it". */
const TRACKED = new Set([
  "README.md",
  "docs/ROADMAP.md",
  "docs/USER-GUIDE.md",
  "docs/research/01-prior-art.md",
  "packages/core/src/media.ts",
]);
const scan = (file, source) => scanSurface(file, source, TRACKED);

console.log("state-claims self-test");

check("a bare claim is a finding", () => {
  const { findings } = scan("docs/ROADMAP.md", CLAIM);
  equal(findings.length, 1, "one finding");
  equal(findings[0].line, 1, "line number");
});

check("provenance on the line clears it (a repository path)", () => {
  equal(scan("docs/ROADMAP.md", CITED).findings.length, 0, "clean");
});

check("provenance on the line clears it (an issue reference, with markdown)", () => {
  equal(scan("docs/ROADMAP.md", "The row is cerrado (**#535**).").findings.length, 0, "clean");
});

check("provenance on the line clears it (the command that produced it)", () => {
  equal(
    scan("docs/ROADMAP.md", "24 files `ls packages/core/tests/*.test.ts | wc -l` cerrado").findings
      .length,
    0,
    "clean",
  );
});

check("an evidence anchor on the line clears it", () => {
  equal(scan("docs/ROADMAP.md", ANCHORED).findings.length, 0, "clean");
});

check("an evidence anchor on the line ABOVE clears it", () => {
  const source = `<!-- evidence: run as_of=abc1234 kind=record -->\n${CLAIM}`;
  equal(scan("docs/ROADMAP.md", source).findings.length, 0, "clean");
});

check("a claim inside a gen: block is generated, not typed", () => {
  const source = `<!-- gen:state -->\n${CLAIM}\n<!-- /gen -->`;
  equal(scan("docs/ROADMAP.md", source).findings.length, 0, "clean");
});

check("an unclosed gen: block FAILS closed (it would silence the rest of the file)", () => {
  const { unclosed } = scan("docs/ROADMAP.md", `<!-- gen:state -->\n${CLAIM}\n`);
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
  equal(scan("docs/ROADMAP.md", source).findings.length, 0, "clean");
});

check("a table HEADER is not a claim", () => {
  const source = "| Issue | Qué queda abierto |\n|---|---|\n";
  equal(scan("docs/ROADMAP.md", source).findings.length, 0, "clean");
});

check("a status emoji in a table ROW is a claim", () => {
  const source = "| M7 | ✅ | cerrado |\n|---|---|---|\n| M7 | ✅ | cerrado |";
  equal(scan("docs/ROADMAP.md", source).findings.length, 1, "one finding");
});

check("a status emoji in a feature bullet is NOT a claim", () => {
  const source = "- ✅ **`pasco validate [--json]`** — validates the data";
  equal(scan("README.md", source).findings.length, 0, "clean");
});

check("a `>` paragraph cites its own lines", () => {
  const source = `> ${CLAIM}\n> checked 2026-11-18; \`npm view @profile-as-code/cli version\`\n> → 0.6.0`;
  equal(scan("docs/USER-GUIDE.md", source).findings.length, 0, "clean");
});

check(
  "the corpus is tracked Markdown only, with records excluded by class (and non-ASCII names included, pass 4 F3)",
  () => {
    const dir = mkdtempSync(path.join(tmpdir(), "state-claims-"));
    try {
      mkdirSync(path.join(dir, "docs", "research"), { recursive: true });
      for (const file of [
        "README.md",
        "docs/ROADMAP.md",
        "docs/diseño.md",
        "CHANGELOG.md",
        "docs/research/01.md",
      ]) {
        writeFileSync(path.join(dir, file), CLAIM, "utf8");
      }
      const git = (args) => {
        const result = spawnSync("git", args, { cwd: dir });
        if (result.status !== 0) throw new Error(`git ${args.join(" ")} failed`);
      };
      git(["init", "-q"]);
      git(["add", "-A"]);
      const files = collectSurfaces(dir).map((surface) => surface.file);
      equal(
        files,
        ["README.md", "docs/ROADMAP.md", "docs/diseño.md"],
        "scope — a non-ASCII name is not silently dropped (pass 4, F3: ls-files -z)",
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },
);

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
  const model = census(surfaces, entries, new Set());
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
  const model = census(surfaces, entries, new Set());
  equal(model.findings.length, 0, "clean surface");
  equal(model.unused.length, 1, "a clean-surface entry suppresses nothing and must warn");
});

check("a claim before a --- divider is NOT silenced (F4)", () => {
  // PR #559 review F4: the old unanchored separator regex skipped any line
  // followed by a dash-led line. Only a real table header (row + full
  // separator row) may skip.
  equal(scan("docs/ROADMAP.md", `${CLAIM}\n---\n`).findings.length, 1, "divider");
  equal(scan("docs/ROADMAP.md", `${CLAIM}\n---texto\n`).findings.length, 1, "dash-led prose");
  equal(scan("docs/ROADMAP.md", `Título de sección\n---\n${CLAIM}`).findings.length, 1, "setext");
});

check("an unclosed fence at EOF FAILS closed (F5)", () => {
  const { findings, unclosed } = scan("docs/ROADMAP.md", ["```sh", CLAIM].join("\n"));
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
  const { findings, unclosed } = scan("docs/ROADMAP.md", source);
  equal(unclosed.length, 0, "no phantom fence");
  equal(findings.length, 1, "the claim after the span is seen");
});

check("a citation wrapped BELOW the claim word clears it (F7)", () => {
  // PR #559 review F7: the join was asymmetric — only a citation wrapped ABOVE
  // the claim word cleared it.
  const source = "See `docs/ROADMAP.md\n` for the cerrado state.";
  equal(scan("docs/ROADMAP.md", source).findings.length, 0, "clean");
});

check("a body row before a bare --- divider is NOT silenced (pass 2 F1)", () => {
  // PR #559 review pass 2 F1: the pass-1 fix anchored the separator but left the
  // current-line condition as "any pipe" — a status table's last body row stayed
  // invisible whenever a divider followed the table. A bare --- is not a GFM
  // delimiter row (no pipes), so it must not skip anything.
  equal(
    scan("docs/ROADMAP.md", "| M7 | cerrado |\n---\n").findings.length,
    1,
    "body row before divider",
  );
  const table = ["| Milestone | Estado |", "|---|---|", "| M7 | cerrado |", "---"].join("\n");
  equal(scan("docs/ROADMAP.md", table).findings.length, 1, "last body row before divider");
});

check("provenance refuses non-repo slash tokens and accepts pasco (pass 2 F2/F3)", () => {
  // F2: `foo/bar` / `and/or` pointed nowhere a reader can check.
  equal(
    scan("docs/ROADMAP.md", "The milestone is cerrado `foo/bar`.").findings.length,
    1,
    "foo/bar refused",
  );
  equal(
    scan("docs/ROADMAP.md", "The milestone is cerrado `and/or`.").findings.length,
    1,
    "and/or refused",
  );
  equal(
    scan("docs/ROADMAP.md", "The milestone is cerrado `docs/research/`.").findings.length,
    0,
    "real root accepted",
  );
  // F3: the repo's own CLI is a legal "command that produced the reading".
  equal(
    scan("docs/ROADMAP.md", "Run `pasco doctor` — 3 checks pendientes.").findings.length,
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

check("a path citation must name a tracked file or directory (pass 3 F1)", () => {
  // The old regexes accepted any backticked token with an extension or under a
  // real root (`docs/GONE.md` slipped through the directory pattern's character
  // class); membership in the commit's tracked set is the mechanical form of
  // "a reader can check it" — and machine-independent (the #442 census
  // reasoning: a function of the commit, not of the machine's disk).
  const tracked = new Set(["docs/ROADMAP.md", "README.md", "docs/research/01-prior-art.md"]);
  const findings = (token) =>
    scanSurface("docs/ROADMAP.md", `The milestone is cerrado \`${token}\`.`, tracked).findings
      .length;
  equal(findings("and/or.md"), 1, "and/or.md refused");
  equal(findings("foo/bar.md"), 1, "foo/bar.md refused");
  equal(findings("nonexistent.md"), 1, "nonexistent.md refused");
  equal(findings("docs/GONE.md"), 1, "nonexistent file under a real root refused");
  equal(findings("docs/GONE/"), 1, "directory without tracked files refused");
  equal(findings("foo/bar"), 1, "non-root slash token refused (pass 2 F2)");
  equal(findings("docs"), 1, "bare directory word refused");
  equal(findings("docs/ROADMAP.md"), 0, "tracked file accepted");
  equal(findings("README.md"), 0, "bare root-level tracked file accepted");
  equal(findings("docs/research/"), 0, "directory holding tracked files accepted");
});

check("English status words are not enforced (rule 10, pass 3 F2)", () => {
  equal(
    scan("docs/ROADMAP.md", "The milestone was checked 2026-11-18.").findings.length,
    0,
    "checked 20XX passes",
  );
  equal(
    scan("docs/ROADMAP.md", "The bin reports expect 0.6.0 in prose.").findings.length,
    0,
    "expect X.Y.Z passes",
  );
  equal(
    scan("docs/ROADMAP.md", "The milestone is cerrado.").findings.length,
    1,
    "Spanish still enforced",
  );
});

check("a pipe-less GFM table body row with a status emoji is a claim (pass 3 F7a)", () => {
  // Pass 7, F1: the fixture's delimiter must match the header's cell count —
  // the old 3-cell header over a 2-cell delimiter is NOT a table per GFM
  // ("The header row must match the delimiter row in the number of cells"),
  // and the pass-7 fix correctly refuses to open it.
  const { findings } = scan("docs/ROADMAP.md", "M7 | ✅ | done\n--- | --- | ---\nM8 | ✅ | done");
  equal(findings.length, 1, "the body row is seen");
  equal(findings[0].line, 3, "the body row, not the header");
  equal(
    scan("README.md", "- ✅ **`pasco validate [--json]`** — validates the data").findings.length,
    0,
    "feature bullet still clean",
  );
});

check("the warning sign matches with or without the variation selector (pass 3 F7b)", () => {
  equal(
    scan("docs/ROADMAP.md", "| M7 | ⚠ | parcial |").findings.length,
    1,
    "bare ⚠ in a leading-pipe row",
  );
  equal(
    scan("docs/ROADMAP.md", "| M7 | ⚠️ | parcial |").findings.length,
    1,
    "⚠️ with FE0F in a leading-pipe row",
  );
});

check("a wrapped citation clears the claim under either join (pass 3 F8)", () => {
  // CommonMark renders the line ending inside a code span as a space; the raw
  // source reads contiguous — provenance is accepted when EITHER join resolves
  // it (the no-space join alone turned `pasco`/`doctor` into "pascodoctor").
  equal(
    scan("docs/ROADMAP.md", "Run `pasco\ndoctor` — 3 checks pendientes.").findings.length,
    0,
    "wrapped command accepted",
  );
  equal(
    scan("docs/ROADMAP.md", "Run `pasco doctor` — 3 checks pendientes.").findings.length,
    0,
    "one-line control",
  );
  equal(
    scan("docs/ROADMAP.md", "See `docs/ROADMAP.md\n` for the cerrado state.").findings.length,
    0,
    "wrapped path still accepted (pass 2 F7)",
  );
});

check("--report is accepted and exits 0 while --check fails (pass 3 F3)", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "state-claims-report-"));
  const run = (args) =>
    spawnSync(process.execPath, [path.join(here, "check.mjs"), ...args], {
      cwd: dir,
      encoding: "utf8",
    });
  try {
    mkdirSync(path.join(dir, "scripts", "state-claims"), { recursive: true });
    writeFileSync(path.join(dir, "README.md"), `${CLAIM}\n`, "utf8");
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
    const reported = run(["--root", dir, "--report"]);
    equal(reported.status, 0, "--report exit 0");
    assert(
      `${reported.stdout}${reported.stderr}`.includes("W-STATE-CLAIM"),
      "--report warns on the same tree",
    );
    const checked = run(["--root", dir, "--check"]);
    equal(checked.status, 1, "--check exit 1 on the same tree");
    assert(
      `${checked.stdout}${checked.stderr}`.includes("E-STATE-CLAIM"),
      "--check errors on the same tree",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

check("a dated source tag alone is not provenance (pass 4, F1)", () => {
  // Rule 10's three legal forms are closed; the [OFICIAL]-style tag governs
  // quantitative claims (rule 3), not state claims — it must ride with an
  // issue, path, command or anchor citation.
  equal(
    scan("docs/ROADMAP.md", "El issue está cerrado [WEB] tracker 2026-01-01.").findings.length,
    1,
    "tag alone refused",
  );
  equal(
    scan("docs/ROADMAP.md", "El issue está cerrado [WEB] tracker 2026-01-01 (#520).").findings
      .length,
    0,
    "tag riding with an issue ref clears",
  );
});

check("a tracked path under a dot-directory is provenance (pass 4, F2)", () => {
  const tracked = new Set([".github/workflows/ci.yml", "docs/ROADMAP.md"]);
  equal(
    scanSurface("docs/ROADMAP.md", "The step is pendiente `.github/workflows/ci.yml`.", tracked)
      .findings.length,
    0,
    "dot-path tracked accepted",
  );
  equal(
    scanSurface("docs/ROADMAP.md", "The step is pendiente `.github/workflows/gone.yml`.", tracked)
      .findings.length,
    1,
    "dot-path untracked refused",
  );
  equal(
    scanSurface("docs/ROADMAP.md", "The step is pendiente `..`.", tracked).findings.length,
    1,
    "dot-dot refused",
  );
});

check("a fence closes only at >= its opening length (pass 4, F4)", () => {
  // A 4-backtick fence is not closed by an inner 3-backtick example line: the
  // claim inside the fence stays an example (no false positive) and no phantom
  // unclosed fence is reported at EOF. Pre-fix code closed at the inner ```,
  // then flagged the claim AND reported a phantom unclosed fence.
  const source = ["````md", "```", CLAIM, "````"].join("\n");
  const { findings, unclosed } = scan("docs/ROADMAP.md", source);
  equal(findings.length, 0, "the claim inside the 4-backtick fence is an example");
  equal(unclosed.length, 0, "no phantom unclosed fence");
});

check("a fence inside a blockquote is tracked and ends with the quote (pass 4, F5)", () => {
  const quoted = ["> ```sh", "> echo cerrado", "> ```"].join("\n");
  const q = scan("docs/USER-GUIDE.md", quoted);
  equal(q.findings.length, 0, "quoted fence content is an example, not a claim");
  equal(q.unclosed.length, 0, "closed within the quote");
  // A fence left open inside the quote ends when the quote ends, so the prose
  // claim after it is seen — not swallowed, no phantom unclosed at EOF.
  const openQuote = ["> ```sh", "> echo ejemplo", CLAIM].join("\n");
  const r = scan("docs/ROADMAP.md", openQuote);
  equal(r.findings.length, 1, "the claim after the quote is seen");
  equal(r.unclosed.length, 0, "no phantom unclosed at EOF");
});

check("allowlist globs follow glob semantics (pass 4, F7)", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "state-claims-glob-"));
  try {
    mkdirSync(path.join(dir, "scripts", "state-claims"), { recursive: true });
    writeFileSync(
      path.join(dir, "scripts", "state-claims", "allowlist.json"),
      JSON.stringify({
        entries: [
          { path: "docs/*", reason: "r", removalTrigger: "t" },
          { path: "docs/**", reason: "r", removalTrigger: "t" },
          { path: "docs/foo?.md", reason: "r", removalTrigger: "t" },
        ],
      }),
      "utf8",
    );
    const entries = loadAllowlist(dir);
    assert(
      entries[0].matcher.test("docs/a.md") && !entries[0].matcher.test("docs/a/b.md"),
      "* stays in one segment",
    );
    assert(entries[1].matcher.test("docs/a/b.md"), "** crosses directories");
    assert(
      entries[2].matcher.test("docs/fooX.md") &&
        !entries[2].matcher.test("docs/fo.md") &&
        !entries[2].matcher.test("docs/fooXY.md"),
      "? is exactly one non-slash character",
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

check("a body row above a mid-table delimiter is seen (pass 5, F1)", () => {
  // Per GFM a table has one delimiter row (after the header); a second
  // delimiter-looking line mid-table is a body row, so the claim above it
  // must be seen. The old separatorBelow re-derived the predicate more
  // broadly in the loop than in the pre-pass and hid it.
  const source = [
    "| Milestone | Estado |",
    "|---|---|",
    "| M7 | cerrado |",
    "|---|---|",
    "| M8 | cerrado |",
  ].join("\n");
  const { findings } = scan("docs/ROADMAP.md", source);
  equal(findings.length, 2, "both body rows seen");
  equal(findings[0].line, 3, "the body row above the mid-table delimiter");
  equal(findings[1].line, 5, "the last body row");
  equal(
    scan("docs/ROADMAP.md", ["| Issue | Qué |", "|---|---|"].join("\n")).findings.length,
    0,
    "header still skipped",
  );
});

check("a bare command word clears nothing (pass 5, F2)", () => {
  equal(
    scan("docs/ROADMAP.md", "The milestone is cerrado `ls`.").findings.length,
    1,
    "bare ls refused",
  );
  equal(
    scan("docs/ROADMAP.md", "The milestone is cerrado `git`.").findings.length,
    1,
    "bare git refused",
  );
  equal(
    scan("docs/ROADMAP.md", "24 files `ls packages/core/tests/*.test.ts | wc -l` cerrado").findings
      .length,
    0,
    "command with args still clears",
  );
});

check("a citation inside a quoted fence does not clear the paragraph (pass 5, F3)", () => {
  const source = ["> ```md", "> `docs/ROADMAP.md`", "> ```", "> El milestone está cerrado."].join(
    "\n",
  );
  equal(
    scan("docs/ROADMAP.md", source).findings.length,
    1,
    "claim seen: the fence citation does not clear it",
  );
  const control = ["> `docs/ROADMAP.md`", "> El milestone está cerrado."].join("\n");
  equal(
    scan("docs/ROADMAP.md", control).findings.length,
    0,
    "prose citation in the quote still clears",
  );
});

check("the wrap join does not cross a fence boundary (pass 5, F4)", () => {
  // The claim line ends with an odd backtick and the next line opens a fence:
  // per CommonMark the inline span dies at the block boundary, so the join
  // must not complete a path token with the fence's backticks.
  const source = ["El milestone está cerrado. Ver `docs/", "```md", "ROADMAP.md`", "```"].join(
    "\n",
  );
  equal(
    scan("docs/ROADMAP.md", source).findings.length,
    1,
    "the claim is seen: no join across the fence opening",
  );
  const control = ["El milestone está cerrado. Ver `docs/", "ROADMAP.md` y sigue."].join("\n");
  equal(
    scan("docs/ROADMAP.md", control).findings.length,
    0,
    "legal wrap inside the paragraph still clears",
  );
});

check("a quote line cannot close a top-level fence (pass 6, F1)", () => {
  // Ground truth verified against marked 18.4.1: lines 2-3 render as fence
  // content, line 5 as a prose paragraph. The old code stripped the `>`
  // marker unconditionally, closed the top-level fence at line 2, scanned
  // the example as prose (finding on line 3) and opened a phantom fence at
  // the real close (line 4) that swallowed line 5 plus a phantom unclosed.
  const source = [
    "```md",
    "> ```",
    "ejemplo cerrado dentro del fence",
    "```",
    "El milestone está cerrado.",
  ].join("\n");
  const { findings, unclosed } = scan("docs/ROADMAP.md", source);
  equal(findings.length, 1, "only the prose claim is seen");
  equal(findings[0].line, 5, "the claim after the real close");
  equal(unclosed.length, 0, "no phantom unclosed");
});

check("a fence inside a list item ends with the item (pass 6, F2)", () => {
  // Ground truth verified against marked 18.4.1: line 4 renders as a new
  // <li> with prose. The old code kept the fence open over it — the claim
  // was swallowed silently and a phantom unclosed was reported at EOF.
  const source = ["- paso:", "  ```sh", "  echo ejemplo", "- el milestone está cerrado."].join(
    "\n",
  );
  const { findings, unclosed } = scan("docs/ROADMAP.md", source);
  equal(findings.length, 1, "the claim after the item is seen");
  equal(findings[0].line, 4, "the next item's prose");
  equal(unclosed.length, 0, "no phantom unclosed");
  // control: a properly closed indented fence still hides its example
  const closed = ["- paso:", "  ```sh", "  echo cerrado", "  ```", "prosa pendiente"].join("\n");
  const result = scan("docs/ROADMAP.md", closed);
  equal(result.findings.length, 1, "only the prose after the fence");
  equal(result.findings[0].line, 5, "the prose line");
  equal(result.unclosed.length, 0, "closed fence leaves no unclosed");
});

check("a null entry inside the allowlist is a GateError (pass 6, F3)", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "state-claims-nullentry-"));
  try {
    mkdirSync(path.join(dir, "scripts", "state-claims"), { recursive: true });
    writeFileSync(
      path.join(dir, "scripts", "state-claims", "allowlist.json"),
      JSON.stringify({ entries: [null] }),
      "utf8",
    );
    let threw = null;
    try {
      loadAllowlist(dir);
    } catch (error) {
      threw = error;
    }
    assert(threw instanceof GateError, "null entry is a GateError, not a TypeError");
    assert(!String(threw).includes("TypeError"), "no raw TypeError escapes");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

check(
  "a header whose cell count differs from the delimiter is prose, not a table (pass 7, F1)",
  () => {
    // GFM: "The header row must match the delimiter row in the number of
    // cells. If not, a table will not be recognized" — the header line is then
    // prose and its status words must be scanned. The old pre-pass opened a
    // table on shape alone and skipped them silently.
    const mismatched = scan("docs/ROADMAP.md", "| Abierto | B | C |\n|---|---|\n| x | y | z |");
    equal(mismatched.findings.length, 1, "the mismatched header is prose: its status word is seen");
    equal(mismatched.findings[0].line, 1, "the header line itself");
    const proseOverDelimiter = scan(
      "docs/ROADMAP.md",
      "El issue quedó cerrado | sin cita\n|---|---|---|",
    );
    equal(proseOverDelimiter.findings.length, 1, "a prose line over a delimiter is prose");
    equal(proseOverDelimiter.findings[0].line, 1, "the prose line");
    // controls: a well-formed table still skips its header; no delimiter below still scans
    equal(
      scan("docs/ROADMAP.md", "| Abierto | B | C |\n|---|---|---|").findings.length,
      0,
      "well-formed header still skipped",
    );
    equal(
      scan("docs/ROADMAP.md", "El issue quedó cerrado | sin cita").findings.length,
      1,
      "no delimiter below: still a claim",
    );
  },
);

check("the above-join does not cross a fence close (pass 7, F2)", () => {
  // A fence close line's three backticks have an odd count; the old join
  // pasted them into the claim line below and completed a phantom PATH_TOKEN
  // that cleared the claim. Per CommonMark the inline span dies at the block
  // boundary — the join only crosses between two prose lines.
  const source = ["```md", "ejemplo", "```", "docs/ROADMAP.md` el issue está cerrado"].join("\n");
  const { findings } = scan("docs/ROADMAP.md", source);
  equal(findings.length, 1, "the claim after the fence close is seen");
  equal(findings[0].line, 4, "the claim line");
  // control: the same claim line with no fence above still finds nothing to join
  const control = scan("docs/ROADMAP.md", "docs/ROADMAP.md` el issue está cerrado");
  equal(control.findings.length, 1, "no fence above: the unjoined line is still a claim");
  // control: a legal wrap between two prose lines still clears
  const legal = scan("docs/ROADMAP.md", "El issue está cerrado. Ver `docs/\nROADMAP.md` y sigue.");
  equal(legal.findings.length, 0, "legal wrap between prose lines still clears");
});

check("conflicting mode flags are a usage error (pass 7, F4)", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "state-claims-modes-"));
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
    for (const args of [
      ["--check", "--report"],
      ["--report", "--check"],
    ]) {
      const result = run([...args, "--root", dir]);
      equal(result.status, 1, `exit for ${JSON.stringify(args)}`);
      assert(
        `${result.stdout}${result.stderr}`.includes("E-GATE"),
        `E-GATE for ${JSON.stringify(args)}: ${result.stdout}${result.stderr}`,
      );
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

check("an allowlist entry can never match a gated surface (pass 8, F1)", () => {
  // census suppresses before verdict filters by surface — an entry on a
  // gated surface would de-gate it with --check exiting 0. The rule refuses
  // it mechanically; a reported-class surface (TUTORIAL) stays legal.
  const surfaces = [{ file: "README.md", source: "prose\n" }];
  const tracked = new Set(["README.md"]);
  const gatedEntry = [
    { path: "README.md", reason: "r", removalTrigger: "t", matcher: /^README\.md$/, suppressed: 0 },
  ];
  let threw = null;
  try {
    census(surfaces, gatedEntry, tracked);
  } catch (error) {
    threw = error;
  }
  assert(threw instanceof GateError, "entry on a gated surface is an E-GATE");
  assert(String(threw).includes("gated surface"), "the error names the gated surface");
  const globEntry = [
    { path: "**", reason: "r", removalTrigger: "t", matcher: /^.*$/, suppressed: 0 },
  ];
  let threwGlob = null;
  try {
    census(surfaces, globEntry, tracked);
  } catch (error) {
    threwGlob = error;
  }
  assert(threwGlob instanceof GateError, "a ** glob over gated surfaces is an E-GATE too");
  const reportedEntry = [
    {
      path: "docs/TUTORIAL.md",
      reason: "r",
      removalTrigger: "t",
      matcher: /^docs\/TUTORIAL\.md$/,
      suppressed: 0,
    },
  ];
  const model = census(surfaces, reportedEntry, tracked);
  equal(model.findings.length, 0, "a reported-class entry stays legal");
});

check("a short-delimiter table opens (pass 8, F2)", () => {
  // marked 18.4.1 — the ground truth this PR's pins cite — accepts :?-+:?
  // (one or more dashes) per delimiter cell; the old -{3,} refused short
  // delimiters, so the table never opened and its pipe-less body row escaped
  // the emoji class silently.
  const source = ["| Milestone | Estado |", "|-|-|", "M7 | ✅ | done"].join("\n");
  const { findings } = scan("docs/ROADMAP.md", source);
  equal(findings.length, 1, "the body row's emoji is seen");
  equal(findings[0].line, 3, "the body row");
  // control: the well-formed delimiter behaves identically
  const control = scan(
    "docs/ROADMAP.md",
    ["| Milestone | Estado |", "|---|---|", "M7 | ✅ | done"].join("\n"),
  );
  equal(control.findings.length, 1, "the 3-dash delimiter behaves the same");
});

check("a span that never closes joins nothing (pass 8, F4)", () => {
  // Rule 10 allows a citation on the line itself or the one immediately
  // ABOVE — never below. When the pair's backticks total odd, the span never
  // closes (CommonMark renders it literal) and the citation below must not
  // clear the claim; the old join fired on the claim line's odd count alone.
  const source = ["El issue está cerrado `", "ver #123"].join("\n");
  const { findings } = scan("docs/ROADMAP.md", source);
  equal(findings.length, 1, "the citation below does not clear the claim");
  equal(findings[0].line, 1, "the claim line");
  // control: a legitimate wrap (the pair closes the span) still clears
  const legal = scan(
    "docs/ROADMAP.md",
    ["El issue está cerrado. Ver `pasco", "doctor` — 3 checks"].join("\n"),
  );
  equal(legal.findings.length, 0, "a closing wrap still clears");
});

check("a fence opening on a container-exit line is detected (pass 9, F1)", () => {
  // The old fall-through skipped the fenceOpen check on exit lines: the
  // top-level fence opening on the quote-exit line was never detected, the
  // next ``` opened a phantom that swallowed the bare claim below, plus a
  // phantom unclosed. Post-fix the exit line re-enters structure processing.
  const source = [
    "> ```md",
    "> ejemplo citado",
    "```sh",
    "echo contenido",
    "```",
    "El issue está cerrado.",
    "```",
    "otro ejemplo",
    "```",
  ].join("\n");
  const { findings, unclosed } = scan("docs/ROADMAP.md", source);
  equal(findings.length, 1, "the bare claim after the fences is seen");
  equal(findings[0].line, 6, "the prose claim line");
  equal(unclosed.length, 0, "no phantom unclosed");
});

check("a gen: marker on a container-exit line is registered (pass 9, F1)", () => {
  // The gen: check ran before the fence state update, so a marker on the
  // exit line was missed and the block's content was scanned as prose.
  const source = [
    "> ```md",
    "> ejemplo",
    "<!-- gen:x -->",
    "texto generado cerrado",
    "<!-- /gen -->",
    "El issue está cerrado.",
  ].join("\n");
  const { findings, unclosed } = scan("docs/ROADMAP.md", source);
  equal(findings.length, 1, "only the prose claim after the gen: block");
  equal(findings[0].line, 6, "the prose claim line");
  equal(unclosed.length, 0, "the gen: block closed cleanly");
});

check("a table inside a blockquote opens (pass 9, F2)", () => {
  // The raw-line pre-pass never matched a >-prefixed delimiter, so a quoted
  // table never opened: its emoji body row was invisible (silent false
  // negative) and its header was scanned as prose (false positive).
  const body = ["> | Milestone | Estado |", "> |---|---|", "> | M7 | ✅ | done |"].join("\n");
  const bodyResult = scan("docs/ROADMAP.md", body);
  equal(bodyResult.findings.length, 1, "the quoted body row's emoji is seen");
  equal(bodyResult.findings[0].line, 3, "the body row");
  const header = ["> | Cerrado | Estado |", "> |---|---|"].join("\n");
  equal(scan("docs/ROADMAP.md", header).findings.length, 0, "the quoted header is still skipped");
  // control: the same table without the quote markers behaves identically
  const plain = scan(
    "docs/ROADMAP.md",
    ["| Milestone | Estado |", "|---|---|", "| M7 | ✅ | done |"].join("\n"),
  );
  equal(plain.findings.length, 1, "the top-level table behaves the same");
});

check("a quote citation clears only its own paragraph (pass 9, F3)", () => {
  // The pool walk crossed empty > lines, pooling the whole contiguous block;
  // CommonMark renders an empty > line as the boundary between two <p>s.
  const twoParagraphs = ["> See `docs/ROADMAP.md`", ">", "> El issue está cerrado."].join("\n");
  const result = scan("docs/ROADMAP.md", twoParagraphs);
  equal(result.findings.length, 1, "the other paragraph's citation does not clear");
  equal(result.findings[0].line, 3, "the claim in the second paragraph");
  // control: same paragraph still clears
  const sameParagraph = ["> See `docs/ROADMAP.md`", "> El issue está cerrado."].join("\n");
  equal(
    scan("docs/ROADMAP.md", sameParagraph).findings.length,
    0,
    "same-paragraph citation still clears",
  );
});

check("the wrap join tests only the span that crosses the boundary (pass 10, F1)", () => {
  // Parity of backtick counts alone let a citation living entirely in the
  // line BELOW clear the claim above (rule 10 allows the line itself or the
  // one above). The join now tests the crossing span only: the claim line's
  // last backtick run through the next line's FIRST run.
  const below = ["El issue está cerrado `", "ver `docs/ROADMAP.md` y `"].join("\n");
  equal(
    scan("docs/ROADMAP.md", below).findings.length,
    1,
    "a citation entirely below does not clear",
  );
  const belowSpan = ["El issue está cerrado `", "ver `x` #123 `"].join("\n");
  equal(
    scan("docs/ROADMAP.md", belowSpan).findings.length,
    1,
    "a citation inside a below-only span does not clear",
  );
  const indented = ["El issue está cerrado `", "    ver `docs/ROADMAP.md` `"].join("\n");
  equal(
    scan("docs/ROADMAP.md", indented).findings.length,
    1,
    "an indented code block below is a block boundary",
  );
  // controls: a legal wrap crossing the boundary still clears (both join variants)
  const legal = ["El issue está cerrado. Ver `docs/", "ROADMAP.md` y sigue."].join("\n");
  equal(scan("docs/ROADMAP.md", legal).findings.length, 0, "legal wrap still clears");
  const legalCmd = ["Run `pasco", "doctor` — 3 checks pendientes."].join("\n");
  equal(scan("docs/ROADMAP.md", legalCmd).findings.length, 0, "legal command wrap still clears");
});

check("--root with an empty value is refused (pass 10, F3)", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "state-claims-emptyroot-"));
  try {
    const result = spawnSync(
      process.execPath,
      [path.join(here, "check.mjs"), "--root", "", "--check"],
      {
        cwd: dir,
        encoding: "utf8",
      },
    );
    equal(result.status, 1, "empty --root value exits 1");
    assert(
      `${result.stdout}${result.stderr}`.includes("E-GATE"),
      `E-GATE for empty --root: ${result.stdout}${result.stderr}`,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

check("the table opening mirrors the continuation guards (pass 11, F1)", () => {
  // A pipe line followed by a delimiter-shaped line that does NOT share its
  // container, or with either line indented 4+, is prose per CommonMark (a
  // blockquote interrupts the paragraph; indented code cannot) — the old
  // shape-only opening marked such a header headerRow and skipped its status
  // words: a silent false negative.
  const quotedDelim = ["| El issue está cerrado |", "> |---|"].join("\n");
  equal(
    scan("docs/ROADMAP.md", quotedDelim).findings.length,
    1,
    "a quoted delimiter does not open a top-level table",
  );
  const indentedDelim = ["| El issue está cerrado |", "    |---|"].join("\n");
  equal(
    scan("docs/ROADMAP.md", indentedDelim).findings.length,
    1,
    "an indented delimiter does not open a table",
  );
  const indentedHeader = ["    | El issue está cerrado |", "|---|"].join("\n");
  equal(
    scan("docs/ROADMAP.md", indentedHeader).findings.length,
    1,
    "an indented header line is prose, not a table header",
  );
  // controls: real tables still open on both containers
  const topLevel = ["| El issue está cerrado |", "|---|"].join("\n");
  equal(
    scan("docs/ROADMAP.md", topLevel).findings.length,
    0,
    "control: a top-level pair still opens (header row is not a claim)",
  );
  const quotedPair = ["> | El issue está cerrado |", "> |---|"].join("\n");
  equal(
    scan("docs/ROADMAP.md", quotedPair).findings.length,
    0,
    "control: a quoted pair still opens inside the quote",
  );
});

check("the wrap join gates on the edge runs, not full-line parity (pass 11, F2)", () => {
  // Per CommonMark run-pairing the claim line's unpaired last run pairs with
  // the next line's FIRST run whatever the next line's total parity — the old
  // full-line parity gate refused a legal wrap whose continuation line also
  // carried a balanced span (even total): a false positive on a citation
  // rule 10 declares legal.
  const downEven = ["El issue está cerrado. Ver `docs/", "ROADMAP.md`, ver `otro`"].join("\n");
  equal(
    scan("docs/ROADMAP.md", downEven).findings.length,
    0,
    "down-join: an even-tick continuation still clears a legal wrap",
  );
  const upEven = ["Ver `docs/ROAD", "MAP.md` y `a` y `b — el issue está cerrado"].join("\n");
  equal(
    scan("docs/ROADMAP.md", upEven).findings.length,
    0,
    "above-join: an even-tick claim line still clears a legal wrap",
  );
  // controls: a citation entirely below still does not clear (pass 10, F1)
  const belowOnly = ["El issue está cerrado `", "ver `x` #123 `"].join("\n");
  equal(
    scan("docs/ROADMAP.md", belowOnly).findings.length,
    1,
    "control: a below-only citation still does not clear",
  );
  // and a never-closing span (0 backticks below) still refuses (pass 8, F4)
  const neverClosing = ["El issue está cerrado `docs/ROADMAP.md", "sin backticks abajo"].join("\n");
  equal(
    scan("docs/ROADMAP.md", neverClosing).findings.length,
    1,
    "control: a never-closing span still refuses",
  );
});

check("the wrap join refuses container edges (pass 11, F3)", () => {
  // A next line opening a blockquote or a list is a block boundary — the
  // marker text falling inside the joined string matched a command that
  // exists in no render: phantom provenance clearing the claim. The
  // continuation lines carry an ODD backtick count so the pre-fix parity
  // gate did fire the join (A/B-verified: pre-fix 0 findings, post-fix 1).
  const quoteOpen = ["El issue está cerrado `npm view x", "> `docs/ROADMAP.md` y `"].join("\n");
  equal(
    scan("docs/ROADMAP.md", quoteOpen).findings.length,
    1,
    "a quote-opening next line is a block boundary",
  );
  const listOpen = ["El issue está cerrado `npm view x", "- item `docs/ROADMAP.md` y `"].join("\n");
  equal(
    scan("docs/ROADMAP.md", listOpen).findings.length,
    1,
    "a list-opening next line is a block boundary",
  );
  // controls: a same-paragraph wrap still clears, and an in-quote wrap still
  // does not (rule 10 — the markers stay attached and break the token)
  const legal = ["El issue está cerrado. Ver `docs/", "ROADMAP.md` y sigue."].join("\n");
  equal(scan("docs/ROADMAP.md", legal).findings.length, 0, "control: legal wrap still clears");
  const inQuote = ["> El issue está cerrado. Ver `docs/", "> ROADMAP.md` y sigue."].join("\n");
  equal(
    scan("docs/ROADMAP.md", inQuote).findings.length,
    1,
    "control: an in-quote wrap still does not clear",
  );
});

check("the in-quote wrap behavior is declared per token class (pass 12, F1)", () => {
  // Rule 10 declares: inside a `>` paragraph a wrapped path/issue-ref token
  // breaks (markers attached) and does not clear, while a wrapped command
  // reading survives the line ending and clears. The old blanket declaration
  // ("never clears") contradicted the command class.
  const cmdWrap = ["> Run `pasco", "> doctor` — 3 checks pendientes."].join("\n");
  equal(
    scan("docs/ROADMAP.md", cmdWrap).findings.length,
    0,
    "a wrapped command reading inside a quote clears (declared)",
  );
  const pathWrap = ["> El issue está cerrado. Ver `docs/", "> ROADMAP.md` y sigue."].join("\n");
  equal(
    scan("docs/ROADMAP.md", pathWrap).findings.length,
    1,
    "a wrapped path token inside a quote still does not clear (declared)",
  );
});

check("the join refuses a nested list item (pass 12, F2)", () => {
  // Any list marker on the lower line opens a NEW item (sibling or nested),
  // which interrupts the paragraph — the pass-11 guard compared presence on
  // both lines and let a nested item cross when the current line was an item.
  const nestedDown = ["- el issue está cerrado. Ver `pasco", "  - doctor` y sigue"].join("\n");
  equal(
    scan("docs/ROADMAP.md", nestedDown).findings.length,
    1,
    "a nested item below is a block boundary (down-join)",
  );
  const nestedUp = ["- Ver `pasco", "  - doctor` — el issue está cerrado."].join("\n");
  equal(
    scan("docs/ROADMAP.md", nestedUp).findings.length,
    1,
    "a nested item below is a block boundary (above-join)",
  );
  // control: a marker-less continuation of the SAME item still wraps legally
  const sameItem = ["- el issue está cerrado. Ver `pasco", "  doctor` y sigue"].join("\n");
  equal(
    scan("docs/ROADMAP.md", sameItem).findings.length,
    0,
    "control: a same-item continuation still clears",
  );
});

check("blockquoteCites carries fence state across the paragraph boundary (pass 12, F3)", () => {
  // A quoted fence may open in one paragraph and close in the next (an empty
  // `>` line does not end a fence) — the local walk must not reset to
  // fence=null at the paragraph start, or fence CONTENT lines enter the
  // citation pool (the pass-5 F3 defect resurrected by the boundary).
  const crossing = [
    "> ```md",
    "> ejemplo",
    ">",
    "> ver `docs/ROADMAP.md`",
    "> ```",
    "> el issue está cerrado.",
  ].join("\n");
  equal(
    scan("docs/ROADMAP.md", crossing).findings.length,
    1,
    "a citation inside fence content across the boundary does not clear",
  );
  // control: a prose citation after the fence closes, in the second paragraph,
  // is genuine and clears
  const proseAfter = [
    "> ```md",
    "> ejemplo",
    ">",
    "> ```",
    "> ver `docs/ROADMAP.md` — el issue está cerrado.",
  ].join("\n");
  equal(
    scan("docs/ROADMAP.md", proseAfter).findings.length,
    0,
    "control: a prose citation after the fence close still clears",
  );
});

check("a quoted gen: marker registers its block (pass 12, F4)", () => {
  // GEN_OPEN/GEN_CLOSE test the container-stripped line, like the fence
  // tracking — a quoted marker registers (its content is generated, not
  // prose) and a quoted unclosed marker fails closed.
  const quoted = ["> <!-- gen:x -->", "> texto generado cerrado", "> <!-- /gen -->"].join("\n");
  equal(
    scan("docs/ROADMAP.md", quoted).findings.length,
    0,
    "quoted gen: content is not scanned as prose",
  );
  const unclosedQuoted = ["> <!-- gen:x -->", "> texto cerrado"].join("\n");
  const { unclosed } = scan("docs/ROADMAP.md", unclosedQuoted);
  equal(unclosed.length, 1, "a quoted unclosed gen: fails closed");
  let threw = false;
  try {
    verdict({ findings: [], unclosed }, { check: true });
  } catch (error) {
    threw = error instanceof GateError;
  }
  assert(threw, "verdict refuses a quoted unclosed gen:");
});

check("a quoted gen: block ends when the quote ends (pass 14, F1)", () => {
  // Reviewer probe (final review F1): the old bookkeeping had no
  // container-exit for `gen:` — a quoted open silenced the top-level claims
  // after the quote until any later close in any container. Pre-fix this
  // probe returned zero findings; the fix makes the container exit visible.
  const source = [
    "> <!-- gen:x -->",
    "> texto generado",
    "El issue está cerrado.",
    "Otra línea pendiente aquí.",
    "<!-- /gen -->",
    "El issue está cerrado.",
  ].join("\n");
  const { findings, unclosed } = scan("docs/ROADMAP.md", source);
  equal(findings.length, 3, "the claims after the quote are seen");
  equal(
    findings.map((f) => f.line).join(","),
    "3,4,6",
    "the claim lines (the close marker itself is not a claim)",
  );
  equal(unclosed.length, 0, "a container exit is not an unclosed block");
  // control: a quoted open with a quoted close still hides its content
  const closed = ["> <!-- gen:x -->", "> texto cerrado", "> <!-- /gen -->"].join("\n");
  equal(scan("docs/ROADMAP.md", closed).findings.length, 0, "quoted close still hides content");
});

check("a fence inside a QUOTED list item ends with the item (pass 14, F2)", () => {
  // Reviewer probe (final review F2): LIST_MARKER is anchored at line start,
  // so the old raw-line updateListStack never matched a quoted marker and the
  // quoted item exit was invisible — the fence swallowed the next item's
  // prose claim. Pre-fix this probe returned zero findings.
  const source = [
    "> - paso:",
    ">   ```sh",
    ">   echo ejemplo",
    "> - el issue está cerrado.",
    ">",
    "> ```sh",
    "> echo otro ejemplo",
    "> ```",
    "> texto con `docs/ROADMAP.md` pendiente aquí.",
  ].join("\n");
  const { findings, unclosed } = scan("docs/ROADMAP.md", source);
  equal(findings.length, 1, "the next quoted item's prose claim is seen");
  equal(findings[0].line, 4, "the claim line");
  equal(unclosed.length, 0, "no phantom unclosed");
  // control: the same shape at top level is pinned by pass 6, F2 above
});

check("a quoted pipe-led emoji line is a claim (pass 14, F3)", () => {
  // Reviewer probe (final review F3): the old isClaim tested the RAW line, so
  // `> | M7 | ✅ | done |` was invisible although rule 10 declares the emoji
  // enforced on a pipe-led line and the render of that line IS pipe-led.
  const quoted = scan("docs/ROADMAP.md", "> | M7 | ✅ | done |");
  equal(quoted.findings.length, 1, "the quoted pipe-led emoji line is seen");
  equal(quoted.findings[0].line, 1, "line number");
  const topLevel = scan("docs/ROADMAP.md", "| M7 | ✅ | done |");
  equal(topLevel.findings.length, 1, "control: the top-level line was already seen");
});

check("every matching allowlist entry counts the suppression (pass 14, F4)", () => {
  // Reviewer probe (final review F4): entries.find credited only the first
  // match, so a second entry matching the same file reported
  // W-ALLOWLIST-UNUSED while it did match a file with real findings — a false
  // rot signal. Pre-fix the second entry stayed at suppressed=0 and landed in
  // `unused`.
  const surfaces = [{ file: "docs/TUTORIAL.md", source: CLAIM }];
  const entries = [
    {
      path: "docs/TUT*",
      reason: "record",
      removalTrigger: "re-measure",
      matcher: /^docs\/TUT/,
    },
    {
      path: "docs/TUTORIAL.md",
      reason: "record",
      removalTrigger: "re-measure",
      matcher: /^docs\/TUTORIAL\.md$/,
    },
  ];
  const model = census(surfaces, entries, new Set());
  equal(model.findings.length, 0, "the claim is suppressed");
  equal(model.unused.length, 0, "neither entry reports false rot");
  equal(entries[0].suppressed, 1, "first entry credited");
  equal(entries[1].suppressed, 1, "second entry credited too");
});

check(
  "a `>`-led line inside a top-level fence in a list item is literal content (pass 15, F1)",
  () => {
    // Reviewer probe P1a: the list-exit branch measured indentOf(quoteStripped)
    // unconditionally, so a `>`-led line indented inside the item read 0 <
    // fenceListCol and closed a TOP-LEVEL fence early — a false finding on the
    // content line, the real close re-opening a phantom fence that swallowed
    // the prose claim, and a phantom unclosed E-GATE. Pre-fix this probe gave
    // findings=[4] + unclosed=[5:fence]; the fix measures the exit indent on
    // the fence's own container view (raw for a top-level fence).
    const source = [
      "- item",
      "  ```sh",
      "  contenido",
      "  > línea led con palabra cerrado",
      "  ```",
      "prosa con claim cerrado",
    ].join("\n");
    const { findings, unclosed } = scan("docs/ROADMAP.md", source);
    equal(findings.map((f) => f.line).join(","), "6", "only the prose claim is seen");
    equal(unclosed.length, 0, "the real close closes; no phantom fence");
    // same shape without a status word on the led line (reviewer probe P1b):
    // pre-fix findings=[] + unclosed=[5:fence] — the real claim swallowed
    // silently AND the document E-GATED.
    const quiet = [
      "- item",
      "  ```sh",
      "  contenido",
      "  > línea led sin palabra de estado",
      "  ```",
      "prosa con claim cerrado",
    ].join("\n");
    const res = scan("docs/ROADMAP.md", quiet);
    equal(res.findings.map((f) => f.line).join(","), "6", "the real claim is seen");
    equal(res.unclosed.length, 0, "no phantom unclosed");
    // control: a top-level fence NOT in a list keeps the pass-6 F1 rule — the
    // `>`-led line is literal content and the prose claim after the close is seen.
    const topLevel = ["```sh", "> línea led con cerrado", "```", "prosa con claim cerrado"].join(
      "\n",
    );
    equal(
      scan("docs/ROADMAP.md", topLevel)
        .findings.map((f) => f.line)
        .join(","),
      "4",
      "pass 6 F1 unchanged outside a list",
    );
  },
);

check("the quote citation pool reads the machine's fence marks (pass 15, F2)", () => {
  // Reviewer probe P2: a quoted fence inside a quoted list item ends by
  // item-exit on a close-shaped line, which re-opens a quote-level fence —
  // the citation on line 5 is fence CONTENT per CommonMark. The old local
  // walk in blockquoteCites had no container exits, treated the exit line as
  // a plain close, and pooled the citation as prose, clearing the bare claim
  // on line 7 (pre-fix findings=[] — a silent false negative against the
  // pass-5 F3 invariant). The pool now reads the main loop's disposition
  // marks (one home for fence state).
  const source = [
    "> - item",
    ">   ```sh",
    ">   contenido",
    "> ```",
    "> cita `docs/ROADMAP.md` aquí",
    "> ```",
    "> prosa quoted con claim cerrado",
  ].join("\n");
  const { findings, unclosed } = scan("docs/ROADMAP.md", source);
  equal(findings.map((f) => f.line).join(","), "7", "the fence-content citation does not clear");
  equal(unclosed.length, 0, "clean exit");
  // Reviewer probe P2b (FP direction): the item-exit line is prose per
  // CommonMark and carries the citation legally — pre-fix the local walk
  // excluded it from the pool (findings=[6], a false positive); the marks
  // pool it and the paragraph-scope rule clears the claim.
  const fp = [
    "> - item",
    ">   ```sh",
    ">   contenido",
    "> salida con cita `docs/ROADMAP.md`",
    "> otra línea de prosa quoted",
    "> prosa quoted con claim cerrado",
  ].join("\n");
  equal(scan("docs/ROADMAP.md", fp).findings.length, 0, "the legal paragraph citation clears");
  // control: a normally-closed quoted fence still excludes its content
  // citations (pass 5, F3) — the marks agree with the old local walk here.
  const control = [
    "> ```sh",
    "> cita `docs/ROADMAP.md` dentro del fence",
    "> ```",
    "> prosa con claim cerrado",
  ].join("\n");
  equal(
    scan("docs/ROADMAP.md", control)
      .findings.map((f) => f.line)
      .join(","),
    "4",
    "pass 5 F3 unchanged on normal shapes",
  );
});

check(
  "a gen: close marker registers inside a fence that opened within the region (pass 15, F3)",
  () => {
    // Reviewer probe P3: a fence opened inside gen: content swallowed the
    // region's close marker (markers were counted only with fence===null), and
    // inGen then silenced the prose claim on line 6 until a second top-level
    // close — pre-fix findings=[8] with unclosed=[] (a silent false negative
    // against the header's fail-closed invariant). The close marker is a
    // line-level token and now registers while the region is open, even inside
    // such a fence; GEN_OPEN still requires fence===null.
    const source = [
      "<!-- gen:demo -->",
      "```sh",
      "<!-- /gen -->",
      "contenido del fence",
      "```",
      "prosa con claim cerrado",
      "<!-- /gen -->",
      "otra prosa con claim cerrado",
    ].join("\n");
    const { findings, unclosed } = scan("docs/ROADMAP.md", source);
    equal(findings.map((f) => f.line).join(","), "6,8", "the prose claim after the fence is seen");
    equal(unclosed.length, 0, "the second close is a stray no-op, not an unclosed block");
    // control: a normal gen: block still hides its content.
    const normal = [
      "<!-- gen:demo -->",
      "contenido generado con palabra cerrado",
      "<!-- /gen -->",
      "prosa con claim cerrado",
    ].join("\n");
    equal(
      scan("docs/ROADMAP.md", normal)
        .findings.map((f) => f.line)
        .join(","),
      "4",
      "normal block unchanged",
    );
    // control: a prose-context fence SHOWING the markers opens no region
    // (GEN_OPEN keeps its fence===null gate).
    const show = [
      "```markdown",
      "<!-- gen:demo -->",
      "<!-- /gen -->",
      "```",
      "prosa con claim cerrado",
    ].join("\n");
    equal(
      scan("docs/ROADMAP.md", show)
        .findings.map((f) => f.line)
        .join(","),
      "5",
      "show-the-marker protected",
    );
    // control: an OPEN marker inside a fence while a region is open does not
    // nest (no phantom unclosed for the outer region).
    const asym = [
      "<!-- gen:a -->",
      "```sh",
      "<!-- gen:b -->",
      "```",
      "<!-- /gen -->",
      "prosa con claim cerrado",
    ].join("\n");
    const res = scan("docs/ROADMAP.md", asym);
    equal(res.findings.map((f) => f.line).join(","), "6", "the region ends at the top-level close");
    equal(res.unclosed.length, 0, "no nested open registered inside the fence");
  },
);

check("provenance sees Markdown inline-link targets and path fragments (pass 15, F4)", () => {
  // Reviewer probes: rule 10 declares "a path the commit carries" without
  // restricting the token form, but the implementation saw only backticked
  // tokens whose char class excluded `#` — a claim citing `[informe](docs/ROADMAP.md)`
  // or `` `docs/ROADMAP.md#estado` `` was flagged although both name a
  // tracked file the reader can open (pre-fix findings=[1] on both).
  equal(
    scan("docs/ROADMAP.md", "El hito está cerrado según [informe](docs/ROADMAP.md).").findings
      .length,
    0,
    "an inline link to a tracked file clears",
  );
  equal(
    scan("docs/ROADMAP.md", "El hito está cerrado según [estado](docs/ROADMAP.md#estado).").findings
      .length,
    0,
    "a link with a fragment clears",
  );
  equal(
    scan("docs/ROADMAP.md", "El hito está cerrado según `docs/ROADMAP.md#estado`.").findings.length,
    0,
    "a backticked path with a fragment clears",
  );
  // controls: membership still binds — an untracked target and an image
  // embed (not a citation) clear nothing.
  equal(
    scan("docs/ROADMAP.md", "El hito está cerrado según [informe](docs/GONE.md).").findings.length,
    1,
    "an untracked link target is refused",
  );
  equal(
    scan("docs/ROADMAP.md", "El hito está cerrado según ![informe](docs/ROADMAP.md).").findings
      .length,
    1,
    "an image embed is not a citation",
  );
});

check(
  "the either-join wrap policy is bounded to single-backtick spans (pass 15, F5, declared)",
  () => {
    // Reviewer probe P5: a citation wrapped across lines inside a DOUBLE-
    // backtick span (even tick parity) never joins and is refused — pre- and
    // post-fix findings=[1]. Declared bound (class 2, contract form): the
    // pass-3 F8 either-join policy applies to single-backtick spans; widening
    // it to double-backtick spans is a decision (the join guards of passes
    // 10/11/12 are parity-based), not a default. 0 live occurrences.
    const wrapped = ["El hito está cerrado según ``docs/", "ROADMAP.md`` en el repo."].join("\n");
    equal(
      scan("docs/ROADMAP.md", wrapped).findings.length,
      1,
      "double-backtick wrap does not join (declared)",
    );
    // control: the single-backtick wrap joins and clears (pass 3, F8).
    const single = ["El hito está cerrado según `docs/", "ROADMAP.md` en el repo."].join("\n");
    equal(scan("docs/ROADMAP.md", single).findings.length, 0, "single-backtick wrap still joins");
  },
);

check("a wrap join never crosses a table row (pass 16, F1)", () => {
  // Reviewer probes P1a/P1b/P1c: the wrap joins (down `logical`, above) had no
  // table-row boundary guard — GFM parses each row separately, so a code span
  // cannot cross rows, and the joined string fabricated a command token that
  // exists in no render and cleared a bare claim. Pre-fix all three probes
  // gave findings=[]; the fix guards both join stacks with !tableRow on either
  // side.
  const down = [
    "| H1 | H2 | H3 |",
    "|----|----|----|",
    "| M7 | cerrado | ver `pasco",
    "| M8 | doctor` |",
  ].join("\n");
  equal(
    scan("docs/ROADMAP.md", down)
      .findings.map((f) => f.line)
      .join(","),
    "3",
    "P1a: the claim row is seen",
  );
  const downAfter = [
    "| H1 | H2 | H3 |",
    "|----|----|----|",
    "| M7 | cerrado | ver `pasco",
    "doctor` y sigue",
  ].join("\n");
  equal(
    scan("docs/ROADMAP.md", downAfter)
      .findings.map((f) => f.line)
      .join(","),
    "3",
    "P1b: the join does not cross the table edge into the next paragraph",
  );
  const above = [
    "| H1 | H2 | H3 |",
    "|----|----|----|",
    "| M7 | ver `pasco | x |",
    "| M8 | cerrado | doctor` |",
  ].join("\n");
  equal(
    scan("docs/ROADMAP.md", above)
      .findings.map((f) => f.line)
      .join(","),
    "4",
    "P1c: the above-join is guarded too",
  );
  // controls: the quote-edge refusal (pass 11, F3) and the legal prose wrap
  // (pass 3, F8) are unchanged — the defect was isolated to the table boundary.
  const quoteEdge = ["El hito está cerrado según `pasco", "> doctor` en el repo."].join("\n");
  equal(
    scan("docs/ROADMAP.md", quoteEdge)
      .findings.map((f) => f.line)
      .join(","),
    "1",
    "quote edge still refused",
  );
  const prose = ["El hito está cerrado según `docs/", "ROADMAP.md` en el repo."].join("\n");
  equal(scan("docs/ROADMAP.md", prose).findings.length, 0, "legal prose wrap still clears");
});

check("the quote citation pool stops at quoted table rows and list items (pass 16, F2)", () => {
  // Reviewer probes P2a/P2b: the paragraph walk stopped only at empty `>`
  // lines, so it crossed quoted tables and quoted list items — block boundaries
  // per GFM/CommonMark — and a citation inside one cleared a bare claim in the
  // adjacent quoted paragraph (against the pass-9 F3 invariant). Pre-fix both
  // probes gave findings=[]; the walk now stops at table rows and list markers.
  const table = [
    "> | H1 | H2 |",
    "> |----|----|",
    "> | M7 | ver #532 |",
    "> | M8 | buffer |",
    "> prosa quoted con claim cerrado",
  ].join("\n");
  equal(
    scan("docs/ROADMAP.md", table)
      .findings.map((f) => f.line)
      .join(","),
    "5",
    "P2a: the table citation does not cross",
  );
  const items = [
    "> - item con cita `docs/ROADMAP.md`",
    "> - item buffer",
    "> - item buffer",
    "> - item con claim cerrado",
  ].join("\n");
  equal(
    scan("docs/ROADMAP.md", items)
      .findings.map((f) => f.line)
      .join(","),
    "4",
    "P2b: each item is its own block",
  );
  // controls: the empty `>` line still bounds the paragraph (pass 9, F3), and
  // a citation on an item's own marker line still clears its continuation
  // (same block — the walk includes the opener, then stops).
  const emptyLine = [
    "> párrafo con cita `docs/ROADMAP.md`",
    ">",
    "> prosa quoted con claim cerrado",
  ].join("\n");
  equal(
    scan("docs/ROADMAP.md", emptyLine)
      .findings.map((f) => f.line)
      .join(","),
    "3",
    "empty `>` line still bounds the paragraph",
  );
  const sameItem = [
    "> - item con cita `docs/ROADMAP.md`",
    ">   continuación con claim cerrado",
  ].join("\n");
  equal(
    scan("docs/ROADMAP.md", sameItem).findings.length,
    0,
    "same-item citation still clears its continuation",
  );
});

check("generated content is not prose for the citation pool (pass 16, F3)", () => {
  // Reviewer probe P3: gen: content lines exited via `if (inGen) continue`
  // without a disposition mark, so they read as "prose" to the pool and a
  // citation inside a quoted gen: block cleared a bare claim (against pass 5
  // F3, reiterated in pass 15 F2). Pre-fix findings=[]; the inGen skip now
  // marks disposition "gen" and the pool reads prose marks only.
  const source = [
    "> <!-- gen:demo -->",
    "> contenido con `docs/ROADMAP.md`",
    "> <!-- /gen -->",
    "> párrafo buffer sin cita",
    "> prosa quoted con claim cerrado",
  ].join("\n");
  equal(
    scan("docs/ROADMAP.md", source)
      .findings.map((f) => f.line)
      .join(","),
    "5",
    "the gen-content citation does not clear",
  );
  // control: the same citation in quoted prose (no gen block) still clears
  // legally via the pool — the defect was isolated to the missing mark.
  const control = [
    "> párrafo con cita `docs/ROADMAP.md`",
    "> párrafo buffer sin cita",
    "> prosa quoted con claim cerrado",
  ].join("\n");
  equal(
    scan("docs/ROADMAP.md", control).findings.length,
    0,
    "prose citation still clears via the pool",
  );
});

check("the line above is read literally across container edges (pass 16, F5, declared)", () => {
  // Reviewer probe P4: a citation on a QUOTED line above a TOP-LEVEL claim
  // clears via the base case ([aboveRaw]) — rule 10's literal text ("the line
  // or the one above it") allows it, while the pass-11 F3 rationale (container
  // edges are block boundaries) reads against it: class 2, two legitimate
  // readers. Declared resolution (header): the line above is read LITERALLY —
  // real provenance on the adjacent line counts across container edges; the
  // pass-11 F3 guards scope to the wrap JOINS, which would otherwise fabricate
  // a token that exists in no render (the base case fabricates nothing). This
  // pin documents the declared reading; bounding the base case to the same
  // block is a decision, not a default. 0 live impact either way.
  const source = ["> ver `docs/ROADMAP.md` aquí", "el issue está cerrado."].join("\n");
  equal(
    scan("docs/ROADMAP.md", source).findings.length,
    0,
    "declared: the literal line above clears",
  );
});

check("a quoted close-shaped line does not close a top-level gen: region (pass 17, F1)", () => {
  // Reviewer probes P1a/P1d: the pass-15 F3 top-of-loop close check (and
  // structureLine's marker branch) tested GEN_CLOSE on quoteStripped
  // unconditionally, so a `> <!-- /gen -->` line closed a TOP-LEVEL region —
  // contradicting the header's declared top-level mirror (a `>` line is
  // literal content, pass 6 F1's seen-line rule). Pre-fix P1a gave
  // findings=[4] + unclosed=[] (the region closed at the quoted marker and
  // the later prose was scanned — and a region whose only close-shaped line
  // was quoted passed WITHOUT the fail-closed E-GATE). The close test now sees
  // the region's own container view (raw for top-level, quote-stripped for
  // quoted) at both sites.
  const topLevel = [
    "<!-- gen:x -->",
    "contenido generado cerrado",
    "> <!-- /gen -->",
    "prosa con claim cerrado",
  ].join("\n");
  const res = scan("docs/ROADMAP.md", topLevel);
  equal(res.findings.length, 0, "the quoted marker does not close the top-level region");
  equal(
    res.unclosed.map((u) => `${u.line}:${u.kind}`).join(","),
    "1:gen",
    "the unclosed region fails closed at EOF (no silent bypass)",
  );
  // P1d (false-positive direction): content after the quoted marker is no
  // longer scanned as prose.
  const fp = [
    "<!-- gen:x -->",
    "contenido generado",
    "> <!-- /gen -->",
    "línea pendiente aquí",
  ].join("\n");
  const res2 = scan("docs/ROADMAP.md", fp);
  equal(res2.findings.length, 0, "generated content after the quoted marker is not scanned");
  equal(res2.unclosed.map((u) => `${u.line}:${u.kind}`).join(","), "1:gen", "still fail-closed");
  // controls: a QUOTED region still closes on its quoted marker (pass 12, F4);
  // the pass-15 F3 shape (close marker inside a fence at top level) still
  // registers; the fence mirror (pass 6, F1) is unchanged.
  const quoted = [
    "> <!-- gen:x -->",
    "> contenido generado cerrado",
    "> <!-- /gen -->",
    "prosa con claim cerrado",
  ].join("\n");
  const res3 = scan("docs/ROADMAP.md", quoted);
  equal(
    res3.findings.map((f) => f.line).join(","),
    "4",
    "quoted region still closes on its quoted marker",
  );
  equal(res3.unclosed.length, 0, "no unclosed for the quoted region");
  const inFence = [
    "<!-- gen:demo -->",
    "```sh",
    "<!-- /gen -->",
    "contenido del fence",
    "```",
    "prosa con claim cerrado",
    "<!-- /gen -->",
    "otra prosa con claim cerrado",
  ].join("\n");
  equal(
    scan("docs/ROADMAP.md", inFence)
      .findings.map((f) => f.line)
      .join(","),
    "6,8",
    "pass-15 F3 shape unchanged (top-level close inside a fence registers)",
  );
  const fenceMirror = ["```sh", "contenido", "> ```", "prosa con claim cerrado"].join("\n");
  const res4 = scan("docs/ROADMAP.md", fenceMirror);
  equal(res4.findings.length, 0, "fence mirror unchanged");
  equal(
    res4.unclosed.map((u) => `${u.line}:${u.kind}`).join(","),
    "1:fence",
    "fence fail-closed unchanged",
  );
});

check("the command provenance vocabulary is a closed declared list (pass 17, F2, declared)", () => {
  // Reviewer probes: rule 10 says "the command that produced the reading" and
  // the header said "a command on the line", but the regex admits a closed
  // list of eleven names that no declaration surface named — class 2, two
  // legitimate readers. Declared resolution (regex comment + header +
  // AGENTS.md rule 10): the vocabulary is the closed list of eleven commands
  // (grep, ls, gh, npm, node, pnpm, curl, git, python3, jq, pasco), each with
  // at least one argument character; an open any-word regex would admit prose
  // spans and clear claims silently, so widening is a decision. This pin
  // documents the declared boundary: commands outside the list are refused.
  equal(
    scan("docs/ROADMAP.md", "El issue está cerrado según `docker ps`.").findings.length,
    1,
    "declared: a command outside the closed list is refused",
  );
  equal(
    scan("docs/ROADMAP.md", "El issue está cerrado según `make test`.").findings.length,
    1,
    "declared: make is outside the list",
  );
  // controls: listed commands with arguments still clear.
  equal(
    scan("docs/ROADMAP.md", "El issue está cerrado según `git status`.").findings.length,
    0,
    "git still clears",
  );
  equal(
    scan("docs/ROADMAP.md", "El issue está cerrado según `pasco doctor`.").findings.length,
    0,
    "pasco still clears",
  );
});

if (failures > 0) {
  console.log(`state-claims self-test: FAIL (${failures})`);
  process.exit(1);
}
console.log("state-claims self-test: PASS");
