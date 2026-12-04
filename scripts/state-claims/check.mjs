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
 * the same class of defect (#532). The rule already existed upstream (`STANDARDS
 * §Estado`: a state claim is generated, cited, or pointed at) and the kernel
 * stated it, but nothing in THIS repo enforced it: the surfaces carried
 * dozens of date-less claims and one page contradicted itself between its
 * generated block and the table below it.
 *
 * What the gate refuses is narrow on purpose: a line that ASSERTS state and
 * carries no legal form on itself or on the line immediately above it. The
 * three legal forms are the ones the standard names:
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
 * The exclusions are BY CLASS, never implicit (rule 8): a dated record is
 * correct forever. `CHANGELOG.md`, `docs/research/**` and `docs/build/**` are
 * records by class and stay out of scope; `scripts/state-claims/allowlist.json`
 * carries a per-entry reason + removal trigger for anything else, and an entry
 * that suppresses nothing is W-ALLOWLIST-UNUSED (the registry cannot rot).
 *
 * Declared limits, not hidden:
 *   - the lexical class is Spanish (the corpus's status prose is Spanish) plus
 *     the emoji the docs actually use: a claim phrased in English without an
 *     emoji passes. Widening the vocabulary is a decision, not a default;
 *   - a false positive costs one edit — add the citation the line was missing —
 *     which is the behaviour the rule wants anyway;
 *   - the gate reads text, never truth: it cannot tell a cited claim from a
 *     cited FALSE claim. #532's structural half (the roadmap generating its
 *     column) is what closes that, not this.
 *
 * Usage:  node scripts/state-claims/check.mjs [--check] [--root DIR]
 * Exit:   0 no error · 1 a finding in --check, a malformed allowlist, or an
 *         unclosed `gen:` block (fail-closed: an unclosed block would otherwise
 *         silence every claim after it).
 */
export class GateError extends Error {}

const SCOPE_EXCLUDE = ["CHANGELOG.md", "docs/research/", "docs/build/"];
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
  /`[A-Za-z0-9_.-]+\/[A-Za-z0-9_./-]+`/, // a directory path
  /`(grep|ls|gh|npm|node|pnpm|curl|git|python3?|jq)\b[^`]*`/i, // the command that produced it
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

/** Fence tracking: a fenced code block is an example, never a claim. */
function fenceState(line, inFence) {
  if (!/^\s*(```|~~~)/.test(line)) return inFence;
  return inFence ? null : line.trim().slice(0, 3);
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
  let genOpenAt = null;
  let inGen = false;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    // A markdown inline span may wrap: an unbalanced backtick count means the
    // citation continues below, so the logical line is the joined pair.
    const ticks = (raw.match(/`/g) ?? []).length;
    const logical = ticks % 2 === 1 && i + 1 < lines.length ? `${raw} ${lines[i + 1]}` : raw;

    // `gen:` blocks are counted outside fences only (a doc can SHOW the marker).
    if (fence === null && GEN_OPEN.test(raw)) {
      if (genOpenAt !== null) unclosed.push({ file, line: genOpenAt });
      genOpenAt = i + 1;
    } else if (fence === null && GEN_CLOSE.test(raw)) {
      genOpenAt = null;
    }
    inGen = genOpenAt !== null;

    const nextFence = fenceState(raw, fence);
    if (fence === null && nextFence !== null) {
      fence = nextFence;
      continue;
    }
    if (fence !== null) {
      if (/^\s*(```|~~~)\s*$/.test(raw)) fence = null;
      continue;
    }

    if (inGen) continue; // generated: re-derived by a script, never typed
    const separatorBelow = i + 1 < lines.length && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1]);
    if (separatorBelow) continue; // a table header names the columns, not a state
    if (!isClaim(raw)) continue;
    if (ANCHOR.test(logical) || hasProvenance(logical)) continue;
    const above = i > 0 ? lines[i - 1] : "";
    if (ANCHOR.test(above) || hasProvenance(above)) continue;
    if (/^\s*>/.test(raw) && blockquoteCites(lines, i)) continue;

    findings.push({ file, line: i + 1, text: raw.trim().slice(0, 160) });
  }

  if (genOpenAt !== null) unclosed.push({ file, line: genOpenAt });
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
    if (allowed === undefined) findings.push(...result.findings);
    unclosed.push(...result.unclosed);
  }
  const used = entries.filter((entry) =>
    surfaces.some((surface) => entry.matcher.test(surface.file)),
  );
  const unused = entries.filter((entry) => !used.includes(entry));
  return { findings, unclosed, unused };
}

export function verdict(model, { check }) {
  if (model.unclosed.length > 0) {
    const detail = model.unclosed.map((entry) => `  ${entry.file}:${entry.line}`).join("\n");
    throw new GateError(
      `unclosed \`<!-- gen:… -->\` block(s) — an unclosed block silences every claim after it (fail-closed):\n${detail}`,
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
  const rootIndex = argv.indexOf("--root");
  return {
    check: argv.includes("--check"),
    root:
      rootIndex === -1
        ? fileURLToPath(new URL("../../", import.meta.url))
        : path.resolve(argv[rootIndex + 1] ?? ""),
  };
}

async function main() {
  const { check, root } = parseArgs(process.argv.slice(2));
  try {
    const surfaces = collectSurfaces(root);
    const entries = loadAllowlist(root);
    const model = census(surfaces, entries);
    verdict(model, { check });

    for (const entry of model.unused) {
      console.log(
        `W-ALLOWLIST-UNUSED: ${entry.path} — nothing in scope matches it; remove the entry (${entry.removalTrigger})`,
      );
    }
    if (!check) {
      for (const finding of model.findings) {
        console.log(`W-STATE-CLAIM: ${finding.file}:${finding.line} → ${finding.text}`);
      }
    }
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
