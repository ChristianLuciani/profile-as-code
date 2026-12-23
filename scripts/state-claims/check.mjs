#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";
/**
 * state-claims — a doc may CITE state, never assert it (issue #534, rule 10).
 *
 * `docs/ROADMAP.md` declared itself "verified, not declared" while its "Estado
 * real" column repeated tracker state; five fresh passes of one PR each found
 * the same class of defect (#532). The rule is stated in THIS repo (AGENTS.md
 * rule 10) and enforced here — nothing pointed at a document a reader cannot
 * open (rule 9; PR #559 review F1 removed the citation of an upstream section
 * that does not exist in this repo).
 *
 * What the gate refuses is narrow on purpose: a line that ASSERTS state and
 * carries no legal form on itself or on the line immediately above it. The
 * three legal forms, defined in AGENTS.md rule 10:
 *
 *   1. an `<!-- evidence: <type> as_of=<sha> kind=record|current -->` anchor
 *      (the staleness is then COMPUTABLE — scripts/evidence-gate does it);
 *   2. membership in a `<!-- gen:<key> --> … <!-- /gen -->` block (generated,
 *      so the number is re-derived by a script, never typed);
 *   3. provenance on the line: the claim names where a reader can check it —
 *      an issue/PR reference, a path the commit carries (a tracked file, or a
 *      directory holding tracked files — checked against the tracked set,
 *      pass 3 F1), or a command on the line — a backticked invocation whose
 *      name is in the CLOSED declared vocabulary of eleven commands (grep,
 *      ls, gh, npm, node, pnpm, curl, git, python3, jq, pasco) with at least
 *      one argument character (pass 5, F2; the closed list is declared here,
 *      in the regex comment and in AGENTS.md rule 10 — pass 17, F2; widening
 *      it is a decision, not a default, because an open any-word regex would
 *      admit prose spans and clear claims silently). Declared limit (pass 6, F7):
 *      provenance is LINE-scoped, not claim-scoped — a backticked command
 *      with arguments anywhere on the line clears that line's claims, so the
 *      command is not proven to have produced the reading; the lexical gate
 *      cannot verify more than that.
 *
 * Modes (the staging #534 declares, because a gate born red pushes people to
 * delete the figure instead of fixing it):
 *   --report  findings are WARN and the exit is 0. Default — except unclosed
 *             blocks and a malformed allowlist, which fail closed in BOTH
 *             modes (pass 4, F8).
 *   --check   findings are errors, exit 1. For the three live surfaces
 *             (README, ROADMAP, USER-GUIDE — #535 cleaned them; TUTORIAL is
 *             reported-class with a declared allowlist entry, pass 8 F1) and
 *             for any repro of a new claim. An allowlist entry can NEVER
 *             match a gated surface: census refuses it with E-GATE before
 *             suppressing anything — a gated surface is suppressed by
 *             nothing, and a surface that needs an entry leaves the gated
 *             class first (pass 8, F1).
 *
 * The scanned corpus, declared and not silent (PR #559 review F9): tracked
 * `README.md`, `AGENTS.md` and `docs/**`. The per-package READMEs under
 * `packages/` are OUT of scope — declared here, not implied; widening it is a
 * decision.
 *
 * The exclusions are BY CLASS, never implicit (rule 8/9), and the classes are
 * exactly the two the contract names: `CHANGELOG.md` and `docs/research/**`.
 * `docs/build/**` is NOT a class — the contract assigns the dated build-session
 * records to the per-FILE instrument ("one FILE at a time so a new file cannot
 * inherit an old exemption", docs/ci-cd.md §CI), which here is an allowlist
 * entry with reason + removalTrigger (PR #559 review, contract alignment with
 * the doc-claims gate). Those files scan clean today, so no entry is needed;
 * an entry that suppresses no FINDING is W-ALLOWLIST-UNUSED — the rot is
 * visible on every run, never silent (PR #559 review F3 made the code match the
 * declared invariant; pass 3 F4: the warn does not fail the exit, so the
 * invariant is visibility, not impossibility).
 *
 * Declared limits, not hidden:
 *   - the lexical class is Spanish (the corpus's status prose is Spanish) plus
 *     the ✅/⚠️/🚧 emoji and the command-reading form: a claim phrased in
 *     English without an enforced emoji passes. Declared blind spots (pass 10,
 *     F2 — the old "the emoji the docs actually use" was false): ⏳/✗/❌ are
 *     NOT enforced, and status stems outside the four STATUS_WORD stems
 *     (e.g. «deferida», «no empezado») are NOT enforced either — measured at
 *     `652719d`: ⏳ at docs/ROADMAP.md:20, ✗ at :15,16,20,21,23,24, and every
 *     live row clears legally by its own citations today, so the gap is a
 *     future-row risk, not a live miss. Widening the vocabulary is a
 *     decision, not a default (pass 3 F2 removed the two English patterns
 *     that contradicted this declaration and flagged legitimate dated
 *     citations). Pass 11, F4: this list is MIRRORED in AGENTS.md rule 10 —
 *     the two surfaces agree today and a mechanical drift guard between them
 *     is an open declared trade-off (the PR body carries it). Pass 16, F4:
 *     the same open trade-off covers the GATED-SURFACES list — CHECK_SURFACES
 *     is mirrored in this header's prose and in the ci.yml step comment (plus
 *     the PR body table); the copies agree today and a drift guard between
 *     prose copies is not mechanical, so the mirror is declared, not guarded;
 *   - the emoji heuristic cannot yet tell a STATUS table from a COMPARISON
 *     table (a "✅ Native" feature cell reads like a status row) — the
 *     TOML-SUPPORT.md findings are comparison cells, and refining the
 *     heuristic is a follow-up decision, not ten citation edits (PR #559
 *     review F10);
 *   - the emoji class is ✅/⚠️/🚧 only: ❌ is deliberately absent for now
 *     (adding it would flood the comparison cells — the same follow-up), which
 *     splits tables like docs/ci-cd.md's protection settings into flagged ✅
 *     rows and invisible ❌ rows. Declared asymmetry, pending that decision
 *     (PR #559 review pass 2 F4);
 *   - fenced code blocks are skipped as examples, never claims — declared
 *     design; a fenced "expect X.Y.Z" a reader copies is invisible to this
 *     gate (the doc-claims gate scans fences for version claims; the two
 *     gates divide the labor deliberately).
 *   - container composition after pass 14 (F1–F3): a `gen:` block or fence
 *     opened inside a quote now ends with its quote, and list-item exits are
 *     seen inside quotes — but a TOP-LEVEL `gen:` block still runs until its
 *     close (mirroring a top-level fence, where a `>` line is literal
 *     content), and the list stack is shared across quote containers (a
 *     top-level fence indented into a quoted item's column can close early;
 *     measured at `a613ae5`: zero quoted list lines, zero quoted `gen:`
 *     markers, zero quoted pipe-led emoji lines in the corpus, so zero live
 *     occurrences of either residual). The structural home for the whole
 *     class is #602.
 *   - container composition after pass 15 (F1–F3): the list-item exit indent
 *     is measured on the fence's OWN container view (raw for a top-level
 *     fence, quote-stripped for a quoted one), so a `>`-led line indented
 *     inside the item is literal content of a top-level fence — pass 6 F1's
 *     rule composed with pass 6 F2's item exit; a `gen:` region's CLOSE
 *     marker registers while the region is open even inside a fence that
 *     opened within it (OPEN still requires fence===null — a doc can SHOW an
 *     opening marker inside a fenced example), so no fence composition
 *     extends a region silently past its close; and blockquoteCites pools
 *     citations from the main loop's per-line disposition marks — ONE home
 *     for fence state, the old local re-derivation walk (which lacked the
 *     container exits) is gone. Measured at `87c036d`: zero quoted list
 *     lines, zero `>`-led lines inside the 18 indented fences, zero fences
 *     inside the 4 `gen:` blocks — zero live occurrences of the fixed
 *     compositions. The structural home for the whole class remains #602.
 *   - provenance token forms, named precisely (pass 15, F4): a backticked
 *     path token or a Markdown inline-link target (`[text](path)` — image
 *     embeds `![alt](src)` are not citations), either carrying a fragment
 *     (`path#anchor`; membership is checked on the path part), both checked
 *     against the tracked set. Reference-style links and bare URLs are not
 *     seen — widening is a decision. The `--report` output at `87c036d` is
 *     byte-identical to the pass-9 baseline, so no live claim line carries
 *     one of these forms today.
 *   - the either-join wrap policy (pass 3, F8) is bounded to SINGLE-backtick
 *     spans (pass 15, F5, declared bound): a citation wrapped across lines
 *     inside a double-backtick span (even tick parity) does not join and is
 *     refused — 0 live occurrences; widening the parity-based join guards of
 *     passes 10/11/12 is a decision, not a default.
 *   - block boundaries after pass 16 (F1–F3): a wrap join never touches a
 *     TABLE ROW on either side (GFM parses rows separately — a code span
 *     cannot cross them, and the joined string would fabricate a token that
 *     exists in no render); the blockquoteCites paragraph walk stops at
 *     quoted table rows and quoted list-item markers (each row / each item is
 *     its own block), with the declared lexical residual that a marker-less
 *     continuation pools with its item without indent analysis; and gen:
 *     content lines carry a "gen" disposition mark, so the citation pool
 *     reads prose marks only — completing the pass-15 one-home unification.
 *     Measured at `819a953`: 2 odd-tick lines containing `|` (docs/SPEC.md
 *     prose JSON spans, no status word or emoji on them), 1 quoted table
 *     (docs/USER-GUIDE.md on-ramps, no status words in its rows or adjacent
 *     paragraphs), zero quoted list lines, zero quoted gen: markers — zero
 *     live occurrences; the `--report` output is byte-identical to the
 *     pass-9 baseline. The down/above join-guard stacks remain mirrored
 *     copies — unifying them behind one shared boundary predicate is a
 *     declared open compression (a direction parameter would damp two
 *     domains with different evidence available), not a default.
 *   - the line above is read LITERALLY (pass 16, F5, declared class-2
 *     resolution): real provenance on the line or the one above it counts
 *     across container edges, per rule 10's text; the pass-11 F3 boundary
 *     guards scope to the wrap JOINS, which would otherwise fabricate a
 *     token that exists in no render — the base case fabricates nothing.
 *     Bounding the base case to the same block is a decision, not a default
 *     (0 live impact either way: the only quoted status line in the corpus
 *     clears by its own line).
 *   - gen: region close tests see the region's OWN container view (pass 17,
 *     F1): the quote-stripped line for a quoted region, the raw line for a
 *     top-level one — mirroring the pass-6 F1 seen-line rule for top-level
 *     fences, so a `>`-led close-shaped line is literal content and does not
 *     close a top-level region (which then runs to its real close or fails
 *     closed as unclosed at EOF). Both close-test sites (the top-of-loop
 *     check and structureLine's marker branch) use the same view.
 *   - the command provenance vocabulary is CLOSED and declared (pass 17, F2):
 *     eleven names — grep, ls, gh, npm, node, pnpm, curl, git, python3, jq,
 *     pasco — each needing at least one argument character. Named here, in
 *     the regex comment and in AGENTS.md rule 10; an open any-word regex
 *     would admit prose spans and clear claims silently, so widening is a
 *     decision. Bare subcommand forms (`build --view`, `audit --json`) are
 *     not admitted as command provenance; the live rows that cite them clear
 *     via co-occurring legal forms (measured at `7369cf8`: ROADMAP.md:21,
 *     README.md:156).
 *   - a false positive costs one edit — add the citation the line was missing —
 *     which is the behaviour the rule wants anyway;
 *   - the gate reads text, never truth: it cannot tell a cited claim from a
 *     cited FALSE claim. #532's structural half (the roadmap generating its
 *     column) is what closes that, not this.
 *
 * Fail-closed, both block kinds (PR #559 review F5): an unclosed `gen:` block
 * OR an unclosed code fence at EOF throws — either would silence every claim
 * after it. A fence opens only per CommonMark (up to 3 spaces, and a backtick
 * fence's info string carries no backtick), so an inline span like
 * "```inline``` ejemplo" opens no phantom fence.
 *
 * Usage:  node scripts/state-claims/check.mjs [--check|--report] [--root DIR]
 * Exit:   0 no error · 1 a finding in --check, a malformed allowlist, an
 *         unclosed block, or a usage error (E-GATE, fail-closed).
 */
