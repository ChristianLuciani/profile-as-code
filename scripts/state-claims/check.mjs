#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { marked } from "marked";
/**
 * state-claims — a doc may CITE state, never assert it (issue #534, rule 10;
 * the block-structure home is issue #602).
 *
 * `docs/ROADMAP.md` declared itself "verified, not declared" while its "Estado
 * real" column repeated tracker state; five fresh passes of one PR each found
 * the same class of defect (#532). The rule is stated in THIS repo (AGENTS.md
 * rule 10) and enforced here.
 *
 * What the gate refuses is narrow on purpose: a line that ASSERTS state and
 * carries no legal form on itself or on the line immediately above it. The
 * three legal forms, defined in AGENTS.md rule 10:
 *
 *   1. an `<!-- evidence: <type> as_of=<sha> kind=record|current -->` anchor
 *      (the staleness is then COMPUTABLE — scripts/evidence-gate does it);
 *   2. membership in a `<!-- gen:<key> --> … <!-- /gen -->` block (generated,
 *      so the figure is re-derived by a script, never typed; markers are
 *      recognized at column 0, alone on their line — declared subset);
 *   3. provenance on the line: the claim names where a reader can check it —
 *      an issue/PR reference, a path the commit carries (a tracked file, or a
 *      directory holding tracked files — checked against the tracked set), or
 *      a command on the line — a backticked invocation whose name is in the
 *      CLOSED declared vocabulary of eleven commands (grep, ls, gh, npm, node,
 *      pnpm, curl, git, python3, jq, pasco) with at least one argument
 *      character. Widening the list is a decision, not a default: an open
 *      any-word regex would admit prose spans and clear claims silently.
 *
 * Block structure is NOT hand-rolled (#602): `marked` (a real CommonMark
 * parser, already a devDependency) lexes the document and the gate classifies
 * its block tokens — fenced/indented code and HTML blocks are not prose (an
 * example or markup, never a claim), a table's header and delimiter rows name
 * columns (not claims) while its BODY rows are scanned, and every other block
 * (paragraph, heading, list item, blockquote content) is scanned line by line.
 * The token→line mapping is mechanical (raw slices and marked's own content
 * views) and FAILS CLOSED: any divergence from the invariants below is an
 * E-GATE, never a silent mis-scan. This gate therefore runs AFTER
 * `pnpm install` — declared in ci.yml.
 *
 * Citations are SINGLE-LINE (rule 10's literal text: "the line or the one
 * above it"). There are no wrap-joins between lines and no paragraph citation
 * pooling: a citation wrapped across a line pair does not clear, and the
 * mitigation is one edit — put the citation on the claim's line. The line
 * above is read literally — across container edges and table rows alike —
 * with two exceptions that clear nothing: a code line (example text) and
 * comment spans (invisible text). Provenance is read on the VISIBLE text of
 * the line or the one above; the evidence: anchor is the exception by design
 * — a comment form, read on the raw line.
 *
 * Modes (the staging #534 declares, because a gate born red pushes people to
 * delete the figure instead of fixing it):
 *   --report  findings are WARN and the exit is 0. Default — except unclosed
 *             blocks, a malformed allowlist and parser divergence, which fail
 *             closed in BOTH modes.
 *   --check   findings are errors, exit 1, on the three live surfaces
 *             (README, ROADMAP, USER-GUIDE). Everything else in scope
 *             REPORTS. An allowlist entry can NEVER match a gated surface:
 *             census refuses it with E-GATE before suppressing anything.
 *
 * The scanned corpus, declared and not silent: tracked `README.md`,
 * `AGENTS.md` and `docs/**`. The per-package READMEs under `packages/` are OUT
 * of scope — declared here, not implied; widening it is a decision. The
 * exclusions are BY CLASS, exactly the two rule 8/9 names: `CHANGELOG.md` and
 * `docs/research/**`. Anything else is per-FILE via the allowlist (reason +
 * removalTrigger); an entry that suppresses no FINDING is W-ALLOWLIST-UNUSED —
 * the rot is visible on every run, never silent.
 *
 * Declared limits, not hidden:
 *   - the lexical class is Spanish (the corpus's status prose) plus the
 *     ✅/⚠️/🚧 emoji and the command-reading form (`npm view … →`). English
 *     status words are NOT enforced; ⏳/✗/❌ are NOT enforced; status stems
 *     outside the declared ones (e.g. «deferida») are NOT enforced. Widening
 *     the vocabulary is a decision, not a default.
 *   - the emoji asserts state only in a status context — a table body row or
 *     a pipe-led line (leading container markers — quote `>` and list markers —
 *     tolerated); a feature bullet like `- ✅ **`pasco validate`**` is a
 *     product description, not a claim.
 *     Declared blind spot: the heuristic cannot tell a STATUS table from a
 *     feature-COMPARISON or settings table, so a comparison cell's ✅ reads as
 *     a claim — and a pipe-led line inside a list item reads the same way
 *     (`- | ✅ | feature |` is flagged although it may describe a feature).
 *     Those findings stay WARN on reported-class surfaces (a false
 *     positive costs one edit; refining the heuristic is a follow-up
 *     decision, not a batch of citation edits).
 *   - HTML comment spans are invisible in the render and are stripped before
 *     scanning (same-line spans and multi-line comment interiors): neither
 *     their claims nor their citations count. Every other line — including
 *     html-block lines (`<div>` interiors, trailing prose after a comment
 *     close) — IS scanned as prose, because the render shows it. Which spans
 *     are legal and which fail closed is declared in the fail-closed rule
 *     below. Declared residuals: an inline span crossing a non-blank block
 *     boundary, container-marked blank lines (`>`, `-`) not seen as blank,
 *     and raw-text element interiors (script/style) — 0 live occurrences.
 *   - the match is LEXICAL on the raw line: markup inside a word
 *     (`cer**rado**`), extra whitespace (`verificado  2026`), or zero-width
 *     characters evade the vocabulary — declared; the lexicon is a tripwire
 *     for the corpus's own prose, not a proof against determined evasion
 *     (the gate reads text, never truth).
 *   - provenance token forms are the declared ones: a backticked path, a
 *     plain inline-link target `[text](path)`. Link titles
 *     (`[t](path "title")`), angle destinations (`[t](<path>)`) and
 *     reference-style links are NOT seen — declared; widening is a decision
 *     (a false positive costs one edit — add the citation in a seen form).
 *   - fenced code blocks are examples, never claims — declared design; a
 *     fenced "expect X.Y.Z" a reader copies is invisible to this gate (the
 *     doc-claims gate scans fences for version claims; the two gates divide
 *     the labor deliberately).
 *   - provenance is LINE-scoped, not claim-scoped — a legal form anywhere on
 *     the line clears that line's claims; the lexical gate cannot verify more.
 *   - the gate reads text, never truth: it cannot tell a cited claim from a
 *     cited FALSE claim. #532's structural half (the roadmap generating its
 *     column) is what closes that, not this.
 *   - a false positive costs one edit — add the citation the line was
 *     missing — which is the behaviour the rule wants anyway.
 *
 * Fail-closed, three block kinds: an unclosed `gen:` block, an unclosed code
 * fence, or an unclosed HTML comment throws — each would silence every claim
 * after it. The checks are mechanical, not semantic: a fence is reported when
 * its raw carries no closing fence line AND its block reaches the last
 * non-blank line (a fence
 * that ends at its container's exit with content following is legal CommonMark
 * and is not reported; one whose container ends at the document tail — only
 * blank lines after — IS reported, because the gate cannot distinguish it
 * from a typo'd top-level fence and fail-closed prefers the loud direction);
 * an HTML comment is reported when its block opened with `<!--`, carries no
 * `-->`, and reaches the last non-blank line — container-nested blocks are
 * checked on their own view, so a quoted or list-item comment at the document
 * tail is reported too; an inline span (opened mid-line) is reported when it
 * crosses a blank or code line or reaches EOF open — CommonMark renders that
 * opener as literal, VISIBLE text, so the gate refuses instead of hiding the
 * tail. Declared residual: the other HTML block openers
 * (a <div>-kind block, CDATA `<![CDATA[`, processing instructions `<?`,
 * declarations `<!A`) running to EOF are parser-legal — each ends at EOF per
 * CommonMark when its closer never comes — and are NOT reported; naming every
 * opener kind would re-model HTML block semantics the parser already owns.
 *
 * Usage:  node scripts/state-claims/check.mjs [--check|--report] [--root DIR]
 * Exit:   0 no error · 1 a finding in --check, a malformed allowlist, an
 *         unclosed block, parser divergence, or a usage error (E-GATE).
 */
