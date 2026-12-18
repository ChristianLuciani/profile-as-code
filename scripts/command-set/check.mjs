#!/usr/bin/env node
/**
 * CLI command-set gate — both directions, and total.
 *
 * A command is a contract, not an implementation detail: the release ships it,
 * the page advertises it, and two on-ramps teach it (`README.md`,
 * `docs/USER-GUIDE.md`). The invariant lived inside `scripts/release-rehearsal`
 * (issue #531 pass 4, when `pasco log` shipped in 0.6.0 undocumented) and had
 * holes, each measured (issues #596 and the #597 review):
 *
 *   1. IT ONLY RAN ON RELEASE-SHAPED PRs. `release-rehearsal.yml` triggers on
 *      manifests and the lockfile, not on `packages/cli/src/**` — so adding
 *      `src/commands/<name>.ts` ran nothing, and no test read that directory
 *      either. The gate now runs in `ci.yml`, before `pnpm install`.
 *   2. IT CHECKED ONE DIRECTION. A SHIPPED command missing from a surface was
 *      refused; a surface naming a command that no longer ships was not.
 *   3. THE RULE HAD NO SELF-TEST OF ITS OWN, and the copy that lived in the
 *      rehearsal THREW on an unreadable surface — the class identity of that
 *      error never matched the caller's, so the pre-publish gate crashed instead
 *      of reporting (#597 F4). This module therefore NEVER throws across its
 *      boundary: everything it cannot verify is a violation in the same list.
 *
 *   R1 — shipped → documented. Every command in `packages/cli/src/commands/`
 *        (filename = command, with the two declared display aliases) must be
 *        documented as ITSELF on every surface: the token `security-audit` does
 *        not document `audit` (#597 F3), so the match is an exact element — after
 *        stripping a leading `$`/`pasco` and splitting on the list separators
 *        (`·`, `,`, `|`) a doc uses to name several commands in one span.
 *   R2 — documented → shipped. An INVOCATION on a surface must name a shipped
 *        command. Two details decide whether this rule can refuse anything:
 *          - an alias is NOT a wildcard. `skills:export` is accepted only while
 *            `skills-export.ts` ships: the declared aliases are a SPELLING of a
 *            command, never an extra allowance (#597 F1, where the unconditional
 *            alias set let a deleted command stay green on all three surfaces);
 *          - a DECLARED multi-word form wins over its first word. `pasco export
 *            profile` is one command, not `export` with an argument (#597 F2),
 *            so a deleted multi-word command cannot hide behind the single-word
 *            command that shares its prefix.
 *        Prose is out of scope by construction: `which -a pasco  # every pasco
 *        on PATH` is not an invocation, and the extractor never sees it
 *        (measured: the three surfaces today yield 22 distinct verbs, all
 *        shipped, so the rule ships with an empty exception list).
 *
 * The scope is the surfaces, not the corpus: a doc that mentions `pasco migrate`
 * in passing is documentation, not the command set. Both rules judge the SAME
 * three surfaces, so neither can be satisfied by editing the other's extent.
 *
 * Zero dependencies, `node >=22` — runs on a fresh checkout before any install.
 * An unreadable surface, an unreadable commands directory and a malformed
 * argument are all violations (`E-COMMAND-SET` / `E-COMMAND-SET-UNKNOWN`), never
 * a silent pass and never an exception the caller has to know how to catch.
 *
 * Usage: node scripts/command-set/check.mjs [--root <dir>]
 */
import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO_ROOT = fileURLToPath(new URL("../../", import.meta.url));

/** Argument error, thrown by THIS module and caught by THIS module only. */
export class GateError extends Error {}

const RULE = "E-COMMAND-SET";
const RULE_UNKNOWN = "E-COMMAND-SET-UNKNOWN";

/** Command file name → the form the surfaces spell. Two, both historical. */
const COMMAND_DISPLAY_ALIAS = {
  "skills-export": "skills:export",
  "export-profile": "export profile",
};

/** The declared forms that spell a command with a space, longest first. */
const MULTI_WORD_FORMS = Object.values(COMMAND_DISPLAY_ALIAS)
  .filter((form) => form.includes(" "))
  .sort((left, right) => right.length - left.length);

/**
 * `robots` is not a standalone user command: it is the robots.txt artifact of
 * `pasco export ai-policy`, covered by that surface token. Declared, never
 * implied — an exemption that lives in code is reviewable.
 */
const PAGE_EXEMPT_COMMANDS = new Set(["robots"]);

/** The surfaces, and how each spells a command token. */
const COMMAND_SURFACES = [
  { file: "site/index.html", kind: "code" }, // landing page: <code> tokens
  { file: "README.md", kind: "md" }, // command section + tree: `code` spans
  { file: "docs/USER-GUIDE.md", kind: "md" }, // --help command list
];

/**
 * Every command the CLI ships, in the form the surfaces spell it.
 *
 * `shipped: null` means there is no CLI package to judge (the rehearsal's minimal
 * fixture); an `error` means the package is there and the command set could not
 * be read — refused, never treated as empty.
 */
function shippedCommands(root) {
  const manifest = path.join(root, "packages", "cli", "package.json");
  if (!existsSync(manifest)) return { shipped: null };
  const commandsDir = path.join(root, "packages", "cli", "src", "commands");
  let files;
  try {
    files = readdirSync(commandsDir).filter((file) => file.endsWith(".ts"));
  } catch (error) {
    return { shipped: null, error: `unreadable ${commandsDir}: ${error.message}` };
  }
  const shipped = files
    .map((file) => file.replace(/\.ts$/, ""))
    .filter((name) => !PAGE_EXEMPT_COMMANDS.has(name))
    .map((name) => COMMAND_DISPLAY_ALIAS[name] ?? name);
  return { shipped };
}

