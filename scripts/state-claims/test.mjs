#!/usr/bin/env node
/**
 * state-claims self-test (#534). Each case seeds the defect the gate claims to
 * refuse: a gate that cannot fail on a planted claim is folklore.
 *
 * The behavioral spec is AGENTS.md rule 10 plus the gate's header. Block
 * structure comes from `marked` (issue #602), so the container-composition
 * pins of the hand-rolled predecessor (PR #559 passes 2–17) are not ported:
 * marked owns fence/table/quote/list semantics natively, and the pins below
 * pin the gate's own contract — claim vocabulary, legal forms, line scope,
 * fail-closed, modes, allowlist. Declared out of scope (header): wrap-joins
 * and paragraph citation pooling — citations are single-line.
 *
 * Runs after `pnpm install` (marked is a devDependency) — declared in ci.yml.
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

/** The tracked set the unit cases cite against: a path citation counts only
 *  when it names a tracked file or a directory holding tracked files — the
 *  mechanical form of "a reader can check it". */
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
  equal(unclosed[0].kind, "gen", "kind");
  for (const check of [true, false]) {
    let threw = false;
    try {
      verdict({ findings: [], unclosed, unused: [] }, { check });
    } catch (error) {
      threw = error instanceof GateError;
    }
    assert(threw, `verdict refuses an unclosed block (check=${check})`);
  }
});

check("a fenced code block is an example, not a claim", () => {
  const source = ["```md", CLAIM, "```"].join("\n");
  equal(scan("docs/ROADMAP.md", source).findings.length, 0, "clean");
});

check("an unclosed fence at EOF FAILS closed", () => {
  const { findings, unclosed } = scan("docs/ROADMAP.md", ["```sh", CLAIM].join("\n"));
  equal(findings.length, 0, "fenced claim is an example");
  equal(unclosed.length, 1, "one unclosed fence");
  equal(unclosed[0].kind, "fence", "kind");
  let threw = false;
  try {
    verdict({ findings: [], unclosed, unused: [] }, { check: true });
  } catch (error) {
    threw = error instanceof GateError;
  }
  assert(threw, "verdict refuses an unclosed fence");
});

check("an unclosed fence inside a quote at EOF also fails closed", () => {
  const { unclosed } = scan("docs/USER-GUIDE.md", ["> ```sh", "> echo ejemplo"].join("\n"));
  equal(unclosed.length, 1, "one unclosed fence");
  equal(unclosed[0].kind, "fence", "kind");
});

check("a fence that ends at its container's exit mid-document is NOT unclosed", () => {
  // Legal CommonMark: the fence ends with the list item. The claim on the next
  // item's line is seen.
  const source = ["- paso:", "  ```sh", "  echo ejemplo", "- el milestone está cerrado."].join(
    "\n",
  );
  const { findings, unclosed } = scan("docs/ROADMAP.md", source);
  equal(findings.length, 1, "the next item's prose claim is seen");
  equal(findings[0].line, 4, "the claim line");
  equal(unclosed.length, 0, "no phantom unclosed");
});

check("an inline backtick span opens no phantom fence", () => {
  // "```inline``` ejemplo" is an inline code span per CommonMark — marked
  // parses it natively; the claim after it is seen.
  const source = ["```inline``` ejemplo", CLAIM].join("\n");
  const { findings, unclosed } = scan("docs/ROADMAP.md", source);
  equal(unclosed.length, 0, "no phantom fence");
  equal(findings.length, 1, "the claim after the span is seen");
});

check("a fence closes only at >= its opening length", () => {
  // A 4-backtick fence is not closed by an inner 3-backtick example line.
  const source = ["````md", "```", CLAIM, "````"].join("\n");
  const { findings, unclosed } = scan("docs/ROADMAP.md", source);
  equal(findings.length, 0, "the claim inside the 4-backtick fence is an example");
  equal(unclosed.length, 0, "no phantom unclosed fence");
});

check("a fence inside a blockquote is tracked and ends with the quote", () => {
  const quoted = ["> ```sh", "> echo cerrado", "> ```"].join("\n");
  const q = scan("docs/USER-GUIDE.md", quoted);
  equal(q.findings.length, 0, "quoted fence content is an example, not a claim");
  equal(q.unclosed.length, 0, "closed within the quote");
  const openQuote = ["> ```sh", "> echo ejemplo", CLAIM].join("\n");
  const r = scan("docs/ROADMAP.md", openQuote);
  equal(r.findings.length, 1, "the claim after the quote is seen");
  equal(r.unclosed.length, 0, "no phantom unclosed at EOF");
});