export class GateError extends Error {}

/** By-class exclusions: exactly the two classes AGENTS rule 8/9 names. */
const SCOPE_EXCLUDE = ["CHANGELOG.md", "docs/research/"];
/** The live surfaces `--check` gates (#534). Everything else in scope
 *  REPORTS: a gate that fails CI for prose it did not clean pushes people to
 *  delete the figure instead of citing it. */
const CHECK_SURFACES = ["README.md", "docs/ROADMAP.md", "docs/USER-GUIDE.md"];
const ALLOWLIST_REL = "scripts/state-claims/allowlist.json";

/** The status vocabulary: words that assert state wherever they appear. The
 *  class is the corpus's Spanish status prose plus the command-reading form —
 *  English status words are NOT enforced (rule 10 declares it). Declared
 *  divergence from issue #534's literal list, which also named `checked 20XX`
 *  and `expect X.Y.Z`: those forms were removed after they flagged legitimate
 *  dated citations (docs/ci-cd.md's "checked 2026-09-19"); the ratified
 *  vocabulary is this closed list — widening is a decision for the operator,
 *  not a default (the issue-surface reconciliation is escalated in PR #606's
 *  body). */
const STATUS_WORD =
  /\b(mergead[oa]s?|cerrad[oa]s?|abiert[oa]s?|pendientes?|verificado 20\d\d)\b|\bnpm view\b[^\n]*→/i;

