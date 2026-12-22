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
 *      an issue/PR reference, a repository path, or the command that produced
 *      the reading.
 *
 * Modes (the staging #534 declares, because a gate born red pushes people to
 * delete the figure instead of fixing it):
 *   --report  findings are WARN and the exit is 0. Default.
 *   --check   findings are errors, exit 1. For the four live surfaces (#535
 *             cleaned them) and for any repro of a new claim.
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
 * an entry that suppresses no FINDING is W-ALLOWLIST-UNUSED (the registry
 * cannot rot — PR #559 review F3 made the code match the declared invariant).
 *
 * Declared limits, not hidden:
 *   - the lexical class is Spanish (the corpus's status prose is Spanish) plus
 *     the emoji the docs actually use: a claim phrased in English without an
 *     emoji passes. Widening the vocabulary is a decision, not a default;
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
 * Usage:  node scripts/state-claims/check.mjs [--check] [--root DIR]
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
const CHECK_SURFACES = ["README.md", "docs/ROADMAP.md", "docs/USER-GUIDE.md", "docs/TUTORIAL.md"];
const ALLOWLIST_REL = "scripts/state-claims/allowlist.json";

/** The status vocabulary: words that assert state wherever they appear. */
const STATUS_WORD =
  /\b(mergead[oa]s?|cerrad[oa]s?|abiert[oa]s?|pendientes?|verificado 20\d\d|checked 20\d\d|expect \d+\.\d+\.\d+)\b|\bnpm view\b[^\n]*\u2192/i;

/** The status EMOJI asserts state only in a status context (a table row, or next
 *  to a status word): `\u2705 **\`pasco validate\`**` is a feature bullet, and
 *  treating it as state made the gate fail on a product description. */
const STATUS_EMOJI = /(\u2705|\u26a0\ufe0f|\ud83d\udea7)/;

function isClaim(raw) {
  if (STATUS_WORD.test(raw)) return true;
  if (!STATUS_EMOJI.test(raw)) return false;
  return /^\s*\|/.test(raw);
}

const ANCHOR = /<!--\s*evidence:\s*\S+\s+as_of=\S+\s+kind=(record|current)\s*-->/i;

/** Line-level markers only: the house style puts a `gen:` marker alone on its
 *  line, so an inline mention in prose (a doc explaining the marker) is not a
 *  block. Widening this to inline matches made the gate fail on its own
 *  documentation. */
const GEN_OPEN = /^\s*<!--\s*gen:[A-Za-z0-9_.-]+\s*-->\s*$/;
const GEN_CLOSE = /^\s*<!--\s*\/gen\s*-->\s*$/;

/** Provenance: the claim names where a reader can check it. */
const PROVENANCE = [
  /\[[^\]]*\]\([^)]*#\d+\)/, // a Markdown link to an issue/PR
  /(^|[\s([*_`>])#\d+\b/, // an issue/PR reference, with or without markup around it
  /`[A-Za-z0-9_][A-Za-z0-9_./-]*\.(md|json|ya?ml|toml|ts|mjs|py|tsx|sh)`/i, // a file path
  // A directory path must start at a root this repo actually has — any
  // backticked token with a slash (`foo/bar`, `and/or`) pointed nowhere a
  // reader can check (PR #559 review pass 2 F2).
  /`((docs|scripts|packages|skills|schema|platforms|templates|site|\.github)\/[A-Za-z0-9_.\/-]+)`/,
  /`(grep|ls|gh|npm|node|pnpm|curl|git|python3?|jq|pasco)\b[^`]*`/i, // the command that produced it (`pasco` included — pass 2 F3)
  /\[(OFICIAL|EXPERTO|BENCHMARK|WEB)\][^\n]*20\d\d-\d\d-\d\d/i, // a dated source (rule 3)
];

function hasProvenance(line) {
  return PROVENANCE.some((pattern) => pattern.test(line));
}

/** A `>` paragraph is one textual unit: a citation anywhere in it covers its
 *  lines, the way a sentence carries its own footnote. */
function blockquoteCites(lines, index) {
  let start = index;
  while (start > 0 && /^\s*>/.test(lines[start - 1])) start -= 1;
  let end = index;
  while (end + 1 < lines.length && /^\s*>/.test(lines[end + 1])) end += 1;
  const block = lines.slice(start, end + 1).join("\n");
  return ANCHOR.test(block) || hasProvenance(block);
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
  return match[1][0];
}

function fenceClose(line, char) {
  const match = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(line);
  return match !== null && match[1][0] === char;
}

/**
 * Walk one surface and return its findings plus its `gen:` block bookkeeping.
 * @param {string} file repo-relative path
 * @param {string} source file text
 */
export function scanSurface(file, source) {
  const lines = source.split(/\r?\n/);
  const findings = [];
  const unclosed = [];
  let fence = null;
  let fenceOpenAt = null;
  let genOpenAt = null;
  let inGen = false;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    // A markdown inline span may wrap: an unbalanced backtick count means the
    // citation continues below, so the logical line is the joined pair. The
    // join drops the newline (no space): the span must stay contiguous for the
    // provenance patterns to see it (PR #559 review F7).
    const ticks = (raw.match(/`/g) ?? []).length;
    const logical = ticks % 2 === 1 && i + 1 < lines.length ? `${raw}${lines[i + 1]}` : raw;

    // `gen:` blocks are counted outside fences only (a doc can SHOW the marker).
    if (fence === null && GEN_OPEN.test(raw)) {
      if (genOpenAt !== null) unclosed.push({ file, line: genOpenAt, kind: "gen" });
      genOpenAt = i + 1;
    } else if (fence === null && GEN_CLOSE.test(raw)) {
      genOpenAt = null;
    }
    inGen = genOpenAt !== null;

    if (fence === null) {
      const opened = fenceOpen(raw);
      if (opened !== null) {
        fence = opened;
        fenceOpenAt = i + 1;
        continue;
      }
    } else {
      if (fenceClose(raw, fence)) {
        fence = null;
        fenceOpenAt = null;
      }
      continue;
    }

    if (inGen) continue; // generated: re-derived by a script, never typed
    // A table header names the columns, not a state — but ONLY a real header:
    // the current line must be a table row and the next a FULL separator row
    // that carries pipes (a bare `---` divider is not a GFM delimiter —
    // PR #559 review pass 2 F1: the pass-1 fix anchored the separator but left
    // the current-line condition as "any pipe", so a status table's last body
    // row stayed invisible whenever a divider followed the table).
    const next = i + 1 < lines.length ? lines[i + 1] : "";
    const separatorBelow =
      /\|/.test(raw) &&
      /\|/.test(next) &&
      /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(next);
    if (separatorBelow) continue;
    if (!isClaim(raw)) continue;
    if (ANCHOR.test(logical) || hasProvenance(logical)) continue;
    // The line above, joined the same way when its citation wraps into this
    // one (PR #559 review F7 — the join was asymmetric and a citation wrapped
    // BELOW the claim word was a false positive).
    const aboveRaw = i > 0 ? lines[i - 1] : "";
    const aboveTicks = (aboveRaw.match(/`/g) ?? []).length;
    const above = aboveTicks % 2 === 1 ? `${aboveRaw}${raw}` : aboveRaw;
    if (ANCHOR.test(above) || hasProvenance(above)) continue;
    if (/^\s*>/.test(raw) && blockquoteCites(lines, i)) continue;

    findings.push({ file, line: i + 1, text: raw.trim().slice(0, 160) });
  }

  if (genOpenAt !== null) unclosed.push({ file, line: genOpenAt, kind: "gen" });
  if (fence !== null) unclosed.push({ file, line: fenceOpenAt, kind: "fence" });
  return { findings, unclosed };
}

function git(root, args) {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  if (result.status !== 0) {
    throw new GateError(`git ${args.join(" ")} failed: ${(result.stderr || "").trim()}`);
  }
  return result.stdout;
}

/** The scanned corpus, declared by class: tracked Markdown in the state surfaces. */
export function collectSurfaces(root) {
  const tracked = git(root, ["ls-files", "*.md"]).split("\n").filter(Boolean);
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
  const escaped = glob.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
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
export function census(surfaces, entries) {
  const findings = [];
  const unclosed = [];
  for (const { file, source } of surfaces) {
    const result = scanSurface(file, source);
    const allowed = entries.find((entry) => entry.matcher.test(file));
    if (allowed === undefined) {
      findings.push(...result.findings);
    } else {
      allowed.suppressed = (allowed.suppressed ?? 0) + result.findings.length;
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
  let root = fileURLToPath(new URL("../../", import.meta.url));
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--check") {
      check = true;
      continue;
    }
    if (arg === "--root") {
      const value = argv[index + 1];
      // PR #559 review F6: a missing value must not silently resolve to cwd,
      // and the next flag must not be consumed as the value.
      if (value === undefined || value.startsWith("--")) {
        throw new GateError("--root needs a value (usage: check.mjs [--check] [--root DIR])");
      }
      root = path.resolve(value);
      index += 1;
      continue;
    }
    throw new GateError(
      `unknown argument ${JSON.stringify(arg)} (usage: check.mjs [--check] [--root DIR])`,
    );
  }
  return { check, root };
}

async function main() {
  try {
    const { check, root } = parseArgs(process.argv.slice(2));
    const surfaces = collectSurfaces(root);
    const entries = loadAllowlist(root);
    const model = census(surfaces, entries);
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
    const gated = model.findings.filter((entry) => CHECK_SURFACES.includes(entry.file)).length;
    const reported = model.findings.length - gated;
    console.log(
      `state-claims: ${mode} — ${gated} gated finding(s) in the ${CHECK_SURFACES.length} live surface(s), ${reported} reported elsewhere, ${surfaces.length} surface(s) scanned, ${entries.length} allowlist entr(y/ies)`,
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