/** The tokens a surface carries, by the spelling that surface uses. */
function surfaceTokens(text, kind) {
  const pattern = kind === "code" ? /<code>([^<]+)<\/code>/g : /`([^`\n]+)`/g;
  return [...text.matchAll(pattern)].map((match) => match[1].trim());
}

/**
 * A token documents `display` when it IS the command — element-exact, never a
 * substring (#597 F3). The separators are the ones a doc actually uses to list
 * several commands inside one span; `:` is not one, because it is part of the
 * `skills:export` spelling.
 */
function documents(token, display) {
  const bare = token.replace(/^\$\s*/, "").replace(/^pasco\s+/, "");
  return bare
    .split(/[·,|]/)
    .map((part) => part.trim())
    .some((part) => part === display || part.startsWith(`${display} `));
}

/** The command an invocation names: a declared multi-word form first, then one word. */
function verbAfter(rest) {
  const text = rest.trimStart();
  for (const form of MULTI_WORD_FORMS) {
    const next = text.charAt(form.length);
    if (text.startsWith(form) && !/[a-z-]/.test(next)) return form;
  }
  const word = /^([a-z][a-z:-]*)/.exec(text);
  return word === null ? null : word[1];
}

/**
 * The invocations a reader can RUN: inline code, a `<code>` element, or a fence
 * line that STARTS with `pasco`. `pasco` followed by a flag or a placeholder is
 * not one, and neither is a fenced shell comment — which is why a fence line must
 * start with the binary.
 */
function surfaceInvocations(text) {
  const found = [];
  let fence = false;
  for (const [index, line] of text.split("\n").entries()) {
    if (/^ {0,3}(?:```|~~~)/.test(line)) {
      fence = !fence;
      continue;
    }
    const seen = new Set();
    const record = (verb) => {
      if (verb === null || seen.has(verb)) return;
      seen.add(verb);
      found.push({ verb, line: index + 1 });
    };
    for (const match of line.matchAll(/`pasco ([^`]*)/g)) record(verbAfter(match[1]));
    for (const match of line.matchAll(/<code>(?:\$\s*)?pasco ([^<]*)/g)) {
      record(verbAfter(match[1]));
    }
    if (!fence) continue;
    const invocation = /^\s*(?:\$\s*)?pasco (.*)$/.exec(line);
    if (invocation !== null) record(verbAfter(invocation[1]));
  }
  return found;
}

/**
 * Both rules over a workspace root. Returns one message per violation, empty
 * when the command set and the surfaces agree, and NEVER throws: the rehearsal
 * that calls it before an irreversible publish must keep reporting violations
 * instead of dying mid-run (#597 F4).
 */
export function commandSetViolations(root) {
  const { shipped, error } = shippedCommands(root);
  if (error !== undefined) return [`${RULE}: ${error}`];
  if (shipped === null) return [];
  const violations = [];
  for (const surface of COMMAND_SURFACES) {
    let text;
    try {
      text = readFileSync(path.join(root, surface.file), "utf8");
    } catch (readError) {
      violations.push(`${RULE}: unreadable ${surface.file}: ${readError.message}`);
      continue;
    }
    const tokens = surfaceTokens(text, surface.kind);
    const missing = shipped.filter(
      (display) => !tokens.some((token) => documents(token, display)),
    );
    if (missing.length > 0) {
      violations.push(
        `${RULE}: ${surface.file} command set is missing shipped CLI commands: ` +
          `${missing.join(", ")} — add them in the SAME commit that ships them ` +
          "(#531 pass 5: this gate covers the page AND the docs)",
      );
    }
    for (const { verb, line } of surfaceInvocations(text)) {
      if (shipped.includes(verb)) continue;
      violations.push(
        `${RULE_UNKNOWN}: ${surface.file}:${line} invokes \`pasco ${verb}\`, but no ` +
          `shipped command is named \`${verb}\` — remove the invocation, or ship the command`,
      );
    }
  }
  return violations;
}

/**
 * The historical name, kept because `scripts/release-rehearsal` calls it and its
 * self-test imports it: one home, two callers.
 */
export const pageCommandSetViolations = commandSetViolations;

function parseArgs(argv) {
  let root = REPO_ROOT;
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    if (flag !== "--root") {
      throw new GateError(`unknown argument (usage: check.mjs [--root <dir>])`);
    }
    const value = argv[index + 1];
    if (value === undefined || value.startsWith("--")) {
      throw new GateError(`${flag} needs a value`);
    }
    root = path.resolve(value);
    index += 1;
  }
  return { root };
}

function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    if (!(error instanceof GateError)) throw error;
    console.error(`${RULE}: ${error.message}`);
    process.exit(1);
  }
  const violations = commandSetViolations(options.root);
  if (violations.length > 0) {
    for (const violation of violations) console.error(violation);
    console.error(`command-set: FAIL — ${violations.length} violation(s)`);
    process.exit(1);
  }
  const { shipped } = shippedCommands(options.root);
  if (shipped === null) {
    console.log("command-set: SKIP — no packages/cli in this workspace");
    process.exit(0);
  }
  console.log(
    `command-set: PASS — ${shipped.length} command(s) documented on ${COMMAND_SURFACES.length} surface(s), every invocation resolves`,
  );
  process.exit(0);
}

/**
 * Direct-execution guard. `import.meta.url` is the REALPATH of this module;
 * `process.argv[1]` is whatever path invoked it — comparing the two as-is never
 * matches across a symlink (/tmp is one on macOS), and the CLI would no-op.
 */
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
  main();
}