/** The status EMOJI asserts state only in a status context — a table body row
 *  or a pipe-led line (isClaim's context carve-out): `✅ **`pasco validate`**`
 *  is a feature bullet, and treating it as state made the gate fail on a
 *  product description. The warning sign matches with or without the variation
 *  selector. */
const STATUS_EMOJI = /(✅|⚠️?|🚧)/;

function isClaim(line, disposition) {
  if (STATUS_WORD.test(line)) return true;
  if (!STATUS_EMOJI.test(line)) return false;
  // Status context: a table body row, or a pipe-led line after leading
  // container markers (quote `>` and list markers tolerated — declared).
  return disposition === "table-row" || /^\s*(?:>\s*|[-*+]\s+|\d{1,9}[.)]\s+)*\|/.test(line);
}

const ANCHOR = /<!--\s*evidence:\s*\S+\s+as_of=\S+\s+kind=(record|current)\s*-->/i;

/** Line-level markers only, at COLUMN 0: the house style puts a `gen:` marker
 *  alone on its line at the left margin, so an inline mention in prose (a doc
 *  explaining the marker), a quoted marker (`>` prefix) or an indented one
 *  (inside a list item) is not a block — declared subset, no container
 *  reasoning. A column-0 marker that also closes an enclosing HTML comment
 *  still opens a region: the gen: trust model is honor-system by design (a
 *  typed pair suppresses claims too). Widening this made the gate fail on its
 *  own documentation. */
const GEN_OPEN = /^<!--\s*gen:[A-Za-z0-9_.-]+\s*-->\s*$/;
const GEN_CLOSE = /^<!--\s*\/gen\s*-->\s*$/;

/** Provenance: the claim names where a reader can check it. A dated source tag
 *  alone is NOT provenance — rule 10's three legal forms are closed; the tag
 *  must ride with an issue, path, command or anchor citation. */