export class GateError extends Error {}

/** By-class exclusions: exactly the two classes AGENTS rule 8/9 names.
 *  `docs/build/**` is per-FILE (allowlist), never by class — see the header. */
const SCOPE_EXCLUDE = ["CHANGELOG.md", "docs/research/"];
/** The live surfaces `--check` gates (#534). Everything else in scope
 *  REPORTS: a gate that fails CI for prose it did not clean pushes people to
 *  delete the figure instead of citing it — the same reason `stale` only
 *  warns upstream. */
// Pass 8, F1: THREE gated surfaces — TUTORIAL left the gated class (it carries
// a declared allowlist entry, and an entry must never point at a gated surface:
// census suppresses before verdict filters by surface, so an entry on a gated
// surface would de-gate it silently). A surface that needs an entry is
// reported-class first, gated never.
const CHECK_SURFACES = ["README.md", "docs/ROADMAP.md", "docs/USER-GUIDE.md"];
const ALLOWLIST_REL = "scripts/state-claims/allowlist.json";

/** The status vocabulary: words that assert state wherever they appear. The
 *  class is the corpus's Spanish status prose plus the command-reading form —
 *  English status words are NOT enforced (rule 10 declares it; pass 3 F2
 *  removed `checked 20\d\d` and `expect X.Y.Z`, which contradicted the
 *  declaration and flagged legitimate dated citations such as docs/ci-cd.md's
 *  "checked 2026-09-19"). */
const STATUS_WORD =
  /\b(mergead[oa]s?|cerrad[oa]s?|abiert[oa]s?|pendientes?|verificado 20\d\d)\b|\bnpm view\b[^\n]*\u2192/i;

/** The status EMOJI asserts state only in a status context — a table row or a
 *  pipe-led line, isClaim's context carve-out (pass 11, F4: the old comment
 *  said "next to a status word", a clause STATUS_WORD's early return makes
 *  unreachable): `\u2705 **\`pasco validate\`**` is a feature bullet, and
 *  treating it as state made the gate fail on a product description. A table row
 *  is GFM's, leading pipe optional (pass 3 F7a: body rows without it were
 *  invisible); the warning sign matches with or without the variation selector
 *  (pass 3 F7b: bare \u26a0 did not match). */
const STATUS_EMOJI = /(\u2705|\u26a0\ufe0f?|\ud83d\udea7)/;

function isClaim(raw, inTable) {
  if (STATUS_WORD.test(raw)) return true;
  if (!STATUS_EMOJI.test(raw)) return false;
  return inTable || /^\s*\|/.test(raw);
}

