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
 *        (filename → declared forms, `FILE_DISPLAYS` below; one file can
 *        dispatch several) must be documented as ITSELF on every surface: the
 *        token `security-audit` does not document `audit` (#597 F3), so the
 *        match is an exact element — after stripping a leading `$`/`pasco` and
 *        splitting on the list separators (`·`, `,`, `|`) a doc uses to name
 *        several commands in one span — and the LONGEST shipped form wins
 *        (pass 2, F1: `export ai-policy` documents itself, not `export`).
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
 *        (measured as_of `4dc9e1f`: the three surfaces yield 23 distinct
 *        verbs — `release plan` joined with this PR's README span — all
 *        shipped, so the rule ships with an empty exception list).
 *
 *   Declared residual (pass 2, F2): R1 and R2 do NOT see the same tokens. R1
 *   counts BARE tokens (`<code>audit</code>`, no `pasco` prefix) as
 *   documentation — the landing page spells its command set mostly that way —
 *   while R2 registers only `pasco`-prefixed invocations (the narrowing is
 *   deliberate: bare tokens in prose would false-positive). Consequence,
 *   measured at `4cc6745`: 100 bare command tokens across the three surfaces
 *   are invisible to R2, so a rename leaves them green after the invocations
 *   are edited (simulation: deleting `refine.ts` refuses the 11 `pasco refine`
 *   invocations but the 3 bare `refine` tokens stay green). The invariant
 *   "no surface may advertise a command nobody ships" therefore holds for the
 *   `pasco <verb>` spelling only; whether R2 should also see bare tokens is
 *   the operator's call (PR body, pass-2 section).
 *
 * The scope is the surfaces, not the corpus: a doc that mentions `pasco migrate`
 * in passing is documentation, not the command set. Both rules judge the SAME
 * three surfaces, so neither can be satisfied by editing the other's extent.
 *
 * Zero dependencies, `node >=22` — runs on a fresh checkout before any install.
 * An unreadable surface or commands directory is a violation in the list
 * (`E-COMMAND-SET`); a malformed argument is a usage error — `main()` catches
 * the `GateError`, prints the message to stderr and exits 1 (pass 4, F3: the
 * old header called it a list violation; it is fail-closed but a different
 * shape, and usage errors exit 1, not the conventional 2). Never a silent
 * pass and never an exception the caller has to know how to catch.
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

/**
 * Command file → the forms the surfaces spell. One file can dispatch SEVERAL
 * forms (pass 2, F1: the derived set must track the DISPATCHED set — index.ts's
 * switch is the ground truth, each entry cites its case — not the file set; the
 * old 1:1 alias map could not express presence.ts dispatching both `presence`
 * and `release plan`). A form dies with its file, like the aliases did: a
 * declared spelling is accepted only while its command ships.
 *
 * Declared residuals (pass 2): the derivation is still filename-anchored —
 * dispatcher cases with no command file (`help`, `version`) are out of scope
 * (measured at `4cc6745`: no surface invokes them; `pasco --version` is a flag,
 * not an invocation); standalone `export` is NOT a form (index.ts:1606-1624
 * makes `pasco export` alone a usage error — it requires ai-policy|profile);
 * and the class-level guarantee "derived == dispatched" is NOT claimed — the
 * structural fix (a machine-readable registry in index.ts the gate reads) is
 * the operator's call (PR body, pass-2 section).
 */
const FILE_DISPLAYS = {
  "skills-export": ["skills:export"], // index.ts:1717 case "skills:export"
  "export-profile": ["export profile"], // reached as export + profile (index.ts:1606)
  export: ["export ai-policy"], // index.ts:1606-1624: `pasco export` alone is a usage error
  presence: ["presence", "release plan"], // index.ts:1453: case "release" requires positionals[0] === "plan" (runReleasePlan from presence.js)
};

/** The declared forms that spell a command with a space, longest first. */
const MULTI_WORD_FORMS = Object.values(FILE_DISPLAYS)
  .flat()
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
    .flatMap((name) => FILE_DISPLAYS[name] ?? [name]);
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
 * `skills:export` spelling. Pass 2, F1: the LONGEST shipped form wins — a token
 * spelling `export ai-policy` documents `export ai-policy`, never its first
 * word `export` (the runbook already claimed this; the code now matches it).
 */
function documents(token, display, shipped) {
  const bare = token.replace(/^\$\s*/, "").replace(/^pasco\s+/, "");
  return bare
    .split(/[·,|]/)
    .map((part) => part.trim())
    .some((part) => {
      if (part !== display && !part.startsWith(`${display} `)) return false;
      return !shipped.some(
        (other) =>
          other !== display &&
          other.length > display.length &&
          (part === other || part.startsWith(`${other} `)),
      );
    });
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
      (display) => !tokens.some((token) => documents(token, display, shipped)),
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