check("a quote line cannot close a top-level fence", () => {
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

check("the warning sign matches with or without the variation selector", () => {
  equal(scan("docs/ROADMAP.md", "| M7 | ⚠ | parcial |").findings.length, 1, "bare ⚠");
  equal(scan("docs/ROADMAP.md", "| M7 | ⚠️ | parcial |").findings.length, 1, "⚠️ with FE0F");
});

check("a pipe-less GFM table body row with a status emoji is a claim", () => {
  const { findings } = scan("docs/ROADMAP.md", "M7 | ✅ | done\n--- | --- | ---\nM8 | ✅ | done");
  equal(findings.length, 1, "the body row is seen");
  equal(findings[0].line, 3, "the body row, not the header");
});

check("a short-delimiter table opens", () => {
  const source = ["| Milestone | Estado |", "|-|-|", "M7 | ✅ | done"].join("\n");
  const { findings } = scan("docs/ROADMAP.md", source);
  equal(findings.length, 1, "the body row's emoji is seen");
  equal(findings[0].line, 3, "the body row");
});

check("a header whose cell count differs from the delimiter is prose, not a table", () => {
  // GFM: "The header row must match the delimiter row in the number of cells."
  const mismatched = scan("docs/ROADMAP.md", "| Abierto | B | C |\n|---|---|\n| x | y | z |");
  equal(mismatched.findings.length, 1, "the mismatched header is prose: its status word is seen");
  equal(mismatched.findings[0].line, 1, "the header line itself");
  equal(
    scan("docs/ROADMAP.md", "| Abierto | B | C |\n|---|---|---|").findings.length,
    0,
    "well-formed header still skipped",
  );
});

check("a body row above a mid-table delimiter is seen", () => {
  // Per GFM a table has one delimiter row; a second delimiter-looking line
  // mid-table is a body row.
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
});

check("a claim before a bare --- divider is NOT silenced", () => {
  equal(scan("docs/ROADMAP.md", `${CLAIM}\n---\n`).findings.length, 1, "divider");
  equal(scan("docs/ROADMAP.md", `${CLAIM}\n---texto\n`).findings.length, 1, "dash-led prose");
  equal(scan("docs/ROADMAP.md", `Título de sección\n---\n${CLAIM}`).findings.length, 1, "setext");
});

check("a body row before a bare --- divider is NOT silenced", () => {
  equal(
    scan("docs/ROADMAP.md", "| M7 | cerrado |\n---\n").findings.length,
    1,
    "body row before divider",
  );
  const table = ["| Milestone | Estado |", "|---|---|", "| M7 | cerrado |", "---"].join("\n");
  equal(scan("docs/ROADMAP.md", table).findings.length, 1, "last body row before divider");
});

check("a table inside a blockquote opens", () => {
  const body = ["> | Milestone | Estado |", "> |---|---|", "> | M7 | ✅ | done |"].join("\n");
  const bodyResult = scan("docs/ROADMAP.md", body);
  equal(bodyResult.findings.length, 1, "the quoted body row's emoji is seen");
  equal(bodyResult.findings[0].line, 3, "the body row");
  const header = ["> | Cerrado | Estado |", "> |---|---|"].join("\n");
  equal(scan("docs/ROADMAP.md", header).findings.length, 0, "the quoted header is still skipped");
});

check("a quoted pipe-led emoji line is a claim", () => {
  const quoted = scan("docs/ROADMAP.md", "> | M7 | ✅ | done |");
  equal(quoted.findings.length, 1, "the quoted pipe-led emoji line is seen");
  equal(quoted.findings[0].line, 1, "line number");
});

check("an indented delimiter does not open a table", () => {
  equal(
    scan("docs/ROADMAP.md", ["| El issue está cerrado |", "    |---|"].join("\n")).findings.length,
    1,
    "an indented delimiter is prose",
  );
  equal(
    scan("docs/ROADMAP.md", ["> | El issue está cerrado |", "| --- |"].join("\n")).findings.length,
    1,
    "a delimiter in another container does not open a table",
  );
});

check("provenance refuses non-repo slash tokens and accepts pasco", () => {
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
  equal(
    scan("docs/ROADMAP.md", "Run `pasco doctor` — 3 checks pendientes.").findings.length,
    0,
    "pasco accepted",
  );
});

check("a path citation must name a tracked file or directory", () => {
  const tracked = new Set(["docs/ROADMAP.md", "README.md", "docs/research/01-prior-art.md"]);
  const findings = (token) =>
    scanSurface("docs/ROADMAP.md", `The milestone is cerrado \`${token}\`.`, tracked).findings
      .length;
  equal(findings("and/or.md"), 1, "and/or.md refused");
  equal(findings("foo/bar.md"), 1, "foo/bar.md refused");
  equal(findings("nonexistent.md"), 1, "nonexistent.md refused");
  equal(findings("docs/GONE.md"), 1, "nonexistent file under a real root refused");
  equal(findings("docs/GONE/"), 1, "directory without tracked files refused");
  equal(findings("foo/bar"), 1, "non-root slash token refused");
  equal(findings("docs"), 1, "bare directory word refused");
  equal(findings("docs/ROADMAP.md"), 0, "tracked file accepted");
  equal(findings("README.md"), 0, "bare root-level tracked file accepted");
  equal(findings("docs/research/"), 0, "directory holding tracked files accepted");
});

check("a tracked path under a dot-directory is provenance", () => {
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

check("provenance sees Markdown inline-link targets and path fragments", () => {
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

check("a bare command word clears nothing", () => {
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

check("the command provenance vocabulary is a closed declared list", () => {
  equal(
    scan("docs/ROADMAP.md", "El issue está cerrado según `docker ps`.").findings.length,
    1,
    "a command outside the closed list is refused",
  );
  equal(
    scan("docs/ROADMAP.md", "El issue está cerrado según `make test`.").findings.length,
    1,
    "make is outside the list",
  );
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
  equal(
    scan("docs/ROADMAP.md", "El issue está cerrado según `python script.py`.").findings.length,
    1,
    "bare python is outside the closed list (python3 is the declared name)",
  );
});

check("a dated source tag alone is not provenance", () => {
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

check("English status words are not enforced (declared vocabulary)", () => {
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

check("citations are single-line: a wrapped citation does NOT clear (declared)", () => {
  // Rule 10's literal text: the line or the one above. No wrap-joins.
  const source = "See `docs/ROADMAP.md\n` for the cerrado state.";
  equal(scan("docs/ROADMAP.md", source).findings.length, 1, "the wrapped citation does not clear");
  const cmdWrap = "Run `pasco\ndoctor` — 3 checks pendientes.";
  equal(scan("docs/ROADMAP.md", cmdWrap).findings.length, 1, "the wrapped command does not clear");
});

check("no paragraph citation pooling: only the line or the one above (declared)", () => {
  // A citation two lines above does not clear; the line above does.
  const twoAbove = ["> See `docs/ROADMAP.md`", "> buffer line", "> El issue está cerrado."].join(
    "\n",
  );
  const r = scan("docs/ROADMAP.md", twoAbove);
  equal(r.findings.length, 1, "a citation two lines above does not clear");
  equal(r.findings[0].line, 3, "the claim line");
  const oneAbove = ["> See `docs/ROADMAP.md`", "> El issue está cerrado."].join("\n");
  equal(scan("docs/ROADMAP.md", oneAbove).findings.length, 0, "the line above still clears");
});

check("the line above is read literally across container edges (declared)", () => {
  const source = ["> ver `docs/ROADMAP.md` aquí", "el issue está cerrado."].join("\n");
  equal(scan("docs/ROADMAP.md", source).findings.length, 0, "the literal line above clears");
});

check("a code line above clears nothing (example text is not a citation)", () => {
  const source = ["```md", "`docs/ROADMAP.md`", "```", "el issue está cerrado."].join("\n");
  equal(
    scan("docs/ROADMAP.md", source).findings.length,
    1,
    "the fence-content citation does not clear",
  );
});

check("a citation inside a quoted fence does not clear the claim below", () => {
  const source = ["> ```md", "> `docs/ROADMAP.md`", "> ```", "> El milestone está cerrado."].join(
    "\n",
  );
  equal(
    scan("docs/ROADMAP.md", source).findings.length,
    1,
    "claim seen: the fence citation does not clear",
  );
  const control = ["> `docs/ROADMAP.md`", "> El milestone está cerrado."].join("\n");
  equal(
    scan("docs/ROADMAP.md", control).findings.length,
    0,
    "prose citation in the quote still clears",
  );
});

check("gen: markers are column-0 line tokens (declared subset)", () => {
  // A marker shown inside a fenced example opens no region.
  const show = [
    "```markdown",
    "<!-- gen:demo -->",
    "<!-- /gen -->",
    "```",
    "prosa con claim cerrado",
  ].join("\n");
  equal(scan("docs/ROADMAP.md", show).findings.length, 1, "show-the-marker protected");
  // A QUOTED marker is quoted text, not a region opener: its content is scanned.
  const quoted = ["> <!-- gen:x -->", "> texto generado cerrado"].join("\n");
  equal(scan("docs/ROADMAP.md", quoted).findings.length, 1, "a quoted marker opens no region");
  // An INDENTED marker (inside a list item) is not column 0 either: no region.
  const indented = [
    "- notas",
    "  <!-- gen:x -->",
    "  El milestone está cerrado.",
    "  <!-- /gen -->",
  ].join("\n");
  const r = scan("docs/ROADMAP.md", indented);
  equal(r.findings.length, 1, "an indented marker opens no region");
  equal(r.findings[0].line, 3, "the indented content line is scanned");
  equal(r.unclosed.length, 0, "no region, no unclosed");
});

check("an unclosed HTML comment running to EOF fails closed (declared)", () => {
  // A typo'd <!-- swallows the whole tail per CommonMark (blank lines do not
  // end a comment block) — the gate must be loud, not silent.
  const source = ["<!--", "El issue está cerrado.", "El milestone está mergeado."].join("\n");
  const { findings, unclosed } = scan("docs/ROADMAP.md", source);
  equal(findings.length, 0, "the tail is inside the comment block");
  equal(unclosed.length, 1, "one unclosed block");
  equal(unclosed[0].kind, "html", "kind");
  let threw = false;
  try {
    verdict({ findings: [], unclosed, unused: [] }, { check: false });
  } catch (error) {
    threw = error instanceof GateError;
  }
  assert(threw, "verdict refuses an unclosed comment in report mode too");
  // A closed comment is fine, and prose after it is scanned.
  const closed = ["<!--", "comentario", "-->", "", "El issue está cerrado."].join("\n");
  const r = scan("docs/ROADMAP.md", closed);
  equal(r.findings.length, 1, "prose after a closed comment is scanned");
  equal(r.findings[0].line, 5, "the prose line");
  equal(r.unclosed.length, 0, "closed comment leaves no unclosed");
  // A <div>-kind block running to EOF is parser-legal: declared residual, not reported.
  const div = ["<div>", "contenido"].join("\n");
  equal(scan("docs/ROADMAP.md", div).unclosed.length, 0, "div-kind block to EOF is not reported");
});

check("an inline comment span may not cross a blank line or reach EOF open (fail-closed)", () => {
  // CommonMark ends the paragraph at the blank line and renders the unclosed
  // mid-line opener as literal, VISIBLE text — the gate must see the tail and
  // refuse the surface, never silently hide it.
  const crossesBlank = scan(
    "docs/ROADMAP.md",
    ["prosa con <!-- typo aquí", "", "El issue está cerrado."].join("\n"),
  );
  equal(crossesBlank.unclosed.length, 1, "inline span crossing a blank line is unclosed");
  equal(crossesBlank.unclosed[0].kind, "html", "kind");
  equal(crossesBlank.unclosed[0].line, 1, "the opener line");
  equal(crossesBlank.findings.length, 1, "the tail claim is seen, not hidden");
  equal(crossesBlank.findings[0].line, 3, "the tail claim's line");
  let threw = false;
  try {
    verdict({ findings: [], unclosed: crossesBlank.unclosed, unused: [] }, { check: false });
  } catch (error) {
    threw = error instanceof GateError;
  }
  assert(threw, "verdict refuses the inline unclosed span in report mode too");
  const atEof = scan("docs/ROADMAP.md", ["prosa con <!-- typo", "más prosa"].join("\n"));
  equal(atEof.unclosed.length, 1, "inline span open at EOF is unclosed");
  equal(atEof.unclosed[0].line, 1, "the opener line");
  // A span that closes within its paragraph (across a soft break) is legal.
  const inParagraph = scan(
    "docs/ROADMAP.md",
    ["prosa con <!-- nota", "interior --> visible", "", "El issue está cerrado."].join("\n"),
  );
  equal(inParagraph.unclosed.length, 0, "a span closing within its paragraph is legal");
  equal(inParagraph.findings.length, 1, "the claim after the paragraph is scanned");
  equal(inParagraph.findings[0].line, 4, "line number");
  // A block-level span may cross blank lines (block semantics; classify owns EOF).
  const blockSpan = scan(
    "docs/ROADMAP.md",
    ["<!--", "", "interior", "-->", "", "prosa limpia"].join("\n"),
  );
  equal(blockSpan.unclosed.length, 0, "a block span crossing a blank line is legal");
  equal(blockSpan.findings.length, 0, "nothing to flag");
});

check("a list-marker-prefixed pipe-led emoji line is a claim (declared context)", () => {
  const source = "- | M7 | ✅ | done |";
  equal(
    scan("docs/ROADMAP.md", source).findings.length,
    1,
    "the marker-prefixed pipe-led row is seen",
  );
  // control: a feature bullet without a leading pipe is still not a claim
  equal(
    scan("README.md", "- ✅ **`pasco validate`** — validates").findings.length,
    0,
    "feature bullet clean",
  );
});

check("a gen: close marker inside a fence does not close the region (declared)", () => {
  // The region runs until its close on a non-code line; content inside the
  // open region is generated, and a region with no real close fails closed.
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
  equal(findings.map((f) => f.line).join(","), "8", "only the prose after the real close is seen");
  equal(unclosed.length, 0, "the real close closed the region");
  const noClose = ["<!-- gen:demo -->", "```sh", "<!-- /gen -->", "```"].join("\n");
  const r = scan("docs/ROADMAP.md", noClose);
  equal(r.unclosed.length, 1, "no real close: the region fails closed");
  equal(r.unclosed[0].kind, "gen", "kind");
});

check("html-block lines are scanned as prose; comment spans are not", () => {
  // The render shows <div> interiors and trailing prose after a comment close;
  // the gate scans them. Comment spans themselves are invisible and stripped.
  const source = ["<div>", "cerrado inside html", "</div>", "", "prosa pendiente aquí"].join("\n");
  const { findings } = scan("docs/ROADMAP.md", source);
  equal(
    findings.map((f) => f.line),
    [2, 5],
    "the div-interior claim and the prose claim are both seen",
  );
  // A comment-led line with trailing visible prose: the prose is scanned.
  const trailing = scan("docs/ROADMAP.md", "<!-- nota --> El issue está cerrado.");
  equal(trailing.findings.length, 1, "trailing prose after a same-line comment is scanned");
  equal(trailing.findings[0].line, 1, "line number");
  // A div block swallowing the following prose (no blank line): still scanned.
  const swallowed = scan(
    "docs/ROADMAP.md",
    ["<div>", "x", "</div>", "El issue está cerrado."].join("\n"),
  );
  equal(swallowed.findings.length, 1, "prose after </div> without a blank line is scanned");
  equal(swallowed.findings[0].line, 4, "line number");
});

check("a citation inside an HTML comment clears nothing", () => {
  // Comments are invisible in the render: their tokens are not provenance.
  const above = scan(
    "docs/ROADMAP.md",
    ["<!-- `docs/ROADMAP.md` -->", "El issue está cerrado."].join("\n"),
  );
  equal(above.findings.length, 1, "a comment citation on the line above does not clear");
  equal(above.findings[0].line, 2, "line number");
  const trailing = scan("docs/ROADMAP.md", "El issue está cerrado. <!-- `docs/ROADMAP.md` -->");
  equal(trailing.findings.length, 1, "a trailing comment citation does not clear");
  const issueRef = scan("docs/ROADMAP.md", ["<!-- #535 -->", "El issue está cerrado."].join("\n"));
  equal(issueRef.findings.length, 1, "a comment issue-ref does not clear");
  // The evidence: anchor is the exception by design — a comment form read raw.
  const anchor = scan(
    "docs/ROADMAP.md",
    ["<!-- evidence: run as_of=abc1234 kind=record -->", "El issue está cerrado."].join("\n"),
  );
  equal(anchor.findings.length, 0, "the anchor still clears from the raw line above");
  // Comment interiors are not scanned.
  const interior = scan(
    "docs/ROADMAP.md",
    ["<!--", "cerrado en comentario", "-->", "prosa limpia"].join("\n"),
  );
  equal(interior.findings.length, 0, "comment interior claims are invisible and not scanned");
  // A backticked marker inside code is not a comment delimiter.
  const inCode = scan(
    "docs/ROADMAP.md",
    ["prose with `<!--` inline", "El issue está cerrado."].join("\n"),
  );
  equal(inCode.findings.length, 1, "a backticked <!-- opens no comment state");
  equal(inCode.findings[0].line, 2, "the claim after is seen");
});

check(
  "the corpus is tracked Markdown only, with records excluded by class (and non-ASCII names included)",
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
        const result = spawnSync("git", args, {
          cwd: dir,
          maxBuffer: 64 * 1024 * 1024,
          timeout: 30_000,
        });
        if (result.status !== 0) throw new Error(`git ${args.join(" ")} failed`);
      };
      git(["init", "-q"]);
      git(["add", "-A"]);
      const files = collectSurfaces(dir).map((surface) => surface.file);
      equal(
        files,
        ["README.md", "docs/ROADMAP.md", "docs/diseño.md"],
        "scope — a non-ASCII name is not silently dropped (ls-files -z)",
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },
);

check("line numbers stay exact through every container shape", () => {
  // The token→line mapping is the gate's highest-risk mechanism: a wrong line
  // number misreports every finding. Each case plants one bare claim and pins
  // the line it is reported at.
  const cases = [
    ["marker-only item", "-\n  content cerrado aquí\n- next\n", [2]],
    ["lazy quote", "> line one\nlazy line cerrado aquí\n> line three\n", [2]],
    ["nested list", "- a\n  - b cerrado aquí\n- c\n", [2]],
    ["quote in item", "- a\n  > quoted cerrado aquí\n- b\n", [2]],
    ["item in quote", "> - a cerrado aquí\n> - b\n", [1]],
    ["deep nest", "> > > deep cerrado aquí\n", [1]],
    ["fence in item then claim", "- paso:\n  ```sh\n  echo x\n  ```\n- claim cerrado aquí\n", [5]],
    ["table in quote", "> | H |\n> |---|\n> | ✅ cerrado |\n", [3]],
    ["crlf", "line a\r\nline b cerrado aquí\r\n", [2]],
    ["multi-para item", "- para1\n\n  para2 cerrado aquí\n- next\n", [3]],
    ["heading then claim", "# Title\n\ntext cerrado aquí\n", [3]],
    ["setext", "Title\n===\n\ntext cerrado aquí\n", [4]],
    ["blockquote multi-line para", "> line1\n> line2 cerrado aquí\n> line3\n", [2]],
    ["item continuation", "- first line\n  second line cerrado aquí\n", [2]],
    ["ordered list", "1. one\n2. two cerrado aquí\n3. three\n", [2]],
    ["task list", "- [ ] task cerrado aquí\n- [x] done\n", [1]],
  ];
  for (const [name, src, expected] of cases) {
    const r = scanSurface("docs/ROADMAP.md", src, TRACKED);
    equal(
      r.findings.map((f) => f.line),
      expected,
      `${name} — claim line`,
    );
    equal(r.unclosed.length, 0, `${name} — no unclosed`);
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
  const model = census(surfaces, entries, new Set());
  equal(model.findings.length, 0, "suppressed");
  equal(model.unused.length, 1, "unused entry");
});

check("an allowlist entry on a CLEAN surface suppresses nothing and warns", () => {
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

check("every matching allowlist entry counts the suppression", () => {
  const surfaces = [{ file: "docs/TUTORIAL.md", source: CLAIM }];
  const entries = [
    { path: "docs/TUT*", reason: "record", removalTrigger: "re-measure", matcher: /^docs\/TUT/ },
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

check("an allowlist entry can never match a gated surface", () => {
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

check("allowlist globs follow glob semantics", () => {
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

check("a malformed allowlist is a gate error", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "state-claims-allow-"));
  try {
    mkdirSync(path.join(dir, "scripts", "state-claims"), { recursive: true });
    const write = (json) =>
      writeFileSync(path.join(dir, "scripts", "state-claims", "allowlist.json"), json, "utf8");
    write(JSON.stringify({ entries: [{ path: "docs/X.md", reason: "record" }] }));
    let threw = false;
    try {
      loadAllowlist(dir);
    } catch (error) {
      threw = error instanceof GateError;
    }
    assert(threw, "entry without removalTrigger is refused");
    write(JSON.stringify({ entries: [null] }));
    let threwNull = null;
    try {
      loadAllowlist(dir);
    } catch (error) {
      threwNull = error;
    }
    assert(threwNull instanceof GateError, "null entry is a GateError, not a TypeError");
    assert(!String(threwNull).includes("TypeError"), "no raw TypeError escapes");
    write("null\n");
    let threwNullFile = false;
    try {
      loadAllowlist(dir);
    } catch (error) {
      threwNullFile = error instanceof GateError;
    }
    assert(threwNullFile, "null allowlist is a GateError");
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

/** CLI-level cases spawn the real entry point against a scratch git repo. */
function cliCase(name, run) {
  check(name, () => {
    const dir = mkdtempSync(path.join(tmpdir(), "state-claims-cli-"));
    const run2 = (args) =>
      spawnSync(process.execPath, [path.join(here, "check.mjs"), ...args], {
        cwd: dir,
        encoding: "utf8",
        maxBuffer: 64 * 1024 * 1024,
        timeout: 30_000,
      });
    const git = (args) => {
      const result = spawnSync("git", args, {
        cwd: dir,
        maxBuffer: 64 * 1024 * 1024,
        timeout: 30_000,
      });
      if (result.status !== 0) throw new Error(`git ${args.join(" ")} failed`);
    };
    try {
      mkdirSync(path.join(dir, "scripts", "state-claims"), { recursive: true });
      writeFileSync(path.join(dir, "README.md"), "prose\n", "utf8");
      writeFileSync(
        path.join(dir, "scripts", "state-claims", "allowlist.json"),
        JSON.stringify({ entries: [] }),
        "utf8",
      );
      git(["init", "-q"]);
      git(["add", "-A"]);
      run(run2, dir, git);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}

cliCase("usage errors fail closed through the real CLI", (run) => {
  for (const args of [["--root"], ["--root", "--check"], ["--root", ""], ["--bogus"]]) {
    const result = run(args);
    equal(result.status, 1, `exit for ${JSON.stringify(args)}`);
    assert(
      `${result.stdout}${result.stderr}`.includes("E-GATE"),
      `E-GATE for ${JSON.stringify(args)}: ${result.stdout}${result.stderr}`,
    );
  }
});

cliCase("conflicting mode flags are a usage error", (run, dir) => {
  for (const args of [
    ["--check", "--report"],
    ["--report", "--check"],
  ]) {
    const result = run([...args, "--root", dir]);
    equal(result.status, 1, `exit for ${JSON.stringify(args)}`);
    assert(
      `${result.stdout}${result.stderr}`.includes("E-GATE"),
      `E-GATE for ${JSON.stringify(args)}`,
    );
  }
});

cliCase("--report exits 0 while --check fails on the same tree", (run, dir, git) => {
  writeFileSync(path.join(dir, "README.md"), `${CLAIM}\n`, "utf8");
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
});

cliCase("a null allowlist is a GateError, not a TypeError", (run, dir) => {
  writeFileSync(path.join(dir, "scripts", "state-claims", "allowlist.json"), "null\n", "utf8");
  const nul = run(["--root", dir, "--check"]);
  equal(nul.status, 1, "null allowlist exit");
  assert(
    `${nul.stdout}${nul.stderr}`.includes("E-GATE") &&
      !`${nul.stdout}${nul.stderr}`.includes("TypeError"),
    "null allowlist is a GateError, not a TypeError",
  );
});

if (failures > 0) {
  console.log(`state-claims self-test: FAIL (${failures})`);
  process.exit(1);
}
console.log("state-claims self-test: PASS");