const ANCHOR = /<!--\s*evidence:\s*\S+\s+as_of=\S+\s+kind=(record|current)\s*-->/i;

/** Line-level markers only: the house style puts a `gen:` marker alone on its
 *  line, so an inline mention in prose (a doc explaining the marker) is not a
 *  block. Widening this to inline matches made the gate fail on its own
 *  documentation. */
const GEN_OPEN = /^\s*<!--\s*gen:[A-Za-z0-9_.-]+\s*-->\s*$/;
const GEN_CLOSE = /^\s*<!--\s*\/gen\s*-->\s*$/;

/** Provenance: the claim names where a reader can check it. A dated source tag
 *  alone is NOT provenance (pass 4, F1): rule 10's three legal forms are
 *  closed — the tag must ride with an issue, path, command or anchor. */
const PROVENANCE = [
  /\[[^\]]*\]\([^)]*#\d+\)/, // a Markdown link to an issue/PR
  /(^|[\s([*_`>])#\d+\b/, // an issue/PR reference, with or without markup around it
  // A command on the line (`pasco` included — pass 2 F3); line-scoped, not
  // claim-scoped — declared limit, see the header (pass 6, F7).
  // Pass 5, F2: at least one argument character after the name — a bare
  // command word (`ls`) produces no reading and clears nothing.
  // Pass 17, F2: the command vocabulary is a CLOSED declared list (these
  // eleven names), named here, in the header and in AGENTS.md rule 10. An
  // open any-word regex would admit prose spans (a backticked `the command`)
  // and clear claims silently — the harmful direction for this gate — so
  // widening the list is a decision, not a default. Bare subcommand forms the
  // corpus cites (`build --view`, `audit --json`) are NOT admitted as command
  // provenance; those rows clear via co-occurring legal forms.
  /`(grep|ls|gh|npm|node|pnpm|curl|git|python3?|jq|pasco)\b\s+\S[^`]*`/i,
];

/** A backticked path token, extracted and then checked against the TRACKED set
 *  (pass 3 F1, subsuming pass 2 F2's root list): the old regexes accepted ANY
 *  backticked token with an extension (`and/or.md`, `nonexistent.md`) or under
 *  a real root (`docs/GONE.md` — the directory pattern's character class allows
 *  dots) — tokens pointed nowhere a reader can check cleared a claim, so "a
 *  reader can check it" was prose, not mechanism. Membership makes it
 *  mechanical AND machine-independent (the #442 census reasoning: the verdict
 *  is a function of the commit, not of the machine's disk): the token must name
 *  a tracked file, or — carrying a slash — a directory that holds tracked
 *  files. A bare word cites only a root-level tracked file (`README.md`).
 *  The leading dot is allowed (pass 4, F2): a tracked file under a
 *  dot-directory (`.github/workflows/ci.yml`) is a legal citation; membership
 *  still rejects `..` and every untracked token. Pass 15, F4: the char class
 *  admits `#` so a backticked path may carry a fragment
 *  (`docs/ROADMAP.md#estado` names the same tracked file) — membership is
 *  checked on the path part, and rule 10 declares "a path the commit
 *  carries" without restricting the token form. */
const PATH_TOKEN = /`([A-Za-z0-9_.][A-Za-z0-9_.\/#-]*)`/g;

/** A Markdown inline-link target (`[text](path)`), membership-checked like a
 *  backticked token (pass 15, F4): the inline link is Markdown's most
 *  idiomatic pointer and rule 10 names no token form. Images are excluded
 *  (the lookbehind refuses `![alt](src)` — an embed is not a citation), and
 *  reference-style definitions (`[text]: path`) never match the `](` shape. */
const MD_LINK_TOKEN = /(?<!!)\[[^\]]*\]\(([A-Za-z0-9_.][A-Za-z0-9_.\/-]*(?:#[A-Za-z0-9_.-]*)?)\)/g;

function pathProvenance(token, tracked) {
  // Pass 15, F4: a fragment rides along — membership is checked on the path
  // part, so `docs/ROADMAP.md#estado` cites the tracked file it names.
  const pathPart = token.split("#")[0];
  const normalized = pathPart.replace(/\/+$/, "");
  if (tracked.has(pathPart) || tracked.has(normalized)) return true;
  if (!pathPart.includes("/")) return false; // a bare word cites only a root-level tracked file
  const prefix = normalized + "/";
  for (const file of tracked) if (file.startsWith(prefix)) return true;
  return false;
}

function hasProvenance(line, tracked) {
  if (PROVENANCE.some((pattern) => pattern.test(line))) return true;
  for (const match of line.matchAll(PATH_TOKEN)) {
    if (pathProvenance(match[1], tracked)) return true;
  }
  for (const match of line.matchAll(MD_LINK_TOKEN)) {
    if (pathProvenance(match[1], tracked)) return true;
  }
  return false;
}

/** A `>` paragraph is one textual unit: a citation anywhere in it covers its
 *  lines, the way a sentence carries its own footnote — PARAGRAPH scope, not
 *  block scope (pass 9, F3): the walk stops at an empty `>` line, which
 *  CommonMark renders as the boundary between two `<p>` elements, so a
 *  citation in quoted paragraph A must not clear a bare claim in quoted
 *  paragraph B. The old walk crossed empty `>` lines and pooled the whole
 *  contiguous block. */
function blockquoteCites(lines, index, tracked, disposition, tableRow) {
  const quoteContent = (line) => line.replace(/^(\s*>\s?)+/, "").trim();
  // Pass 16, F2: a quoted TABLE ROW or a quoted LIST-ITEM MARKER opens its own
  // block per GFM/CommonMark — the paragraph walk stops there, like the empty
  // `>` line (pass 9, F3), so a citation inside a quoted table or a quoted
  // list item cannot clear a bare claim in the adjacent quoted paragraph
  // (reviewer probes P2a/P2b). Declared residual: the walk is lexical — no
  // indent analysis — so a marker-less continuation pools with its item
  // whatever its indent (measured at `819a953`: zero quoted list lines in the
  // corpus, so zero live occurrences).
  const startsBlock = (j) =>
    tableRow[j] === true || LIST_MARKER.test(lines[j].replace(/^(\s*>\s?)+/, ""));
  let start = index;
  while (start > 0 && /^\s*>/.test(lines[start - 1]) && quoteContent(lines[start - 1]) !== "") {
    if (startsBlock(start)) break; // this line opens its own block — never look back past it
    if (tableRow[start - 1]) break; // a table row is its own block — never crossed
    start -= 1;
    if (startsBlock(start)) break; // our own block's opener (a list marker) is included, then stop
  }
  let end = index;
  while (
    end + 1 < lines.length &&
    /^\s*>/.test(lines[end + 1]) &&
    quoteContent(lines[end + 1]) !== ""
  ) {
    if (startsBlock(end + 1)) break; // the next line opens a new block
    end += 1;
  }
  // Pass 5, F3: citations inside a fenced example within the quote do not
  // clear the paragraph — the pool is built from prose lines only.
  // Pass 15, F2: the pool reads the main loop's per-line DISPOSITION marks —
  // ONE home for fence state. The old local walk re-derived fences without
  // the container exits (quote exit, list-item exit) and without the pass-6
  // F1 seen-line rule, so on a close-shaped container-exit line the two
  // models diverged: a citation inside a fence entered the pool as prose and
  // cleared a bare claim (silent false negative), and a legal citation on an
  // item-exit line was excluded from the pool (false positive). The marks
  // also carry the pass-12 F3 semantics for free — a fence that opened in an
  // earlier paragraph marks this paragraph's lines as fence content, so the
  // carried state needs no local look-back walk. Citation POOLING still
  // stops at the paragraph boundary (pass 9, F3); the marks are global but
  // only lines start..end are pooled.
  const pool = [];
  for (let i = start; i <= end; i++) {
    if (disposition[i] === "prose") pool.push(lines[i]);
  }
  const block = pool.join("\n");
  return ANCHOR.test(block) || hasProvenance(block, tracked);
}

/**
 * Fence tracking (PR #559 review F5). A fenced code block is an example, never
 * a claim — but the tracking must not silence what it cannot see:
 *   - an opening fence is up to 3 spaces + ```/~~~ whose info string carries
 *     no backtick (CommonMark: a backtick-fence info string cannot contain
 *     one). The old `/^\s*(```|~~~)/` opened a PHANTOM fence on an inline span
 *     ("```inline``` ejemplo") and skipped everything after it;
 *   - an unclosed fence at EOF is reported in `unclosed` and FAILS CLOSED in
 *     `verdict`, the same reason an unclosed `gen:` block does.
 */
function fenceOpen(line) {
  const match = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
  if (match === null) return null;
  if (match[1][0] === "`" && match[2].includes("`")) return null; // inline span, not a fence
  // Pass 4, F4: the opening run's length is tracked — CommonMark requires the
  // close to be at least as long, so a 4-backtick fence is not closed by an
  // inner 3-backtick example line.
  return { char: match[1][0], len: match[1].length };
}

function fenceClose(line, fence) {
  const match = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(line);
  return match !== null && match[1][0] === fence.char && match[1].length >= fence.len;
}

/** Leading-space count of a line (pass 6, F2 — tabs are not indentation in
 *  this declared subset). */
function indentOf(line) {
  return line.length - line.replace(/^ +/, "").length;
}

/** A list-item marker line (pass 6, F2): `-`/`*`/`+` or `1.`/`1)` plus the
 *  following spaces; the match length IS the item's content column in this
 *  declared subset (CommonMark allows 1–4 spaces after the marker). */
const LIST_MARKER = /^(\s*)(?:[-*+]|[0-9]{1,9}[.)])(\s+)/;

/** A fence-shaped line (pass 7, F2): opening or closing — either way a block
 *  boundary an inline span cannot cross. */
const FENCE_SHAPED = /^ {0,3}(`{3,}|~{3,})/;

/** A GFM table delimiter row — ONE home (pass 4, F9): the table pre-pass and
 *  the header-row skip share this literal, so a future edit cannot diverge
 *  them silently. Pass 8, F2: one or more dashes per cell (`-+`), mirroring
 *  marked 18.4.1 — the ground truth this PR's own pins cite — which accepts
 *  `:?-+:?`; the old `-{3,}` refused short delimiters, so such a table never
 *  opened and its pipe-less body rows escaped the emoji class silently
 *  (measured at `86a2c28`: zero short-delimiter rows in the corpus). */
const DELIM = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

/** Cell count of a table line (pass 7, F1) — declared subset: unescaped
 *  pipes only; a leading/trailing pipe does not open or close a cell. */
function countCells(line) {
  const stripped = line.replace(/\\\|/g, "");
  const pipes = (stripped.match(/\|/g) ?? []).length;
  const lead = /^\s*\|/.test(stripped) ? 1 : 0;
  const trail = /\|\s*$/.test(stripped) ? 1 : 0;
  return pipes - lead - trail + 1;
}

/**
 * Walk one surface and return its findings plus its `gen:` block bookkeeping.
 * @param {string} file repo-relative path
 * @param {string} source file text
 * @param {Set<string>} tracked repo-relative paths the commit carries — a path
 *   citation counts only when it names a tracked file or a directory holding
 *   tracked files (pass 3 F1)
 */
export function scanSurface(file, source, tracked) {
  const lines = source.split(/\r?\n/);
  // GFM table rows (pass 3 F7a): a table opens when a pipe-carrying line is
  // followed by a delimiter row and continues while lines carry pipes; the
  // leading pipe is optional in GFM, so body rows without it are rows too.
  // Pass 7, F1: GFM also requires "The header row must match the delimiter
  // row in the number of cells. If not, a table will not be recognized" —
  // with unequal cells the header line is PROSE for the reader, so the
  // pre-pass must not mark it headerRow and skip its status words (the old
  // code opened a table on shape alone — a silent false negative). Cell
  // counting is a declared subset: unescaped pipes only, code spans not
  // modeled (measured at `e05e5a4`: zero malformed tables in the corpus).
  // Pass 9, F2: the pre-pass sees CONTAINERS — `>` markers are stripped
  // before the pipe/delimiter/cell tests (the old raw-line pass never opened
  // a table inside a blockquote: its body rows stayed invisible and its
  // header was scanned as prose). A table continues only inside the container
  // it opened in (quoted lines continue a quoted table, top-level lines a
  // top-level one) — declared subset, same shape as the fence tracking.
  const tableRow = new Array(lines.length).fill(false);
  const headerRow = new Array(lines.length).fill(false);
  let inTable = false;
  let tableInQuote = false;
  for (let i = 0; i < lines.length; i++) {
    const stripped = lines[i].replace(/^(\s*>\s?)+/, "");
    const quoted = stripped !== lines[i];
    const hasPipe = stripped.includes("|");
    if (!inTable) {
      const nextRaw = i + 1 < lines.length ? lines[i + 1] : "";
      const next = nextRaw.replace(/^(\s*>\s?)+/, "");
      const nextQuoted = next !== nextRaw;
      if (
        hasPipe &&
        next.includes("|") &&
        DELIM.test(next) &&
        countCells(stripped) === countCells(next) &&
        // Pass 11, F1: the OPENING condition now mirrors the continuation one
        // — the delimiter must share the header's container (a blockquote
        // interrupts the paragraph: a quoted delimiter never opens a
        // top-level table, nor vice versa) and neither line may be indented
        // 4+ (indented code cannot interrupt a paragraph, so it is never a
        // table header or delimiter). The old shape-only opening marked such
        // a header line headerRow and skipped its status words — a silent
        // false negative (0 live occurrences measured at `65f8f65`).
        nextQuoted === quoted &&
        indentOf(next) < 4 &&
        indentOf(stripped) < 4
      ) {
        inTable = true;
        tableInQuote = quoted;
        tableRow[i] = true;
        headerRow[i] = true; // the row that opens the table IS the GFM header
      }
    } else if (hasPipe && quoted === tableInQuote) {
      tableRow[i] = true;
    } else {
      inTable = false;
    }
  }
  const findings = [];
  const unclosed = [];
  // Pass 15, F2: per-line disposition marks — the ONE home for "is this line
  // fence content". The machine below records each line's disposition as it
  // processes it ("prose" by default, "fenceOpen"/"fenceContent"/"fenceClose"
  // otherwise), and blockquoteCites pools prose lines from these marks once
  // the loop ends and every mark exists — the paragraph-scope check looks
  // FORWARD past the claim line, so it cannot run mid-loop against a
  // re-derived state. Claim lines are collected in `candidates` (line order)
  // and resolved after the loop for the same reason.
  const disposition = new Array(lines.length).fill("prose");
  const candidates = [];
  let fence = null;
  let fenceOpenAt = null;
  let fenceInQuote = false;
  let fenceListCol = null; // pass 6, F2: content column of the list item holding the open fence
  let lastFenceLine = -1; // pass 7, F2: last line that was fence content or a close — never prose
  // Pass 6, F2: the open list items' content columns, outermost first. Only
  // structure lines reach the stack — fence content is literal and the
  // tracking above continues past it, so an example that looks like a marker
  // ("- not a list") cannot corrupt it.
  const listStack = [];
  const updateListStack = (line) => {
    if (line.trim() === "") return; // a blank line continues its container
    const indent = indentOf(line);
    while (listStack.length > 0 && listStack[listStack.length - 1] > indent) listStack.pop();
    const marker = line.match(LIST_MARKER);
    if (marker !== null) listStack.push(marker[0].length);
  };
  let genOpenAt = null;
  let inGen = false;
  // Pass 14, F1: whether the open `gen:` block was opened inside a quote —
  // the container-exit twin of `fenceInQuote` (pass 4, F5).
  let genInQuote = false;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    // Pass 4, F5: the `>` marker is stripped for fence detection (see the
    // fence tracking below); computed here too because the wrap joins must
    // not cross a fence boundary (pass 5, F4).
    const quoteStripped = raw.replace(/^(\s*>\s?)+/, "");
    const inQuote = quoteStripped !== raw;
    // Pass 15, F3: a gen: region's CLOSE marker is a line-level token — it
    // registers while the region is open EVEN INSIDE a fence that opened
    // within the region. The old fence===null gate let such a fence swallow
    // the close marker (structureLine is not called on fence-content lines),
    // and inGen then silenced every later prose claim until a second
    // top-level close — with no unclosed entry, a silent false negative
    // against the header's fail-closed invariant. GEN_OPEN still requires
    // fence === null (inside structureLine): a doc can SHOW an opening
    // marker inside a fenced example without opening a region.
    // Pass 17, F1: the close test sees the region's OWN container view — the
    // quote-stripped line for a QUOTED region (pass 12, F4), the RAW line for
    // a TOP-LEVEL one, mirroring the pass-6 F1 seen-line rule for top-level
    // fences and the header's declared top-level mirror: a `>`-led line is
    // literal content and does not close a top-level region. The old
    // unconditional quoteStripped test let a `> <!-- /gen -->` line close a
    // TOP-LEVEL region — generated content after it was scanned as prose
    // (false positives) and a region whose only close-shaped line was quoted
    // passed without the fail-closed E-GATE (silent bypass).
    if (genOpenAt !== null && GEN_CLOSE.test(genInQuote ? quoteStripped : raw)) {
      genOpenAt = null;
      genInQuote = false;
      inGen = false;
    }
    // A markdown inline span may wrap: an unbalanced backtick count means the
    // citation continues below, so the logical line is the joined pair.
    // CommonMark renders the line ending inside a code span as a SPACE, but a
    // reader copying the raw source sees the contiguous token — provenance is
    // accepted when EITHER join resolves it (pass 3 F8: the no-space join alone
    // turned a wrapped command `pasco`/`doctor` into "pascodoctor", which the
    // command pattern's \b refused — a false positive on a legal citation;
    // pass 2 F7: the space join alone would break a path whose closing
    // backtick wraps to the next line). Pass 5, F4: the join never crosses a
    // block boundary — if the next line opens a fence, the inline span dies
    // there per CommonMark and no join may complete a token with the fence's
    // backticks.
    const ticks = (raw.match(/`/g) ?? []).length;
    const nextStripped = i + 1 < lines.length ? lines[i + 1].replace(/^(\s*>\s?)+/, "") : "";
    const nextTicks = i + 1 < lines.length ? (lines[i + 1].match(/`/g) ?? []).length : 0;
    // Pass 10, F1: the join tests the SPAN THAT CROSSES THE BOUNDARY, not the
    // whole joined string. Per CommonMark run-pairing the claim line's LAST
    // backtick run pairs up with the next line's FIRST run — a citation
    // between the next line's later runs lives entirely BELOW and must not
    // clear the claim (rule 10 allows the line itself or the one above;
    // parity of counts alone does not imply the citation is inside the
    // crossing span — pass 8, F4 guarded only the never-closing case).
    // Also refused: a next line that opens an indented code block (4+
    // spaces) — a block boundary the fenceOpen-only guard never saw.
    const lastTick = raw.lastIndexOf("`");
    const firstTickNext = i + 1 < lines.length ? lines[i + 1].indexOf("`") : -1;
    // Pass 11, F3: no join across a container edge. A next line that opens a
    // blockquote the current line is not in, or a list the current line does
    // not carry, is a block boundary (CommonMark: the container interrupts
    // the paragraph) — and the marker text (`> `, `- `) falling inside the
    // joined string matched a command that exists in no render: phantom
    // provenance clearing the claim. Quote-status changes refuse in BOTH
    // directions. Pass 12, F1: the in-quote wrap behavior is declared PER
    // TOKEN CLASS in rule 10 — a wrapped path or issue-ref token breaks (the
    // markers stay attached) and does not clear, while a wrapped command
    // reading survives the line ending (CommonMark renders it as a space)
    // and clears — so refusing the join at a quote-status change is consistent
    // with the path/issue-ref classes and conservative for the command class.
    // The above-join carries the mirrored guard below.
    const nextRawLine = i + 1 < lines.length ? lines[i + 1] : "";
    const quoteEdge = /^\s*>/.test(nextRawLine) !== /^\s*>/.test(raw);
    // Pass 12, F2: presence on the LOWER line, not marker identity — any list
    // marker on the next line opens a NEW item (sibling or nested), and a new
    // item interrupts the paragraph per CommonMark, so the span cannot cross.
    // The pass-11 guard compared presence on both lines and let a nested item
    // (own marker, deeper indent) cross when the current line was also an
    // item. Declared residual: a marker-LESS continuation at a deeper indent
    // (the list stack is not wired into the join).
    const listEdge = LIST_MARKER.test(nextRawLine);
    const crossingNoSpace =
      lastTick >= 0 && firstTickNext >= 0
        ? raw.slice(lastTick) + lines[i + 1].slice(0, firstTickNext + 1)
        : "";
    const crossingSpace =
      lastTick >= 0 && firstTickNext >= 0
        ? `${raw.slice(lastTick)} ${lines[i + 1].slice(0, firstTickNext + 1)}`
        : "";
    const logical =
      ticks % 2 === 1 &&
      // Pass 11, F2: the join is gated on the EDGE runs, not full-line
      // parity — per CommonMark run-pairing the claim line's unpaired last
      // run pairs with the next line's FIRST run whatever the next line's
      // total parity, so a legal wrap whose continuation line also carries a
      // balanced span (even total) was refused: a false positive on a
      // citation rule 10 declares legal (the "costs one edit" mitigation did
      // not apply — the citation was already present). The crossing-span
      // construction still stops at the next line's FIRST run, so a citation
      // living entirely below (pass 10, F1) does not clear, and 0 backticks
      // below (pass 8, F4) still refuses via firstTickNext < 0.
      nextTicks >= 1 &&
      i + 1 < lines.length &&
      // Pass 16, F1: a wrap join never touches a TABLE ROW — GFM parses each
      // row separately, so a code span cannot cross rows (or the table edge);
      // the joined string would fabricate a token that exists in no render and
      // clear a bare claim (reviewer probes P1a/P1b). The mirrored above-join
      // carries the same guard below.
      !tableRow[i] &&
      !tableRow[i + 1] &&
      fenceOpen(nextStripped) === null &&
      indentOf(nextStripped) < 4 &&
      !quoteEdge &&
      !listEdge
        ? [raw, crossingNoSpace, crossingSpace]
        : [raw];

    // Pass 9, F1: a container-exit line is a STRUCTURE line again — it must
    // re-enter the same processing a fresh prose line gets (list stack,
    // `gen:` markers, fence opening). The old fall-through skipped the
    // fenceOpen check, so a fence opening exactly ON the exit line was never
    // detected and the gate's fence state inverted vs CommonMark (bare claims
    // after it passed silently, or real fence content was scanned as prose
    // with a phantom unclosed); the `gen:` check ran before the state update,
    // so a marker on the exit line was missed too. ONE home for the
    // processing — returns true when the line opened a fence (caller
    // continues), false when it is prose.
    const structureLine = () => {
      // Pass 14, F1: a `gen:` block opened inside a quote ends when the quote
      // ends — the container-exit the fence tracking has had since pass 4 F5
      // and the gen bookkeeping did not, so a quoted `gen:` open silenced
      // top-level claims until any later close in any container (reviewer
      // probe, final review F1). Placed here so every re-entry path (prose
      // line, fence container-exit, list-item exit) sees it.
      if (genInQuote && !inQuote) {
        genOpenAt = null;
        genInQuote = false;
        inGen = false;
      }
      // Pass 14, F2: the stack sees the CONTAINER-STRIPPED line like every
      // other container mechanic — the old raw-line call never matched a
      // quoted list marker (LIST_MARKER is anchored at line start and a
      // quoted line starts with `>`), so a fence inside a quoted item never
      // recorded its item's column and the item exit was invisible.
      updateListStack(quoteStripped);
      // `gen:` markers are counted outside fences only for OPENING (a doc can
      // SHOW an opening marker inside a fenced example); a region's CLOSE
      // marker registers while the region is open even inside a fence — see
      // the pass-15 F3 check at the top of the loop.
      // Pass 12, F4: the marker is tested on the CONTAINER-STRIPPED line, like
      // the fence tracking — a quoted `gen:` marker registers its block (and a
      // quoted unclosed one fails closed) instead of its content being scanned
      // as prose. List-item markers are a declared residual (the strip sees
      // quote markers only, same as fenceOpen's input here).
      if (fence === null && GEN_OPEN.test(quoteStripped)) {
        if (genOpenAt !== null) unclosed.push({ file, line: genOpenAt, kind: "gen" });
        genOpenAt = i + 1;
        genInQuote = inQuote; // pass 14, F1
      } else if (fence === null && GEN_CLOSE.test(genInQuote ? quoteStripped : raw)) {
        // Pass 17, F1: same container view as the top-of-loop close check —
        // raw for a top-level region (a `>`-led close-shaped line is literal
        // content and does not close it), quote-stripped for a quoted region.
        genOpenAt = null;
        genInQuote = false; // pass 14, F1
      }
      inGen = genOpenAt !== null;
      if (fence === null) {
        const opened = fenceOpen(quoteStripped);
        if (opened !== null) {
          fence = opened;
          fenceOpenAt = i + 1;
          fenceInQuote = inQuote;
          // the innermost open item whose content column the opening line
          // reaches — null for a top-level fence (pass 6, F2)
          const openedIndent = indentOf(quoteStripped);
          fenceListCol = null;
          for (const col of listStack) if (col <= openedIndent) fenceListCol = col;
          disposition[i] = "fenceOpen"; // pass 15, F2
          return true;
        }
      }
      return false;
    };

    // Pass 4, F5 + pass 6, F1/F2: fence tracking sees its CONTAINERS — a
    // fence closes only as its own container sees the line, and it ends when
    // its container ends (CommonMark: a fence cannot continue outside the
    // block that holds it).
    //   - a `>` line is literal content of a TOP-LEVEL fence (a blockquote
    //     cannot close it), so close detection runs on the raw line for a
    //     top-level fence and on the quote-stripped line for a quoted one
    //     (pass 6, F1: the old code stripped the marker unconditionally,
    //     closed a top-level fence early, and the real close then opened a
    //     phantom fence that swallowed every later claim silently);
    //   - a quoted fence ends when the quote ends (pass 4, F5);
    //   - a fence opened inside a LIST ITEM ends when the item ends: a
    //     non-blank line below the item's content column exits the container
    //     (pass 6, F2: the old code kept the fence open over the prose that
    //     follows the item — claims swallowed silently plus a phantom
    //     `unclosed` at EOF that E-GATEs a legal document).
    // Declared residual (pass 6, F2 corollary): the opening rule keeps its
    // ABSOLUTE 0–3-space indent, so a fence indented ≥4 inside a list item
    // (legal per CommonMark, relative to the item) never opens here and its
    // example content is scanned as prose — measured at `cada4a1`: zero such
    // lines in the corpus (all 36 indented fence lines sit at indent 2–3).
    // List markers whose content is itself a fence (`- ```sh`) are not
    // opened either — same declared subset. Both are tracked in the
    // structural issue the body declares (Escalated: class:1).
    if (fence === null) {
      if (structureLine()) continue;
    } else if (fenceInQuote && !inQuote) {
      fence = null;
      fenceOpenAt = null;
      fenceInQuote = false;
      fenceListCol = null;
      // fall through: this line is prose again — re-enter structure
      // processing first (pass 9, F1), then the claim processing below
      if (structureLine()) continue;
    } else if (
      fenceListCol !== null &&
      raw.trim() !== "" &&
      // Pass 15, F1: the exit indent is measured on the FENCE'S OWN
      // CONTAINER VIEW — quote-stripped for a quoted fence, raw for a
      // top-level one (mirroring the pass-6 F1 seen-line rule). The old
      // unconditional quoteStripped measurement read 0 on a `>`-led line
      // indented inside the item, so a TOP-LEVEL fence in a list item closed
      // early on a line that is its literal content (CommonMark: the line
      // continues the item and the `>` is literal inside the fence) — a false
      // finding on the content, the real close re-opening a phantom fence
      // that swallowed the following prose, and a phantom unclosed E-GATE.
      indentOf(fenceInQuote ? quoteStripped : raw) < fenceListCol
    ) {
      // list-container exit (pass 6, F2): the item — and the fence with it —
      // ends here; this line is prose again
      fence = null;
      fenceOpenAt = null;
      fenceInQuote = false;
      fenceListCol = null;
      if (structureLine()) continue;
    } else {
      const seen = fenceInQuote ? quoteStripped : raw; // pass 6, F1
      // Pass 7, F2: this line is fence content or a close — never prose — so
      // the wrap joins below must not reach across it (an inline span dies at
      // a block boundary per CommonMark).
      lastFenceLine = i;
      if (fenceClose(seen, fence)) {
        disposition[i] = "fenceClose"; // pass 15, F2
        fence = null;
        fenceOpenAt = null;
        fenceInQuote = false;
        fenceListCol = null;
      } else {
        disposition[i] = "fenceContent"; // pass 15, F2
      }
      continue;
    }

    if (inGen) {
      // Pass 16, F3: generated content is NOT prose — mark it so the
      // blockquoteCites pool (which reads prose marks only, pass 15 F2)
      // cannot pool a citation that lives inside a gen: block. Generated:
      // re-derived by a script, never typed.
      disposition[i] = "gen";
      continue;
    }
    // A table header names the columns, not a state — but ONLY a real header:
    // the current line must be a table row and the next a FULL separator row
    // that carries pipes (a bare `---` divider is not a GFM delimiter —
    // PR #559 review pass 2 F1: the pass-1 fix anchored the separator but left
    // the current-line condition as "any pipe", so a status table's last body
    // row stayed invisible whenever a divider followed the table).
    // Pass 5, F1: the header decision lives in ONE place — the pre-pass marks
    // the row that opens each table as the GFM header. A body row above a
    // mid-table delimiter-looking line is a body row per GFM, and its claim
    // is seen (the old separatorBelow re-derived the predicate more broadly
    // in the loop and hid it — the two copies had already diverged once).
    if (headerRow[i]) continue;
    // Pass 14, F3: the claim test sees the CONTAINER-STRIPPED line like every
    // other mechanic (gen markers pass 12 F4, fences, the table pre-pass) —
    // the old raw-line pipe-led test made a quoted pipe-led emoji line
    // (`> | M7 | ✅ | done |`) invisible although rule 10 declares the emoji
    // enforced on "a pipe-led line" and the render of that line IS pipe-led.
    if (!isClaim(quoteStripped, tableRow[i])) continue;
    if (logical.some((line) => ANCHOR.test(line) || hasProvenance(line, tracked))) continue;
    // The line above, joined the same way when its citation wraps into this
    // one (PR #559 review F7 — the join was asymmetric and a citation wrapped
    // BELOW the claim word was a false positive).
    const aboveRaw = i > 0 ? lines[i - 1] : "";
    const aboveTicks = (aboveRaw.match(/`/g) ?? []).length;
    // Pass 11, F3 (mirrored): the same container-edge guard as the down-join
    // — a quote-status change between the two lines, or this line opening a
    // list item, is a block boundary, and the full joined string would
    // otherwise read a citation across it. Pass 12, F2 (mirrored): presence
    // on the lower line — this line carrying a marker means it opens a new
    // item, so the line above is a different block.
    const aboveQuoteEdge = /^\s*>/.test(aboveRaw) !== /^\s*>/.test(raw);
    const aboveListEdge = LIST_MARKER.test(raw);
    // Pass 5, F4: the above-join also stops at a block boundary — if this line
    // opens a fence, its backticks open a block, not an inline span.
    const above =
      aboveTicks % 2 === 1 &&
      // Pass 11, F2: edge-run gating, mirrored — the line above's unpaired
      // last run pairs with THIS line's first run whatever this line's total
      // parity, so an even-tick claim line no longer refuses a legal wrap.
      ticks >= 1 &&
      i > 0 &&
      // Pass 16, F1 (mirrored): the above-join never touches a table row
      // either — same fabrication risk across the row boundary (probe P1c).
      !tableRow[i] &&
      !tableRow[i - 1] &&
      fenceOpen(quoteStripped) === null &&
      !aboveQuoteEdge &&
      !aboveListEdge &&
      // Pass 7, F2: the join only crosses between two PROSE lines — the above
      // line must not be fence-shaped (a close line's three backticks have an
      // odd count and would complete a phantom token; pass 5, F4 guarded the
      // opening boundary only) and must not have been fence content (a
      // container-exit line is prose, but the line above it was literal
      // content, not a citation).
      !FENCE_SHAPED.test(aboveRaw.replace(/^(\s*>\s?)+/, "")) &&
      i - 1 > lastFenceLine
        ? [`${aboveRaw}${raw}`, `${aboveRaw} ${raw}`]
        : [aboveRaw];
    if (above.some((line) => ANCHOR.test(line) || hasProvenance(line, tracked))) continue;
    // Pass 15, F2: the claim line is collected, not resolved — the
    // paragraph-scope check (blockquoteCites) pools lines FORWARD past this
    // one, so it runs after the loop, when every disposition mark exists.
    candidates.push(i);
  }

  // Pass 15, F2: resolve the collected claim lines in line order. Quoted
  // lines get the paragraph-scope check against the machine's own marks (one
  // home for fence state); the rest are findings directly.
  for (const i of candidates) {
    if (/^\s*>/.test(lines[i]) && blockquoteCites(lines, i, tracked, disposition, tableRow))
      continue;
    findings.push({ file, line: i + 1, text: lines[i].trim().slice(0, 160) });
  }

  if (genOpenAt !== null) unclosed.push({ file, line: genOpenAt, kind: "gen" });
  if (fence !== null) unclosed.push({ file, line: fenceOpenAt, kind: "fence" });
  return { findings, unclosed };
}

function git(root, args) {
  // Bounded like the gates above (pass 4, F6): an overflow or a hang fails as
  // an E-GATE, never as a raw ENOBUFS stack trace — spawnSync reports the
  // cause in result.error with status null.
  const result = spawnSync("git", args, {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    timeout: 30_000,
  });
  if (result.error !== undefined) {
    throw new GateError(`git ${args.join(" ")} failed as itself: ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new GateError(`git ${args.join(" ")} failed: ${(result.stderr || "").trim()}`);
  }
  return result.stdout;
}

/** Every path the commit carries — the tracked set file citations are checked
 *  against (pass 3 F1). Pass 7, F3: `git ls-files` reads the INDEX, not HEAD —
 *  in CI the checkout is clean so index == HEAD and the set is a function of
 *  the commit; in a dirty worktree, staged-but-uncommitted files count as
 *  tracked (declared limit — the gate is a CI instrument, not a local one). */
export function trackedFiles(root) {
  return new Set(git(root, ["ls-files", "-z"]).split("\0").filter(Boolean));
}

/** The scanned corpus, declared by class: tracked Markdown in the state surfaces. */
export function collectSurfaces(root) {
  // -z (pass 4, F3): without it git C-quotes non-ASCII paths (core.quotePath
  // default) and the quoted form fails the scope filter — a tracked Markdown
  // with a non-ASCII name would fall silently out of the declared corpus.
  const tracked = git(root, ["ls-files", "-z", "--", "*.md"]).split("\0").filter(Boolean);
  const inScope = tracked.filter(
    (file) =>
      (file === "README.md" || file === "AGENTS.md" || file.startsWith("docs/")) &&
      !SCOPE_EXCLUDE.some((excluded) => file === excluded || file.startsWith(excluded)),
  );
  return inScope.sort().map((file) => ({
    file,
    source: readFileSync(path.join(root, file), "utf8"),
  }));
}

function globToRegExp(glob) {
  // Real glob semantics (pass 4, F7): `*` stays inside one path segment, `**`
  // crosses directories, `?` is exactly one non-slash character, and every
  // regex special is escaped — the old map leaked regex meaning (`?` went
  // unescaped and `*` crossed `/`).
  const escaped = glob.replace(/[.+^${}()|[\]\\]|\*\*|\*|\?/g, (token) => {
    if (token === "**") return ".*";
    if (token === "*") return "[^/]*";
    if (token === "?") return "[^/]";
    return `\\${token}`;
  });
  return new RegExp(`^${escaped}$`);
}

export function loadAllowlist(root) {
  const file = path.join(root, ALLOWLIST_REL);
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new GateError(`${ALLOWLIST_REL} is unreadable or not JSON (${error.code ?? "parse"})`);
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new GateError(`${ALLOWLIST_REL}: must be a JSON object with an "entries" array`);
  }
  const entries = parsed.entries;
  if (!Array.isArray(entries)) throw new GateError(`${ALLOWLIST_REL}: "entries" must be an array`);
  for (const entry of entries) {
    // Pass 6, F3: a null (or non-object) entry INSIDE "entries" is the same
    // defect class as the null allowlist (pass 1, F6) — refuse it as an
    // E-GATE before any property access, never as a raw TypeError.
    if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
      throw new GateError(
        `${ALLOWLIST_REL}: every entry must be an object with path/reason/removalTrigger`,
      );
    }
    if (typeof entry.path !== "string" || entry.path === "") {
      throw new GateError(`${ALLOWLIST_REL}: every entry needs a "path"`);
    }
    if (typeof entry.reason !== "string" || entry.reason.trim() === "") {
      throw new GateError(`${ALLOWLIST_REL}: ${entry.path} needs a "reason"`);
    }
    if (typeof entry.removalTrigger !== "string" || entry.removalTrigger.trim() === "") {
      throw new GateError(`${ALLOWLIST_REL}: ${entry.path} needs a "removalTrigger"`);
    }
  }
  return entries.map((entry) => ({ ...entry, matcher: globToRegExp(entry.path) }));
}

/** The gate's model: every finding, minus what the allowlist declares. */
export function census(surfaces, entries, tracked) {
  // Pass 8, F1: an allowlist entry must NEVER match a gated surface — census
  // suppresses before verdict filters by surface, so an entry pointing at a
  // gated surface (or a `**` glob over all of them) would de-gate it with
  // --check exiting 0. Gated surfaces are suppressed by nothing; a surface
  // that needs an entry leaves CHECK_SURFACES (reported class) first.
  for (const entry of entries) {
    for (const gated of CHECK_SURFACES) {
      if (entry.matcher.test(gated)) {
        throw new GateError(
          `${ALLOWLIST_REL}: entry ${JSON.stringify(entry.path)} matches gated surface ${JSON.stringify(gated)} — a gated surface cannot be suppressed; move the surface out of CHECK_SURFACES (reported class) or drop the entry`,
        );
      }
    }
  }
  const findings = [];
  const unclosed = [];
  for (const { file, source } of surfaces) {
    const result = scanSurface(file, source, tracked);
    // Pass 14, F4: EVERY matching entry counts the suppression — the old
    // entries.find credited only the first, so a second entry matching the
    // same file reported W-ALLOWLIST-UNUSED ("suppresses no finding") while
    // it did match a file with real findings — a false rot signal.
    const allowed = entries.filter((entry) => entry.matcher.test(file));
    if (allowed.length === 0) {
      findings.push(...result.findings);
    } else {
      for (const entry of allowed) {
        entry.suppressed = (entry.suppressed ?? 0) + result.findings.length;
      }
    }
    unclosed.push(...result.unclosed);
  }
  // An entry is USED only when it suppressed at least one FINDING (PR #559
  // review F3): the old "path matches any scanned surface" let an entry added
  // for a CLEAN file silence future claims there forever, silently — the
  // anti-rot invariant the allowlist declares was unenforced. Path-deletion
  // rot is the degenerate case (suppressed stays 0).
  const unused = entries.filter((entry) => (entry.suppressed ?? 0) === 0);
  return { findings, unclosed, unused };
}

export function verdict(model, { check }) {
  if (model.unclosed.length > 0) {
    const detail = model.unclosed
      .map((entry) => `  ${entry.file}:${entry.line} (${entry.kind ?? "gen"} block)`)
      .join("\n");
    throw new GateError(
      `unclosed block(s) — an unclosed block silences every claim after it (fail-closed):\n${detail}`,
    );
  }
  const gated = check ? model.findings.filter((entry) => CHECK_SURFACES.includes(entry.file)) : [];
  if (gated.length > 0) {
    const detail = gated.map((entry) => `  ${entry.file}:${entry.line} → ${entry.text}`).join("\n");
    throw new GateError(
      `${gated.length} state claim(s) with no legal form (anchor, gen: block, or provenance) in the gated surface(s):\n${detail}`,
    );
  }
}

function parseArgs(argv) {
  let check = false;
  let modeSeen = null;
  let root = fileURLToPath(new URL("../../", import.meta.url));
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--check" || arg === "--report") {
      // Pass 7, F4: the usage declares [--check|--report] — an xor. Both
      // flags together are a usage error, not "last wins": a gating
      // invocation silently degraded to report mode would gate nothing.
      if (modeSeen !== null && modeSeen !== arg) {
        throw new GateError(
          `conflicting mode flags ${JSON.stringify(modeSeen)} and ${JSON.stringify(arg)} (usage: check.mjs [--check|--report] [--root DIR])`,
        );
      }
      modeSeen = arg;
      check = arg === "--check";
      continue;
    }
    if (arg === "--root") {
      const value = argv[index + 1];
      // PR #559 review F6: a missing value must not silently resolve to cwd,
      // and the next flag must not be consumed as the value.
      // Pass 10, F3: the empty string is a missing value too —
      // path.resolve("") is process.cwd(), so `--root ""` (an unset shell
      // variable) would scan the cwd silently, the exact residual of the
      // pass 6, F6 invariant ("a missing value must not silently resolve
      // to cwd").
      if (value === undefined || value === "" || value.startsWith("--")) {
        throw new GateError(
          "--root needs a value (usage: check.mjs [--check|--report] [--root DIR])",
        );
      }
      root = path.resolve(value);
      index += 1;
      continue;
    }
    throw new GateError(
      `unknown argument ${JSON.stringify(arg)} (usage: check.mjs [--check|--report] [--root DIR])`,
    );
  }
  return { check, root };
}

async function main() {
  try {
    const { check, root } = parseArgs(process.argv.slice(2));
    const tracked = trackedFiles(root);
    const surfaces = collectSurfaces(root);
    const entries = loadAllowlist(root);
    const model = census(surfaces, entries, tracked);
    // Print the whole model before judging it (PR #559 review pass 2 F6): the
    // old output hid suppressed findings in every mode and hid non-gated
    // findings in --check (CI) — the debt was declared in prose but invisible
    // on the gate's own output surface.
    for (const entry of model.unused) {
      console.log(
        `W-ALLOWLIST-UNUSED: ${entry.path} — suppresses no finding; remove the entry (${entry.removalTrigger})`,
      );
    }
    for (const entry of entries) {
      if ((entry.suppressed ?? 0) > 0) {
        console.log(
          `W-ALLOWLIST-SUPPRESSED: ${entry.path} — ${entry.suppressed} finding(s) suppressed by declaration; removal trigger: ${entry.removalTrigger}`,
        );
      }
    }
    for (const finding of model.findings) {
      const gated = check && CHECK_SURFACES.includes(finding.file);
      console.log(
        `${gated ? "E-STATE-CLAIM" : "W-STATE-CLAIM"}: ${finding.file}:${finding.line} → ${finding.text}`,
      );
    }
    verdict(model, { check });

    const mode = check ? "check" : "report";
    const inLive = model.findings.filter((entry) => CHECK_SURFACES.includes(entry.file)).length;
    const reported = model.findings.length - inLive;
    // Pass 3 F5: in report mode nothing is GATED — verdict only throws in
    // --check — so the label must not say "gated" (two readers parsed it
    // differently and acted differently).
    const liveNote = check
      ? `${inLive} gated finding(s) in the ${CHECK_SURFACES.length} live surface(s)`
      : `${inLive} finding(s) in the ${CHECK_SURFACES.length} live surface(s) (report mode: WARN only, nothing gated)`;
    console.log(
      `state-claims: ${mode} — ${liveNote}, ${reported} reported elsewhere, ${surfaces.length} surface(s) scanned, ${entries.length} allowlist entr(y/ies)`,
    );
  } catch (error) {
    if (error instanceof GateError) {
      console.log(`E-GATE: ${error.message}`);
      console.log("state-claims: FAIL");
      process.exit(1);
    }
    throw error;
  }
}

function isMain() {
  const entry = process.argv[1];
  if (!entry) return false;
  let resolved = entry;
  try {
    resolved = realpathSync(entry);
  } catch {
    // unresolvable path — compare as-is rather than fail closed on a probe
  }
  return import.meta.url === pathToFileURL(resolved).href;
}

if (isMain()) {
  await main();
}