const PROVENANCE = [
  /\[[^\]]*\]\([^)]*#\d+\)/, // a Markdown link to an issue/PR
  /(^|[\s([*_`>])#\d+\b/, // an issue/PR reference, with or without markup around it
  // A command on the line (`pasco` included); line-scoped, not claim-scoped —
  // declared limit, see the header. At least one argument character after the
  // name — a bare command word (`ls`) produces no reading and clears nothing.
  // The vocabulary is a CLOSED declared list (these eleven names), named here,
  // in the header and in AGENTS.md rule 10; widening it is a decision.
  /`(grep|ls|gh|npm|node|pnpm|curl|git|python3|jq|pasco)\b\s+\S[^`]*`/i,
];

/** A backticked path token, extracted and then checked against the TRACKED set:
 *  membership in the commit's tracked set is the mechanical form of "a reader
 *  can check it" — and machine-independent (the verdict is a function of the
 *  commit, not of the machine's disk). The token must name a tracked file, or —
 *  carrying a slash — a directory that holds tracked files. A bare word cites
 *  only a root-level tracked file (`README.md`). A fragment rides along
 *  (`docs/ROADMAP.md#estado` names the same tracked file); membership is
 *  checked on the path part. */
const PATH_TOKEN = /`([A-Za-z0-9_.][A-Za-z0-9_./#-]*)`/g;

/** A Markdown inline-link target (`[text](path)`), membership-checked like a
 *  backticked token. Images are excluded (the lookbehind refuses `![alt](src)`
 *  — an embed is not a citation). */
const MD_LINK_TOKEN = /(?<!!)\[[^\]]*\]\(([A-Za-z0-9_.][A-Za-z0-9_./-]*(?:#[A-Za-z0-9_.-]*)?)\)/g;

function pathProvenance(token, tracked) {
  const pathPart = token.split("#")[0];
  const normalized = pathPart.replace(/\/+$/, "");
  if (tracked.has(pathPart) || tracked.has(normalized)) return true;
  if (!pathPart.includes("/")) return false; // a bare word cites only a root-level tracked file
  const prefix = `${normalized}/`;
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

/* --------------------------------------------------------------------------
 * Block classification: marked lexes; the gate maps tokens to source lines.
 *
 * The mapping invariants (each one FAIL-CLOSED — a divergence is an E-GATE,
 * never a silent mis-scan):
 *   1. Top-level token raws tile the source exactly, as character slices.
 *   2. A blockquote's children tile its `text` (marked's marker-stripped
 *      content view) exactly; text line k is raw line k (start-aligned), and
 *      any raw lines past the text's end are blank or quote-marker-only.
 *   3. A list's item raws tile the list raw exactly (a trailing newline may
 *      remain uncovered); an item's children tile the item's `text` under the
 *      same start-aligned rule as (2).
 * Line structure survives the content views (markers are stripped per line,
 * never whole lines except trailing blanks), so a child's line in the view is
 * its line in the source.
 * ------------------------------------------------------------------------ */

const lineCount = (raw) => (raw === "" ? 0 : raw.split("\n").length - (raw.endsWith("\n") ? 1 : 0));

/** The real lines of a source: a trailing newline terminates the last line, it
 *  does not open a phantom one. Shared by classify and scanSurface. */
function splitLines(source) {
  if (source === "") return [];
  const lines = source.split("\n");
  if (source.endsWith("\n")) lines.pop();
  return lines;
}

/** Lines of `raw` past `covered` that the content view did not carry: legal
 *  only when each is blank once quote markers are stripped (a trailing `>`
 *  line, a trailing blank). */
function uncoveredAreBlank(raw, covered) {
  const lines = raw.split("\n");
  if (raw.endsWith("\n")) lines.pop();
  return lines.slice(covered).every((line) => /^\s*(>\s*)*$/.test(line));
}

/**
 * Classify every source line: "code" | "html" | "table-head" | "table-row" |
 * "prose". Returns { disposition, unclosed } — unclosed fences that run to the
 * end of the document (a fence ending at its container's exit is legal).
 * Throws GateError on any mapping divergence (fail-closed, #602).
 *
 * Line ownership: a token owns the lines whose FIRST character it contains —
 * a token's trailing newline terminates a line the token does not own, so
 * tokens never fight over a line. View line k of a container's content view
 * is the container raw's line k (start-aligned; only trailing blank or
 * marker-only lines may drop off the end).
 */
export function classify(source, file = "<source>") {
  const lines = splitLines(source);
  const disposition = new Array(lines.length).fill(null);
  const unclosed = [];
  const lastNonBlank = lines.reduce((acc, line, i) => (line.trim() === "" ? acc : i), -1);

  const mark = (firstLine, lastLine, kind, file) => {
    for (let i = firstLine; i <= lastLine && i < lines.length; i += 1) {
      if (i < 0) continue;
      if (disposition[i] !== null) {
        throw new GateError(`parser divergence in ${file}: line ${i + 1} classified twice`);
      }
      disposition[i] = kind;
    }
  };

  /** Fill a container's still-unclassified lines with "prose". After the
   *  children walk and the uncoveredAreBlank check, the only lines a
   *  container owns but its children did not mark are the verified-blank
   *  trailing lines its content view dropped — inert in the claim scan. */
  const fillGaps = (fromLine, rawText) => {
    const span = lineCount(rawText);
    for (let i = fromLine; i < fromLine + span && i < lines.length; i += 1) {
      if (i >= 0 && disposition[i] === null) disposition[i] = "prose";
    }
  };

  /** Walk tokens whose raws tile `view` exactly. `startLine` is the 0-based
   *  source line of view line 0. Asserts exact tiling of the view. */
  const walk = (tokens, view, startLine, file) => {
    // Offset of each view line's first character (a trailing newline opens no
    // phantom line).
    const lineStarts = [0];
    for (let i = 0; i < view.length; i += 1) {
      if (view[i] === "\n" && i + 1 < view.length) lineStarts.push(i + 1);
    }
    const lineOf = (offset) => {
      let lo = 0;
      let hi = lineStarts.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (lineStarts[mid] <= offset) lo = mid;
        else hi = mid - 1;
      }
      return lo;
    };
    let cursor = 0;
    for (const token of tokens) {
      // A task-list checkbox marker lives OUTSIDE the item's content view (its
      // raw is not a slice of item.text) and owns no line of its own — the
      // item's text token covers its lines.
      if (token.type === "checkbox") continue;
      const raw = token.raw ?? "";
      if (view.slice(cursor, cursor + raw.length) !== raw) {
        throw new GateError(
          `parser divergence in ${file}: ${token.type} raw does not tile its view near line ${startLine + lineOf(cursor) + 1}`,
        );
      }
      const begin = cursor;
      cursor += raw.length;
      // Owned lines: the line starts inside [begin, cursor). A token's trailing
      // newline terminates a line it does not own, so tokens never fight over
      // a line. Raw line 0 is the line holding the raw's first character.
      const owned = lineStarts.filter((start) => start >= begin && start < cursor);
      const first = owned.length > 0 ? startLine + lineOf(owned[0]) : -1;
      const last = owned.length > 0 ? startLine + lineOf(owned[owned.length - 1]) : -1;
      const rawLine0 = startLine + lineOf(begin);
      switch (token.type) {
        case "code": {
          if (first >= 0) mark(first, last, "code", file);
          // Fail-closed: a FENCED block with no closing fence line that runs to
          // the document's last non-blank line is unclosed. A fence that ended
          // at its container's exit ends earlier and is legal CommonMark.
          if (token.codeBlockStyle !== "indented" && first >= 0) {
            const rawLines = raw.split("\n");
            if (raw.endsWith("\n")) rawLines.pop();
            const open = /^ {0,3}(`{3,}|~{3,})/.exec(rawLines[0] ?? "");
            const lastLine = (rawLines[rawLines.length - 1] ?? "").trim();
            const closed =
              open !== null && new RegExp(`^\\${open[1][0]}{${open[1].length},}$`).test(lastLine);
            if (!closed && last >= lastNonBlank) {
              unclosed.push({ file, line: first + 1, kind: "fence" });
            }
          }
          break;
        }
        case "html": {
          if (first >= 0) mark(first, last, "html", file);
          // Fail-closed: an HTML COMMENT opened but never closed runs to EOF
          // per CommonMark (blank lines do not end it) and silences the whole
          // tail — the realistic typo hazard. A <div>-kind block running to
          // EOF is parser-legal (it ends at EOF) and is NOT reported —
          // declared residual, see the header.
          if (first >= 0 && last >= lastNonBlank && /^\s*<!--/.test(raw) && !raw.includes("-->")) {
            unclosed.push({ file, line: first + 1, kind: "html" });
          }
          break;
        }
        case "table": {
          // GFM: raw row 0 is the header, row 1 the delimiter, the rest body rows.
          const span = last - first + 1;
          if (first >= 0) mark(first, first + Math.min(2, span) - 1, "table-head", file);
          if (span > 2) mark(first + 2, last, "table-row", file);
          break;
        }
        case "blockquote": {
          // Children tile the marker-stripped content view; its line k is the
          // raw's line k (start-aligned), so they map from raw line 0's line.
          walk(token.tokens ?? [], token.text ?? "", rawLine0, file);
          if (!uncoveredAreBlank(raw, lineCount(token.text ?? ""))) {
            throw new GateError(
              `parser divergence in ${file}: blockquote at line ${rawLine0 + 1} drops a non-blank line`,
            );
          }
          fillGaps(rawLine0, raw);
          break;
        }
        case "list": {
          let itemCursor = begin;
          for (const item of token.items ?? []) {
            const itemRaw = item.raw ?? "";
            if (view.slice(itemCursor, itemCursor + itemRaw.length) !== itemRaw) {
              throw new GateError(
                `parser divergence in ${file}: list item raw does not tile the list near line ${rawLine0 + 1}`,
              );
            }
            const itemLine = startLine + lineOf(itemCursor);
            itemCursor += itemRaw.length;
            walk(item.tokens ?? [], item.text ?? "", itemLine, file);
            if (!uncoveredAreBlank(itemRaw, lineCount(item.text ?? ""))) {
              throw new GateError(
                `parser divergence in ${file}: list item at line ${itemLine + 1} drops a non-blank line`,
              );
            }
            fillGaps(itemLine, itemRaw);
          }
          if (!uncoveredAreBlank(raw, lineCount(view.slice(begin, itemCursor)))) {
            throw new GateError(
              `parser divergence in ${file}: list at line ${rawLine0 + 1} drops a non-blank line`,
            );
          }
          fillGaps(rawLine0, raw);
          break;
        }
        default:
          // paragraph, heading, text, hr, space, def …: prose, scanned line by line.
          if (first >= 0) mark(first, last, "prose", file);
      }
    }
    if (cursor !== view.length) {
      throw new GateError(
        `parser divergence in ${file}: tokens do not tile the view (consumed ${cursor} of ${view.length})`,
      );
    }
  };

  walk(marked.lexer(source, { gfm: true }), source, 0, file);
  if (disposition.some((d) => d === null)) {
    throw new GateError("parser divergence: not every source line was classified");
  }
  return { disposition, unclosed };
}

/**
 * Index of `token` in `line` at or after `from`, outside backtick code spans
 * (a marker inside code is example text, not a comment delimiter). Lexical
 * parity approximation — declared residual for exotic multi-backtick spans.
 */
function findToken(line, token, from = 0) {
  let inCode = false;
  for (let i = 0; i <= line.length - token.length; i += 1) {
    if (line[i] === "`") inCode = !inCode;
    if (i >= from && !inCode && line.startsWith(token, i)) return i;
  }
  return -1;
}

/**
 * The VISIBLE text of each line: the raw line with HTML comment spans removed,
 * plus the unclosed inline spans the render would show as literal text.
 * A comment is invisible in the render, so neither its claims nor its citations
 * count; the evidence: anchor — a comment form by design — is still read on the
 * raw line. Comment state spans lines; code lines never update it (markers in
 * examples are example text). An INLINE span (opened mid-line) may not cross a
 * blank or code line and may not reach EOF open: CommonMark ends the paragraph
 * there and renders the unclosed opener as literal, VISIBLE text, so the gate
 * refuses (unclosed, kind "html" — E-GATE in both modes) instead of silently
 * hiding the tail. A BLOCK span (opener line disposition "html") follows block
 * semantics — it may cross blank lines, and its EOF case is classify's own
 * unclosed check.
 */
function visibleLines(lines, disposition, file) {
  const visible = new Array(lines.length).fill("");
  const unclosed = [];
  let inComment = false;
  let openAt = -1;
  let openBlock = false;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (inComment && !openBlock && (disposition[i] === "code" || /^\s*$/.test(line))) {
      unclosed.push({ file, line: openAt + 1, kind: "html" });
      inComment = false;
    }
    if (disposition[i] === "code") continue;
    let out = "";
    let pos = 0;
    while (pos < line.length) {
      if (inComment) {
        const close = findToken(line, "-->", pos);
        if (close === -1) break; // comment interior: nothing visible
        pos = close + 3;
        inComment = false;
        continue;
      }
      const open = findToken(line, "<!--", pos);
      if (open === -1) {
        out += line.slice(pos);
        break;
      }
      out += line.slice(pos, open);
      const close = findToken(line, "-->", open + 4);
      if (close === -1) {
        inComment = true;
        openAt = i;
        openBlock = disposition[i] === "html";
        break;
      }
      pos = close + 3;
    }
    visible[i] = out;
  }
  if (inComment && !openBlock) {
    unclosed.push({ file, line: openAt + 1, kind: "html" });
  }
  return { visible, unclosed };
}

/**
 * Walk one surface and return its findings plus its unclosed blocks.
 * @param {string} file repo-relative path
 * @param {string} source file text
 * @param {Set<string>} tracked repo-relative paths the commit carries — a path
 *   citation counts only when it names a tracked file or a directory holding
 *   tracked files
 */
export function scanSurface(file, source, tracked) {
  const normalized = source.replace(/\r\n/g, "\n");
  const lines = splitLines(normalized);
  const { disposition, unclosed } = classify(normalized, file);
  const { visible, unclosed: inlineUnclosed } = visibleLines(lines, disposition, file);
  unclosed.push(...inlineUnclosed);
  const findings = [];
  let genOpenAt = null;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (disposition[i] === "code") continue; // example text: no markers, no claims
    // `gen:` markers are line-level tokens, alone on their line.
    if (GEN_OPEN.test(line)) {
      if (genOpenAt !== null) unclosed.push({ file, line: genOpenAt, kind: "gen" });
      genOpenAt = i + 1;
      continue;
    }
    if (GEN_CLOSE.test(line)) {
      genOpenAt = null;
      continue;
    }
    if (genOpenAt !== null) continue; // generated content: re-derived, not typed
    if (disposition[i] === "table-head") continue;
    // Claims and provenance are read on the VISIBLE text (comment spans
    // stripped): a citation inside a comment is invisible to the reader and
    // clears nothing. The evidence: anchor is the exception by design — it is
    // a comment form, read on the raw line.
    const text = visible[i];
    if (!isClaim(text, disposition[i])) continue;
    // Legal forms: on the line itself, or on the line above read literally —
    // except a code line, which is example text and clears nothing.
    const aboveRaw = i > 0 && disposition[i - 1] !== "code" ? lines[i - 1] : "";
    const aboveVisible = i > 0 && disposition[i - 1] !== "code" ? visible[i - 1] : "";
    if (ANCHOR.test(line) || ANCHOR.test(aboveRaw)) continue;
    if (hasProvenance(text, tracked) || hasProvenance(aboveVisible, tracked)) continue;
    findings.push({ file, line: i + 1, text: text.trim().slice(0, 160) });
  }
  if (genOpenAt !== null) unclosed.push({ file, line: genOpenAt, kind: "gen" });
  return { findings, unclosed };
}

function git(root, args) {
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
 *  against. `git ls-files` reads the INDEX, not HEAD — in CI the checkout is
 *  clean so index == HEAD and the set is a function of the commit; in a dirty
 *  worktree, staged-but-uncommitted files count as tracked (declared limit —
 *  the gate is a CI instrument, not a local one). */
export function trackedFiles(root) {
  return new Set(git(root, ["ls-files", "-z"]).split("\0").filter(Boolean));
}

/** The scanned corpus, declared by class: tracked Markdown in the state surfaces. */
export function collectSurfaces(root) {
  // -z: without it git C-quotes non-ASCII paths (core.quotePath default) and
  // the quoted form fails the scope filter — a tracked Markdown with a
  // non-ASCII name would fall silently out of the declared corpus.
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
  // Real glob semantics: `*` stays inside one path segment, `**` crosses
  // directories, `?` is exactly one non-slash character, every regex special
  // is escaped.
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
  // An allowlist entry must NEVER match a gated surface — census suppresses
  // before verdict filters by surface, so an entry pointing at a gated surface
  // (or a `**` glob over all of them) would de-gate it with --check exiting 0.
  // Gated surfaces are suppressed by nothing; a surface that needs an entry
  // leaves CHECK_SURFACES (reported class) first.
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
    // EVERY matching entry counts the suppression — crediting only the first
    // match reported W-ALLOWLIST-UNUSED for an entry that did match.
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
  // An entry is USED only when it suppressed at least one FINDING: an entry
  // added for a CLEAN file would silence future claims there forever, silently.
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
      // The usage declares [--check|--report] — an xor. Both flags together are
      // a usage error, not "last wins": a gating invocation silently degraded
      // to report mode would gate nothing.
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
      // A missing value must not silently resolve to cwd, the next flag must
      // not be consumed as the value, and the empty string is a missing value
      // too (path.resolve("") is process.cwd()).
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
    // Print the model before judging it: non-gated findings print in full,
    // and suppressed ones print as a per-entry count with their removal
    // trigger (the findings themselves live in the allowlist's declaration).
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
